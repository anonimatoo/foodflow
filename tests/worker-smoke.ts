import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Pool } from "pg";
import { testPostgres } from "./postgres";

const smoke = await testPostgres();
const workspace = await mkdtemp(resolve(".open-next", "smoke-"));
try {
  const restricted = new URL(smoke.url);
  restricted.username = "foodflow_homolog_runtime";
  restricted.password = randomBytes(32).toString("hex");
  const pool = new Pool({ connectionString: smoke.url });
  try {
    await pool.query(
      "insert into tenants (slug, trade_name, legal_name, cnpj) values ($1, $2, $3, $4)",
      ["worker-smoke", "Restaurante Hyperdrive", "Restaurante Hyperdrive Ltda", "11222333000181"],
    );
    await pool.query(`create role foodflow_homolog_runtime login password '${restricted.password}'`);
    const grants = await readFile("scripts/homologation-runtime-grants.sql", "utf8");
    await pool.query(grants.replace("ON DATABASE neondb", "ON DATABASE postgres"));
    await pool.query("set role foodflow_homolog_runtime");
    try {
      await pool.query("create table public.unexpected_runtime_ddl (id int)");
      throw new Error("O runtime local recebeu permissão de DDL.");
    } catch (error) {
      if ((error as { code?: string }).code !== "42501") throw error;
    }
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
    vars: { FOODFLOW_ENVIRONMENT: "homologacao", FOODFLOW_RUNTIME_AUDIT: "true", FOODFLOW_HOMOLOGATION_CHECK_SECRET: fixture, FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE: "true",
      MP_ENVIRONMENT: "sandbox", FOODFLOW_FINANCE_JOB_SECRET: fixture,
      CLOUDINARY_CLOUD_NAME: "fixture", CLOUDINARY_API_KEY: "fixture", CLOUDINARY_API_SECRET: "fixture" },
    hyperdrive: [{ binding: "NEON_HYPERDRIVE", id: "00000000000000000000000000000000", localConnectionString: restricted.href }],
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
    const report = health.ok ? await health.json() : undefined;
    if (report?.schemaReady !== true || report.restrictedRole !== true) throw new Error("A verificação de homologação do Worker falhou.");
    if (report.mediaAvailable !== true) throw new Error("O runtime não reconheceu a configuração de mídia de teste.");
    for (const asset of ["worker.min.js", "tesseract-core-lstm.wasm.js", "por.traineddata.gz"]) {
      const file = await fetch(`${base}/ocr-v7/${asset}`, { method: "HEAD" });
      if (!file.ok || file.headers.get("content-type")?.includes("text/html")) throw new Error("Um ativo de OCR não foi servido pelo Worker.");
    }
    if (report.version !== 1 || report.completed?.at(-1) !== "encerramento") throw new Error("Diagnóstico incompleto.");
    const unauthorized = await fetch(`${base}/api/internal/homologacao`);
    if (unauthorized.status !== 401 || await unauthorized.text()) throw new Error("A rota expôs o diagnóstico sem autenticação.");

    const admin = new Pool({ connectionString: smoke.url });
    try {
      await admin.query("alter role foodflow_homolog_runtime createdb");
      const excess = await fetch(`${base}/api/internal/homologacao`, { headers: { authorization: `Bearer ${fixture}` } });
      const excessReport = await excess.json();
      if (excess.status !== 503 || excessReport.failure?.code !== "ROLE_PRIVILEGES_EXCESSIVE" ||
          excessReport.completed?.at(-1) !== "encerramento") throw new Error("O diagnóstico aceitou um papel elevado.");
      const blocked = await fetch(`${base}/cardapio/worker-smoke`);
      if (blocked.status !== 500 || (await blocked.text()).includes("Restaurante Hyperdrive")) {
        throw new Error("A rota de negócio aceitou um papel elevado.");
      }
      await admin.query("alter role foodflow_homolog_runtime nocreatedb");
      await admin.query("revoke UPDATE on public.order_payments from foodflow_homolog_runtime");
      const denied = await fetch(`${base}/api/internal/homologacao`, { headers: { authorization: `Bearer ${fixture}` } });
      const diagnostic = await denied.json();
      if (denied.status !== 503 || diagnostic.failure?.stage !== "permissões" || diagnostic.failure?.code !== "PERMISSIONS_MISSING" ||
          diagnostic.completed?.at(-1) !== "encerramento") throw new Error("A falha de permissão não foi diagnosticada.");
    } finally {
      await admin.query("alter role foodflow_homolog_runtime nocreatedb");
      await admin.query("grant UPDATE on public.order_payments to foodflow_homolog_runtime");
      await admin.end();
    }
    const callerId = "11111111-1111-1111-1111-111111111111";
    const panelPost = await fetch(`${base}/painel`, { method: "POST", redirect: "manual", headers: { "x-foodflow-request-id": callerId } });
    const requestId = panelPost.headers.get("x-foodflow-request-id");
    if (!requestId || requestId === callerId || !/^[0-9a-f-]{36}$/.test(requestId)) {
      throw new Error("O Worker não gerou o identificador da requisição do painel.");
    }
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
