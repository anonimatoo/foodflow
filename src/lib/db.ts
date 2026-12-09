import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema";

function connect(url: string) {
  return drizzle(url, { schema, casing: "snake_case" });
}

let database: ReturnType<typeof connect> | undefined;

export function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL precisa ser configurada.");
  database ??= connect(url);
  return database;
}
