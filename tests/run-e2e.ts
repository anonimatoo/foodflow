import { randomBytes } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { once } from "node:events";
import { testPostgres } from "./postgres";

const pg = await testPostgres();
const port = 3197;
const url = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  MEDIA_PROVIDER: "cloudinary",
  CLOUDINARY_CLOUD_NAME: "fixture",
  CLOUDINARY_API_KEY: "fixture",
  CLOUDINARY_API_SECRET: "fixture",
  DATABASE_URL: pg.url, FOODFLOW_E2E_URL: url, CART_RECOVERY_KEY: randomBytes(32).toString("hex") };
const next = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", String(port)], { env, stdio: "inherit" });

async function waitForNext(server: ChildProcess) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error("O servidor Next.js encerrou.");
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
      if (response.ok) return;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error("O servidor de teste não respondeu.");
}

try {
  await waitForNext(next);
  const runner = spawn(process.execPath, ["node_modules/@playwright/test/cli.js", "test", ...process.argv.slice(2)], { env, stdio: "inherit" });
  const [code] = await once(runner, "exit");
  process.exitCode = code ?? 1;
} finally {
  if (next.exitCode === null) {
    const exited = once(next, "exit");
    next.kill();
    await exited;
  }
  await pg.stop();
}
