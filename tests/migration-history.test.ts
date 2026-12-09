import { expect, it } from "vitest";
import { localMigrationHistory, matchesMigrationPrefix } from "../scripts/migration-history";

it("reconhece prefixo oficial e recusa SQL alterado, lacunas e registros desconhecidos", async () => {
  const expected = await localMigrationHistory();
  const applied = expected.map((item) => ({ created_at: String(item.eventTime), hash: item.hash }));
  expect(matchesMigrationPrefix(expected, applied.slice(0, 2))).toBe(true);
  expect(matchesMigrationPrefix(expected, applied.slice(1))).toBe(false);
  expect(matchesMigrationPrefix(expected, [{ ...applied[0], hash: "diferente" }])).toBe(false);
  expect(matchesMigrationPrefix(expected, [...applied, applied[0]])).toBe(false);
});
