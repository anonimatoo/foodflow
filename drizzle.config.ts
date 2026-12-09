import { defineConfig } from "drizzle-kit";
import { databaseUrl } from "./src/lib/database-url";

const connection = process.env.DATABASE_MIGRATION_URL;
export default defineConfig({
  dialect: "postgresql",
  casing: "snake_case",
  schema: "./src/lib/schema.ts",
  out: "./drizzle",
  ...(connection ? { dbCredentials: { url: databaseUrl(connection, "migration") } } : {}),
});
