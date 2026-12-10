import { Pool } from "pg";
import { expect, it } from "vitest";
import { requireScramBinding } from "../src/lib/neon-pool";
import { testPostgres } from "./postgres";

it("aceita TLS com SCRAM-PLUS e recusa downgrade no mesmo PostgreSQL", async () => {
  const local = await testPostgres({ tls: true });
  const secure = new Pool({ ...requireScramBinding, connectionString: local.url, ssl: { ca: local.certificate }, connectionTimeoutMillis: 3000 });
  const fallback = new Pool({ ...requireScramBinding, connectionString: local.url, ssl: false, connectionTimeoutMillis: 3000 });
  let fallbackClosed: Promise<void> | undefined;
  fallback.on("error", () => {});
  fallback.on("connect", (client) => {
    fallbackClosed = new Promise<void>((finish) => client.once("end", () => finish()));
  });
  try {
    const result = await secure.query("select ssl from pg_stat_ssl where pid = pg_backend_pid()");
    expect(result.rows).toEqual([{ ssl: true }]);
    await expect(fallback.query("select 1")).rejects.toThrow("SCRAM-SHA-256-PLUS");
  } finally {
    await Promise.allSettled([secure.end(), fallback.end()]);
    await fallbackClosed;
    await local.stop();
  }
}, 20_000);
