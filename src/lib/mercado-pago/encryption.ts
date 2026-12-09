import { createCipheriv, randomBytes } from "node:crypto";

export function encryptSellerTokens(key: Buffer, tenantId: string, tokens: { accessToken: string; refreshToken: string }) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(`foodflow:mercado-pago:sandbox:${tenantId}`));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return ["v1", nonce, cipher.getAuthTag(), encrypted].map((part) =>
    typeof part === "string" ? part : part.toString("base64url"),
  ).join(".");
}
