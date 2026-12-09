import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export function encryptSellerTokens(key: Buffer, tenantId: string, tokens: { accessToken: string; refreshToken: string }) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(Buffer.from(`foodflow:mercado-pago:sandbox:${tenantId}`));
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return ["v1", nonce, cipher.getAuthTag(), encrypted].map((part) =>
    typeof part === "string" ? part : part.toString("base64url"),
  ).join(".");
}

export function decryptSellerTokens(key: Buffer, tenantId: string, value: string): unknown {
  const [version, iv, tag, payload] = value.split(".");
  if (version !== "v1" || !iv || !tag || !payload) throw new Error("Credencial inválida.");
  const cipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
  cipher.setAAD(Buffer.from(`foodflow:mercado-pago:sandbox:${tenantId}`));
  cipher.setAuthTag(Buffer.from(tag, "base64url"));
  const decrypted = Buffer.concat([cipher.update(Buffer.from(payload, "base64url")), cipher.final()]);
  return JSON.parse(decrypted.toString("utf8"));
}

export function decryptSellerTokenRing(key: Buffer, previousKey: Buffer | undefined, tenantId: string, ciphertext: string) {
  try {
    return { data: decryptSellerTokens(key, tenantId, ciphertext), previous: false as const };
  } catch {
    if (!previousKey) throw new Error("Credencial criptografada indisponível.");
    return { data: decryptSellerTokens(previousKey, tenantId, ciphertext), previous: true as const };
  }
}
