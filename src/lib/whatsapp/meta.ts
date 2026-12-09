import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { and, asc, eq, gt, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "../db";
import { messageReservations, metaConversations, orderPayments, orders } from "../schema";
import { z } from "zod";
import { resolveMessageReservation, reserveMessageBudget } from "../message-budget";
import { publicRestaurant } from "../menu";
import { classifyMetaOutbound, inboundReply, reminderEligible } from "./assistant";

const envelope = z.object({
  object: z.literal("whatsapp_business_account"),
  entry: z.array(z.object({
    changes: z.array(z.object({
      field: z.string(),
      value: z.object({
        metadata: z.object({ phone_number_id: z.string() }).optional(),
        messages: z.array(z.object({
          id: z.string().min(1).max(240), from: z.string().regex(/^[1-9][0-9]{7,14}$/),
          timestamp: z.string().regex(/^\d{10}$/), type: z.string(),
          text: z.object({ body: z.string().max(4096) }).optional(),
        })).max(20).optional(),
      }),
    })).max(20),
  })).max(20),
});
const digest = (value: string) => createHash("sha256").update(value).digest();

export function matchesMetaVerifyToken(expected: string, incoming: string) {
  return timingSafeEqual(digest(expected), digest(incoming));
}

export function verifyMetaSignature(bytes: Uint8Array, header: string | null, secret: string) {
  if (!/^sha256=[a-f0-9]{64}$/i.test(header ?? "")) return false;
  const digest = createHmac("sha256", secret).update(bytes).digest();
  return timingSafeEqual(digest, Buffer.from(header!.slice(7), "hex"));
}

export async function parseMetaRequest(request: Request, limit = 64 * 1024) {
  const reader = request.body?.getReader();
  if (!reader) return;
  const chunks: Uint8Array[] = [];
  let received = 0;
  try {
    while (true) {
      const data = await reader.read();
      if (data.done) return Buffer.concat(chunks, received);
      received += data.value.byteLength;
      if (received > limit) {
        await reader.cancel();
        return;
      }
      chunks.push(data.value);
    }
  } finally {
    reader.releaseLock();
  }
}

function testSettings() {
  const { META_ENABLE_TEST_REPLIES, META_GRAPH_VERSION, META_TEST_PHONE_NUMBER_ID, META_TEST_RECIPIENTS,
    META_TEST_ACCESS_TOKEN, META_TEST_RESTAURANT_SLUG, APP_URL } = process.env;
  if (META_ENABLE_TEST_REPLIES !== "true" || !/^v\d+\.0$/.test(META_GRAPH_VERSION ?? "") ||
      !/^\d+$/.test(META_TEST_PHONE_NUMBER_ID ?? "") || !META_TEST_ACCESS_TOKEN || !META_TEST_RESTAURANT_SLUG || !APP_URL) return;
  try {
    const origin = new URL(APP_URL);
    if (origin.protocol !== "https:" || origin.username || origin.password) return;
    const recipients = new Set(META_TEST_RECIPIENTS?.split(",").map((number) => number.trim()).filter((number) => /^[1-9][0-9]{7,14}$/.test(number)));
    if (!recipients.size) return;
    return {
      phoneId: META_TEST_PHONE_NUMBER_ID!, endpoint: `https://graph.facebook.com/${META_GRAPH_VERSION}/${META_TEST_PHONE_NUMBER_ID}/messages`,
      slug: META_TEST_RESTAURANT_SLUG, token: META_TEST_ACCESS_TOKEN, recipients, publicUrl: origin.origin,
    };
  } catch { return; }
}

export async function processMetaWebhook(raw: unknown) {
  const parsed = envelope.safeParse(raw);
  const config = testSettings();
  if (!parsed.success || !config) return;
  const restaurant = await publicRestaurant(config.slug);
  if (!restaurant) return;
  const menuUrl = new URL(`/cardapio/${restaurant.slug}`, config.publicUrl).href;
  const messages = parsed.data.entry.flatMap((item) => item.changes)
    .filter((item) => item.field === "messages" && item.value.metadata?.phone_number_id === config.phoneId)
    .flatMap((item) => item.value.messages ?? [])
    .filter((item) => item.type === "text" && item.text && config.recipients.has(item.from))
    .slice(0, 3);

  for (const item of messages) {
    const inboundAt = Number(item.timestamp) * 1000;
    if (classifyMetaOutbound("inbound_reply", inboundAt) !== "service_window") continue;
    const text = item.text!.body.trim();
    const stop = /^(pare|stop|sair|cancelar avisos)$/i.test(text);
    const resume = /^reativar avisos$/i.test(text);
    const peerHash = metaPeer(restaurant.id, item.from);
    if (peerHash) {
      await db().insert(metaConversations).values({ tenantId: restaurant.id, peerHash,
        lastInboundAt: new Date(inboundAt), optedOut: stop })
        .onConflictDoUpdate({
          target: [metaConversations.tenantId, metaConversations.peerHash],
          set: { lastInboundAt: sql`greatest(${metaConversations.lastInboundAt}, ${new Date(inboundAt)})`, ...(stop || resume ? { optedOut: stop } : {}) },
          setWhere: stop ? undefined : lte(metaConversations.lastInboundAt, new Date(inboundAt)),
        });
    }
    if (stop) continue;
    await sendTestText(config, restaurant.id, `meta:test:${item.id}`, item.from, inboundReply(text, restaurant.tradeName, menuUrl));
  }
}

function metaPeer(tenantId: string, phone: string) {
  const key = process.env.META_APP_SECRET;
  return key && createHmac("sha256", key).update(`${tenantId}:${phone}`).digest("hex");
}

async function sendTestText(
  config: NonNullable<ReturnType<typeof testSettings>>, tenantId: string, event: string, phone: string, body: string,
) {
  if (!config.recipients.has(phone) || await reserveMessageBudget(tenantId, event, 0) !== "reserved") return false;
  try {
    const response = await fetch(config.endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: phone,
        type: "text", text: { preview_url: false, body } }),
      signal: AbortSignal.timeout(5000), redirect: "error",
    });
    await response.body?.cancel();
    await resolveMessageReservation(tenantId, event, response.ok);
    return response.ok;
  } catch {
    // Keep the reservation on ambiguous transport failures to avoid duplicate sends.
    return false;
  }
}

export async function sendSandboxPaymentReminders(limit = 3) {
  const config = testSettings();
  if (!config || process.env.META_ENABLE_TEST_REMINDERS !== "true" || process.env.MP_ENVIRONMENT !== "sandbox") return 0;
  const restaurant = await publicRestaurant(config.slug);
  if (!restaurant) return 0;
  const matches = await db().select().from(orders)
    .innerJoin(orderPayments, and(eq(orderPayments.tenantId, orders.tenantId), eq(orderPayments.orderId, orders.id)))
    .where(and(eq(orders.tenantId, restaurant.id), eq(orders.financialStatus, "awaiting_payment"),
      lte(orders.createdAt, new Date(Date.now() - 8 * 60_000)), gt(orders.expiresAt, new Date(Date.now() + 2 * 60_000)),
      isNotNull(orderPayments.providerPaymentId), sql`${orders.checkout}->>'whatsappReminder' = 'true'`,
      sql`not exists (select 1 from ${messageReservations} where ${messageReservations.tenantId} = ${orders.tenantId}
        and ${messageReservations.eventHash} = encode(sha256(convert_to('meta:reminder:' || ${orders.id}::text, 'UTF8')), 'hex'))`))
    .orderBy(asc(orders.createdAt), asc(orders.id)).limit(limit);
  let sent = 0;
  for (const { orders: order } of matches) {
    if (!order.checkout) continue;
    const stored = order.checkout.phone;
    const phone = stored.length <= 11 ? `55${stored}` : stored;
    if (!config.recipients.has(phone)) continue;
    const peerHash = metaPeer(restaurant.id, phone);
    if (!peerHash) continue;
    const [conversation] = await db().select().from(metaConversations).where(and(
      eq(metaConversations.tenantId, restaurant.id), eq(metaConversations.peerHash, peerHash)));
    if (!conversation || !reminderEligible({ createdAt: order.createdAt, expiresAt: order.expiresAt,
      lastInboundAt: conversation.lastInboundAt, consent: order.checkout.whatsappReminder === true, optedOut: conversation.optedOut })) continue;
    const [latest] = await db().select({ status: orders.financialStatus }).from(orders)
      .where(and(eq(orders.id, order.id), eq(orders.tenantId, restaurant.id)));
    if (latest?.status !== "awaiting_payment") continue;
    const link = new URL(`/pedido/${order.id}`, config.publicUrl).href;
    if (await sendTestText(config, restaurant.id, `meta:reminder:${order.id}`, phone,
      `Seu pedido de teste ainda aguarda pagamento. Se já pagou, ignore este aviso. Consulte o pedido em ${link}.`)) sent++;
  }
  return sent;
}
