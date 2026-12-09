export function databaseUrl(raw: string | undefined, purpose: "app" | "migration" = "app") {
  if (!raw) throw new Error("Configure a conexão PostgreSQL do ambiente.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("A URL do banco é inválida.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("Use uma URL PostgreSQL.");

  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (local && process.env.NODE_ENV !== "production") return url.href;

  if (!url.hostname.endsWith(".neon.tech")) throw new Error("Configure um endpoint oficial do Neon.");
  if (purpose === "migration" && url.hostname.split(".")[0].endsWith("-pooler")) {
    throw new Error("Use a conexão direta do Neon para migrações.");
  }
  const sslMode = url.searchParams.get("sslmode");
  if (sslMode && !["require", "verify-full"].includes(sslMode)) {
    throw new Error("O endpoint Neon exige verificação TLS.");
  }
  // Retain the endpoint and credentials, but discard driver options that can override TLS policy.
  url.search = "";
  url.searchParams.set("sslmode", "verify-full");
  return url.href;
}
