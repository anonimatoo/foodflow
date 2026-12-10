import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

type Migration = { eventTime: number; hash: string };

export async function localMigrationHistory(): Promise<Migration[]> {
  const journal = JSON.parse(await readFile("./drizzle/meta/_journal.json", "utf8")) as { entries: { when: number; tag: string }[] };
  return Promise.all(journal.entries.map(async ({ when, tag }) => ({
    eventTime: when, hash: createHash("sha256").update(await readFile(`./drizzle/${tag}.sql`)).digest("hex"),
  })));
}

export function matchesMigrationPrefix(expected: Migration[], applied: { created_at: string | number | null; hash: string }[]) {
  return applied.length <= expected.length && applied.every((row, index) =>
    Number(row.created_at) === expected[index].eventTime && row.hash === expected[index].hash);
}
