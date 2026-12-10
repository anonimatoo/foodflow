export const neonProductionEndpointId = "ep-purple-rain-bdcs4a4f";

export function parseDatabaseUrl(raw: string | undefined) {
  if (!raw) throw new Error("Configure a conexão PostgreSQL do ambiente.");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("A URL do banco é inválida.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol)) throw new Error("Use uma URL PostgreSQL.");
  return url;
}

export function isLocalDatabase(host: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host);
}

export function neonEndpointId(host: string) {
  return host.split(".")[0].replace(/-pooler$/, "");
}

export function databaseUrl(raw: string | undefined, purpose: "app" | "migration" = "app") {
  const url = parseDatabaseUrl(raw);
  if (isLocalDatabase(url.hostname) && process.env.NODE_ENV !== "production") return url.href;

  if (!/^ep-[a-z0-9.-]+\.neon\.tech$/.test(url.hostname)) throw new Error("Configure um endpoint oficial do Neon.");
  if (purpose === "migration") {
    if (neonEndpointId(url.hostname) === neonProductionEndpointId) throw new Error("Migração na branch production bloqueada.");
    if (url.hostname.split(".")[0].endsWith("-pooler")) throw new Error("Use a conexão direta do Neon para migrações.");
  }
  const sslMode = url.searchParams.get("sslmode");
  if (sslMode && !["require", "verify-full"].includes(sslMode)) throw new Error("O endpoint Neon exige verificação TLS.");
  const binding = url.searchParams.get("channel_binding");
  if (binding && binding !== "require") throw new Error("O endpoint Neon exige channel binding.");
  // Rebuild the options to exclude driver overrides that weaken the TLS policy.
  url.search = "";
  url.searchParams.set("sslmode", "verify-full");
  url.searchParams.set("channel_binding", "require");
  return url.href;
}

export function requireHomologationUrls(directRaw: string | undefined, pooledRaw: string | undefined, expectedDirectHost: string) {
  const direct = new URL(databaseUrl(directRaw, "migration"));
  const pooled = new URL(databaseUrl(pooledRaw));
  const [endpoint, ...domain] = direct.hostname.split(".");
  const pooledHost = [`${endpoint}-pooler`, ...domain].join(".");
  if (!expectedDirectHost || direct.hostname !== expectedDirectHost || pooled.hostname !== pooledHost ||
      direct.pathname !== pooled.pathname) throw new Error("As URLs não correspondem ao endpoint e banco da branch homologacao.");
  return { direct: direct.href, pooled: pooled.href };
}

export function vercelHomologationDatabaseUrl(raw: string | undefined, expectedHost: string | undefined) {
  const pooled = new URL(databaseUrl(raw));
  const expected = expectedHost?.toLowerCase();
  if (!expected || !/^ep-[a-z0-9.-]+\.neon\.tech$/.test(expected) ||
      neonEndpointId(expected) === neonProductionEndpointId || expected.split(".")[0].endsWith("-pooler")) {
    throw new Error("Configure o host direto da branch Neon homologacao.");
  }
  const [endpoint, ...domain] = expected.split(".");
  if (pooled.hostname !== [`${endpoint}-pooler`, ...domain].join(".")) {
    throw new Error("A URL da aplicação deve usar o pooler da branch homologacao.");
  }
  return pooled.href;
}
