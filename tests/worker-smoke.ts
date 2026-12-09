import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { testPostgres } from "./postgres";

const smoke = await testPostgres();
const workspace = await mkdtemp(resolve(".open-next", "smoke-"));
try {
  const pool = new Pool({ connectionString: smoke.url });
  try {
    await pool.query(
      "insert into tenants (slug, trade_name, legal_name, cnpj) values ($1, $2, $3, $4)",
      ["worker-smoke", "Restaurante Hyperdrive", "Restaurante Hyperdrive Ltda", "11222333000181"],
    );
  } finally {
    await pool.end();
  }
  const config = resolve(workspace, "wrangler.json");
  const fixture = "foodflow-local-homologation-fixture-key";
  await writeFile(config, JSON.stringify({
    name: "foodflow-worker-smoke",
    main: resolve("worker-entry.mjs"),
    compatibility_date: "2026-12-07",
    compatibility_flags: ["nodejs_compat"],
    assets: { directory: resolve(".open-next/assets"), binding: "ASSETS" },
    vars: { FOODFLOW_ENVIRONMENT: "homologacao", FOODFLOW_HOMOLOGATION_CHECK_SECRET: fixture,
      MP_ENVIRONMENT: "sandbox", FOODFLOW_FINANCE_JOB_SECRET: fixture },
    hyperdrive: [{ binding: "NEON_HYPERDRIVE", id: "00000000000000000000000000000000", localConnectionString: smoke.url }],
  }), { mode: 0o600 });
  const port = 3198;
  const worker = spawn(process.execPath, [
    "node_modules/wrangler/bin/wrangler.js", "dev", "--config", config, "--local",
    "--ip", "127.0.0.1", "--port", String(port), "--inspector-port", "0", "--show-interactive-dev-session", "false",
  ], { stdio: "inherit", env: { ...process.env, WRANGLER_SEND_METRICS: "false" } });
  try {
    const base = `http://127.0.0.1:${port}`;
    let ready = false;
    for (let attempt = 0; attempt < 100 && !ready; attempt++) {
      if (worker.exitCode !== null) throw new Error("Workerd encerrou durante a inicialização.");
      try { ready = (await fetch(base, { signal: AbortSignal.timeout(1000) })).ok; } catch {}
      if (!ready) await new Promise((fulfill) => setTimeout(fulfill, 300));
    }
    if (!ready) throw new Error("Workerd local não respondeu.");
    for (let request = 0; request < 2; request++) {
      const response = await fetch(`${base}/cardapio/worker-smoke`, { signal: AbortSignal.timeout(15000) });
      if (!response.ok || !(await response.text()).includes("Restaurante Hyperdrive")) {
        throw new Error(`Cardápio via Hyperdrive local falhou (HTTP ${response.status}).`);
      }
    }
    const health = await fetch(`${base}/api/internal/homologacao`, { headers: { authorization: `Bearer ${fixture}` } });
    if (!health.ok || (await health.json()).schemaReady !== true) throw new Error("A verificação de homologação do Worker falhou.");
    const finance = await fetch(`${base}/api/internal/finance`, { method: "POST", headers: { authorization: `Bearer ${fixture}` } });
    if (!finance.ok || (await finance.json()).checked !== 0) throw new Error("A verificação do lote financeiro desativado falhou.");
    console.log("Workerd respondeu via Hyperdrive local e validou as rotas internas de homologação.");
  } finally {
    if (worker.exitCode === null) {
      const exited = once(worker, "exit");
      worker.kill("SIGTERM");
      await exited;
    }
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
  await smoke.stop();
}
