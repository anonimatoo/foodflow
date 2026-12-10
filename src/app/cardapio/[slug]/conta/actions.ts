"use server";

import { and, eq, sql } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { authenticateConsumer, consumerAttempt, consumerScope, createConsumer, currentConsumer, endConsumerSession, recoverConsumer } from "@/lib/consumer-accounts";
import { consumerAddress, consumerEmail, consumerPassword, consumerProfile } from "@/lib/consumer-validation";
import { verifyPassword } from "@/lib/password";
import { publicRestaurant } from "@/lib/menu";
import { db } from "@/lib/db";
import { consumerAddresses, consumerFavorites, consumerOrders, consumers, orderItems, products } from "@/lib/schema";
import { quoteCart } from "@/lib/checkout";

type Feedback = { error?: string; message?: string; recoveryCode?: string };
const accessInput = z.object({ email: consumerEmail, password: consumerPassword });
const signupInput = accessInput.extend(consumerProfile.shape);
const recoveryInput = accessInput.extend({ recoveryCode: z.string().trim().regex(/^[a-f0-9]{64}$/) });
const base = (slug: string) => `/cardapio/${slug}/conta`;

async function tenant(slug: string) {
  const shop = await publicRestaurant(slug);
  if (!shop) notFound();
  return shop.id;
}

async function identity(slug: string) {
  const tenantId = await tenant(slug);
  const account = await currentConsumer(tenantId);
  if (!account) redirect(base(slug) + "/acesso");
  return { tenantId, account };
}

export async function registerConsumer(slug: string, _: Feedback, form: FormData): Promise<Feedback> {
  const input = signupInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Confira o nome, o e-mail, o telefone e a senha de pelo menos 12 caracteres." };
  const tenantId = await tenant(slug);
  const recoveryCode = await createConsumer(tenantId, input.data).catch(() => undefined);
  return recoveryCode ? { recoveryCode } : { error: "Não foi possível criar a conta. Entre se já tiver cadastro." };
}

export async function loginConsumer(slug: string, _: Feedback, form: FormData): Promise<Feedback> {
  const input = accessInput.safeParse(Object.fromEntries(form));
  const tenantId = await tenant(slug);
  if (!input.success || !await authenticateConsumer(tenantId, input.data.email, input.data.password).catch(() => false)) {
    return { error: "Não foi possível entrar. Confira os dados ou tente novamente em 15 minutos." };
  }
  redirect(base(slug));
}

export async function resetConsumer(slug: string, _: Feedback, form: FormData): Promise<Feedback> {
  const input = recoveryInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Confira o código de recuperação e a nova senha." };
  const tenantId = await tenant(slug);
  const recoveryCode = await recoverConsumer(tenantId, input.data.email, input.data.recoveryCode, input.data.password).catch(() => undefined);
  return recoveryCode ? { recoveryCode } : { error: "Não foi possível recuperar a conta com esses dados." };
}

export async function logoutConsumer(slug: string) {
  await endConsumerSession(await tenant(slug));
  redirect(`/cardapio/${slug}`);
}

export async function saveConsumerProfile(slug: string, _: Feedback, form: FormData): Promise<Feedback> {
  const { tenantId, account } = await identity(slug);
  const input = consumerProfile.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Confira o nome e o telefone." };
  await db().update(consumers).set({ ...input.data, phone: input.data.phone || null, whatsappOptIn: form.has("whatsappOptIn") })
    .where(consumerScope(tenantId, account.id));
  revalidatePath(base(slug));
  return { message: "Perfil atualizado." };
}

export async function saveConsumerAddress(slug: string, id: string | null, _: Feedback, form: FormData): Promise<Feedback> {
  const { tenantId, account } = await identity(slug);
  const input = consumerAddress.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Confira os campos e o CEP." };
  const scope = and(eq(consumerAddresses.tenantId, tenantId), eq(consumerAddresses.consumerId, account.id));
  if (id) {
    if (!z.uuid().safeParse(id).success) notFound();
    const [updated] = await db().update(consumerAddresses).set(input.data)
      .where(and(scope, eq(consumerAddresses.id, id))).returning({ id: consumerAddresses.id });
    if (!updated) notFound();
  } else {
    const saved = await db().transaction(async (tx) => {
      const [owner] = await tx.select({ id: consumers.id }).from(consumers).where(consumerScope(tenantId, account.id)).for("update");
      if (!owner) return false;
      const [quantity] = await tx.select({ count: sql<number>`count(*)::int` }).from(consumerAddresses).where(scope);
      if (quantity.count >= 8) return false;
      await tx.insert(consumerAddresses).values({ ...input.data, tenantId, consumerId: account.id });
      return true;
    });
    if (!saved) return { error: "O limite é de oito endereços salvos." };
  }
  revalidatePath(base(slug));
  return { message: "Endereço salvo." };
}

export async function removeConsumerAddress(slug: string, id: string) {
  const { tenantId, account } = await identity(slug);
  if (!z.uuid().safeParse(id).success) notFound();
  await db().delete(consumerAddresses).where(and(eq(consumerAddresses.tenantId, tenantId),
    eq(consumerAddresses.consumerId, account.id), eq(consumerAddresses.id, id)));
  revalidatePath(base(slug));
}

export async function setConsumerFavorite(slug: string, productId: string, saved: boolean) {
  const { tenantId, account } = await identity(slug);
  if (!z.uuid().safeParse(productId).success || typeof saved !== "boolean") notFound();
  const scope = and(eq(consumerFavorites.tenantId, tenantId), eq(consumerFavorites.consumerId, account.id), eq(consumerFavorites.productId, productId));
  if (saved) {
    const [product] = await db().select({ id: products.id }).from(products)
      .where(and(eq(products.tenantId, tenantId), eq(products.id, productId), eq(products.isActive, true)));
    if (!product) notFound();
    await db().insert(consumerFavorites).values({ tenantId, consumerId: account.id, productId }).onConflictDoNothing();
  } else {
    await db().delete(consumerFavorites).where(scope);
  }
  revalidatePath(`/cardapio/${slug}`);
  revalidatePath(base(slug));
}

export async function consumerReorder(slug: string, orderId: string) {
  const { tenantId, account } = await identity(slug);
  if (!z.uuid().safeParse(orderId).success) notFound();
  const items = await db().select({ productId: orderItems.productId, quantity: orderItems.quantity, options: orderItems.options })
    .from(consumerOrders).innerJoin(orderItems, and(eq(consumerOrders.orderId, orderItems.orderId), eq(consumerOrders.tenantId, orderItems.tenantId)))
    .where(and(eq(consumerOrders.tenantId, tenantId), eq(consumerOrders.consumerId, account.id), eq(consumerOrders.orderId, orderId)))
    .orderBy(orderItems.id);
  if (!items.length) return { error: "Pedido indisponível." } as const;
  const choices = items.map(({ options, ...item }) => ({ ...item, options: options.map(({ group, label }) => ({ group, label })) }));
  const quote = await quoteCart(tenantId, choices);
  if (!quote.lines) return { error: quote.error } as const;
  return { items: choices } as const;
}

export async function deleteConsumer(slug: string, _: Feedback, form: FormData): Promise<Feedback> {
  const { tenantId, account } = await identity(slug);
  const password = consumerPassword.safeParse(form.get("password"));
  if (!password.success || !form.has("confirmation") || !await consumerAttempt(tenantId, account.email, "delete")) {
    return { error: "Confirme a exclusão e confira a senha." };
  }
  const scope = consumerScope(tenantId, account.id);
  const [record] = await db().select({ passwordHash: consumers.passwordHash }).from(consumers).where(scope);
  if (!record || !await verifyPassword(password.data, record.passwordHash)) return { error: "Senha inválida." };
  const [deleted] = await db().delete(consumers).where(and(scope, eq(consumers.passwordHash, record.passwordHash))).returning({ id: consumers.id });
  if (!deleted) return { error: "A conta mudou. Confirme a senha atual." };
  await endConsumerSession(tenantId);
  redirect(`/cardapio/${slug}`);
}
