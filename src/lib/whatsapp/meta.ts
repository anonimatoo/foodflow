import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { resolveMessageReservation, reserveMessageBudget } from "../message-budget";
import { publicRestaurant } from "../menu";
import { classifyMetaOutbound, inboundReply } from "./assistant";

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
    if (classifyMetaOutbound("inbound_reply", Number(item.timestamp) * 1000) !== "service_window") continue;
    const key = `meta:test:${item.id}`;
    if (await reserveMessageBudget(restaurant.id, key, 0) !== "reserved") continue;
    try {
      const response = await fetch(config.endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", recipient_type: "individual", to: item.from, type: "text",
          text: { preview_url: false, body: inboundReply(item.text!.body, restaurant.tradeName, menuUrl) },
        }),
        signal: AbortSignal.timeout(5000), redirect: "error",
      });
      await response.body?.cancel();
      await resolveMessageReservation(restaurant.id, key, response.ok);
    } catch {
      // Keep the reservation on ambiguous transport failures to avoid duplicate sends.
    }
  }
}
