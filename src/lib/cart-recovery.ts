import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";
import { cartInput } from "./validation";

const lifetime = 24 * 60 * 60 * 1000;
const maxToken = 3000;
const payload = z.object({ expiresAt: z.number().int().positive(), items: cartInput });
const scope = (slug: string) => Buffer.from(`foodflow:cart:v1:${slug}`);

export function cartRecoveryKey() {
  const key = process.env.CART_RECOVERY_KEY;
  if (key && /^[a-f0-9]{64}$/i.test(key)) return Buffer.from(key, "hex");
}

export function createCartRecovery(slug: string, raw: unknown, key: Buffer, now = Date.now()) {
  const check = cartInput.safeParse(raw);
  if (!check.success) return;
  const items = check.data.map(({ productId, quantity, options }) => ({ productId, quantity, options }));
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(scope(slug));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify({ expiresAt: now + lifetime, items }), "utf8"), cipher.final()]);
  const token = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
  return token.length <= maxToken ? token : undefined;
}

export function restoreCartRecovery(slug: string, token: string, key: Buffer, now = Date.now()) {
  if (token.length > maxToken || !/^[a-z0-9_-]{40,}$/i.test(token)) return;
  try {
    const data = Buffer.from(token, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(0, 12));
    decipher.setAAD(scope(slug));
    decipher.setAuthTag(data.subarray(12, 28));
    const content = Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]);
    const result = payload.safeParse(JSON.parse(content.toString("utf8")));
    if (result.success && result.data.expiresAt > now) return result.data.items;
  } catch { /* Treat malformed and unauthenticated links alike. */ }
}
