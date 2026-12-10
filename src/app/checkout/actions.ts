"use server";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { createUnpaidOrder } from "@/lib/orders";
import { loadPaymentOrder, openPix, reconcilePayment, sandboxCardConfigured, sandboxPixConfigured, sellerConnection, openCardPayment } from "@/lib/mercado-pago/payments";

import { quoteCoupon } from "@/lib/coupons";
import { quoteCart } from "@/lib/checkout";
import { cartRecoveryKey, createCartRecovery, restoreCartRecovery } from "@/lib/cart-recovery";
import { currentConsumer } from "@/lib/consumer-accounts";
import { canTrackConsumerOrder } from "@/lib/consumer-data";
import { publicRestaurant } from "@/lib/menu";

export async function reviewCart(slug: string, items: unknown, coupon?: string) {
  const restaurant = await publicRestaurant(slug);
  if (!restaurant) return { error: "Cardápio indisponível." } as const;
  const quote = await quoteCart(restaurant.id, items);
  if (!quote.lines) return quote;
  const redeemed = coupon?.trim() ? await quoteCoupon(restaurant.id, coupon, quote.subtotal) : null;
  return { ...quote, coupon: redeemed && { code: redeemed.code, discountCents: redeemed.discountCents }, couponRejected: Boolean(coupon?.trim() && !redeemed) };
}

export async function submitCheckout(
  slug: string,
  items: unknown,
  key: string,
  expectedSubtotalCents: number,
  expectedTotalCents: number,
  expectedConsumer: string | null,
  _: { error?: string },
  form: FormData,
): Promise<{ error?: string }> {
  const restaurant = await publicRestaurant(slug);
  if (!restaurant) return { error: "Cardápio indisponível." };
  const consumer = await currentConsumer(restaurant.id);
  if ((consumer?.id ?? null) !== expectedConsumer) return { error: "A sessão mudou. Recarregue o checkout e confira o pedido." };
  const guest = Object.fromEntries(form);
  if (consumer) guest.email = consumer.email;
  const method = form.get("paymentMethod") ?? "pix";
  if ((method !== "pix" && method !== "card") || (method === "pix" && !sandboxPixConfigured()) ||
      (method === "card" && !sandboxCardConfigured())) return { error: "Forma de pagamento de teste indisponível." };
  const seller = await sellerConnection(restaurant.id);
  if (!seller || (method === "card" && !seller.publicKey?.startsWith("TEST-"))) return { error: "Pagamento de teste indisponível." };
  const result = await createUnpaidOrder(restaurant.id, { key, items, expectedSubtotalCents, expectedTotalCents, guest, method, coupon: form.get("coupon") || undefined }, seller.providerSellerId, consumer?.id);
  if (!result.order) {
    const messages: Record<string, string> = {
      store_closed: "O restaurante está fechado.", service_unavailable: "O restaurante ainda está configurando o atendimento.",
      minimum_not_met: "O carrinho está abaixo do pedido mínimo.", delivery_unavailable: "A entrega está indisponível.",
      consumer_unavailable: "A conta mudou. Entre novamente antes de continuar.",
      price_changed: "O preço mudou. Volte e confira o carrinho antes de tentar novamente.",
      coupon_unavailable: "O cupom não está mais disponível. Confira o carrinho.",
      invalid_cart: "Um item ou quantidade do carrinho está indisponível.",
      idempotency_conflict: "O pedido desta tentativa já foi registrado. Recarregue para iniciar outro pedido.",
    };
    return { error: messages[result.error] ?? "Revise os dados do pedido." };
  }
  const record = await loadPaymentOrder(result.order.id);
  if (!record) return { error: "Não foi possível iniciar o pagamento." };
  try {
    if (record.charge.method === "pix") await openPix(record.order, record.charge, seller);
  } catch {
    // The tracking page retries the same provider operation, using the order id as idempotency key.
  }
  redirect(`/pedido/${result.order.id}`);
}

export async function retryPix(orderId: string) {
  if (!z.uuid().safeParse(orderId).success) notFound();
  const record = await loadPaymentOrder(orderId);
  if (!record || !await canTrackConsumerOrder(record.order.tenantId, orderId, record.order.consumerPrivate)) notFound();
  try {
    if (record.charge.providerPaymentId) {
      await reconcilePayment(record.order, record.charge, record.charge.providerPaymentId);
    } else if (record.charge.method === "pix") {
      const seller = await sellerConnection(record.order.tenantId);
      if (seller) await openPix(record.order, record.charge, seller);
    }
  } catch {
    redirect(`/pedido/${orderId}?consulta=pendente`);
  }
  redirect(`/pedido/${orderId}`);
}

export async function submitCardToken(orderId: string, raw: unknown): Promise<{ error?: string }> {
  if (!z.uuid().safeParse(orderId).success || !sandboxCardConfigured()) return { error: "Cartão de teste indisponível." };
  const record = await loadPaymentOrder(orderId);
  if (!record || record.charge.method !== "card" || !await canTrackConsumerOrder(record.order.tenantId, orderId, record.order.consumerPrivate)) return { error: "Pedido indisponível." };
  try {
    const seller = await sellerConnection(record.order.tenantId);
    if (!seller || !await openCardPayment(record.order, record.charge, seller, raw)) return { error: "Pagamento não confirmado. Confira a situação do pedido." };
  } catch {
    return { error: "Não foi possível confirmar agora. Consulte o pedido antes de tentar novamente." };
  }
  return {};
}

export async function encodeRecoveryCart(slug: string, items: unknown) {
  const key = cartRecoveryKey();
  if (!key || !await publicRestaurant(slug)) return { error: "A recuperação de carrinho está indisponível." };
  const token = createCartRecovery(slug, items, key);
  return token ? { token } : { error: "Não foi possível salvar este carrinho. Revise os itens ou reduza o tamanho do carrinho." };
}

export async function decodeRecoveryCart(slug: string, token: unknown) {
  const key = cartRecoveryKey();
  if (typeof token !== "string" || !key) return { error: "O link de recuperação é inválido ou expirou." };
  const items = restoreCartRecovery(slug, token, key);
  return items ? { items } : { error: "O link de recuperação é inválido ou expirou." };
}
