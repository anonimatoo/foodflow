import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { randomBytes } from "node:crypto";
import { chmod, mkdtemp, readFile, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

async function availablePort() {
  const probe = createServer();
  return new Promise<number>((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      probe.close(() => {
        if (!address || typeof address === "string") reject(new Error("Porta de teste indisponível"));
        else resolve(address.port);
      });
    });
  });
}

export async function testPostgres({ tls = false, migrationsFolder = "./drizzle" } = {}) {
  const port = await availablePort();
  const root = await mkdtemp(join(tmpdir(), "foodflow-test-"));
  const certificate = join(root, "ssl.crt");
  const key = join(root, "ssl.key");
  const password = randomBytes(24).toString("hex");
  const pg = new EmbeddedPostgres({
    databaseDir: join(root, "db"),
    user: "testuser",
    password,
    port,
    authMethod: "scram-sha-256",
    postgresFlags: ["-h", "127.0.0.1", ...(tls ? ["-c", "ssl=on", "-c", `ssl_cert_file=${certificate}`, "-c", `ssl_key_file=${key}`] : [])],
    onLog: () => {},
  });
  const url = `postgresql://testuser:${password}@127.0.0.1:${port}/postgres`;
  let started = false;
  async function stop() {
    try {
      if (started) await pg.stop();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }

  try {
    if (tls) {
      await promisify(execFile)("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
        "-subj", "/CN=127.0.0.1", "-addext", "subjectAltName=IP:127.0.0.1", "-keyout", key, "-out", certificate]);
      await chmod(key, 0o600);
    }
    await pg.initialise();
    await pg.start();
    started = true;
    const pool = new Pool({ connectionString: url });
    try {
      await migrate(drizzle(pool), { migrationsFolder });
    } finally {
      await pool.end();
    }
    return { url, stop, certificate: tls ? await readFile(certificate, "utf8") : undefined };
  } catch (error) {
    await stop();
    throw error;
  }
}
