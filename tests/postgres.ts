import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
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

export async function testPostgres() {
  const port = await availablePort();
  const root = await mkdtemp(join(tmpdir(), "foodflow-test-"));
  const password = randomBytes(24).toString("hex");
  const pg = new EmbeddedPostgres({
    databaseDir: join(root, "db"),
    user: "testuser",
    password,
    port,
    postgresFlags: ["-h", "127.0.0.1"],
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
    await pg.initialise();
    await pg.start();
    started = true;
    const pool = new Pool({ connectionString: url });
    try {
      await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
    } finally {
      await pool.end();
    }
    return { url, stop };
  } catch (error) {
    await stop();
    throw error;
  }
}
