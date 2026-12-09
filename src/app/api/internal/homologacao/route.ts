import { createHash, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { db, workerContext } from "@/lib/db";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: Request) {
  const secret = process.env.FOODFLOW_HOMOLOGATION_CHECK_SECRET;
  if (!secret || secret.length < 32 || process.env.FOODFLOW_ENVIRONMENT !== "homologacao") return new Response(null, { status: 404 });
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return new Response(null, { status: 401 });
  }
  try {
    const context = workerContext();
    const hyperdrive = Boolean((context?.env as { NEON_HYPERDRIVE?: unknown } | undefined)?.NEON_HYPERDRIVE);
    const vercel = process.env.VERCEL === "1";
    const pooledNeon = !context && /^ep-[a-z0-9-]+-pooler\..+\.neon\.tech$/.test(new URL(process.env.DATABASE_URL ?? "http://local").hostname);
    const result = await db().execute<{ schema_ready: boolean }>(sql`
      select to_regclass('public.tenants') is not null and to_regclass('public.order_payments') is not null
        and to_regclass('public.message_reservations') is not null as schema_ready
    `);
    const schemaReady = result.rows[0]?.schema_ready === true;
    return Response.json({ hyperdrive, schemaReady, vercel, pooledNeon }, {
      status: schemaReady && (hyperdrive || (vercel && pooledNeon)) ? 200 : 503,
      headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
