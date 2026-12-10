import { matchesMetaVerifyToken, parseMetaRequest, processMetaWebhook, verifyMetaSignature } from "@/lib/whatsapp/meta";

export async function GET(request: Request) {
  const expected = process.env.META_WEBHOOK_VERIFY_TOKEN;
  if (!expected) return new Response(null, { status: 404 });
  const params = new URL(request.url).searchParams;
  const challenge = params.get("hub.challenge") ?? "";
  if (params.get("hub.mode") !== "subscribe" || challenge.length > 200 ||
      !matchesMetaVerifyToken(expected, params.get("hub.verify_token") ?? "")) return new Response(null, { status: 403 });
  return new Response(challenge);
}

export async function POST(request: Request) {
  const secret = process.env.META_APP_SECRET;
  if (!secret) return new Response(null, { status: 404 });
  const raw = await parseMetaRequest(request);
  if (!raw) return new Response(null, { status: 413 });
  if (!verifyMetaSignature(raw, request.headers.get("x-hub-signature-256"), secret)) return new Response(null, { status: 401 });
  let body: unknown;
  try { body = JSON.parse(raw.toString("utf8")); } catch { return new Response(null, { status: 400 }); }
  await processMetaWebhook(body);
  return new Response(null, { status: 200 });
}
