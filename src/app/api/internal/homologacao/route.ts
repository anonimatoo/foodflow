import { createHash, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { mediaAvailability } from "@/lib/media";
import { probeHyperdrive } from "@/lib/homologation-probe";
import { db, workerContext } from "@/lib/db";

const digest = (value: string) => createHash("sha256").update(value).digest();

export async function GET(request: Request) {
  const secret = process.env.FOODFLOW_HOMOLOGATION_CHECK_SECRET;
  if (!secret || secret.length < 32 || process.env.FOODFLOW_ENVIRONMENT !== "homologacao") return new Response(null, { status: 404 });
  if (!timingSafeEqual(digest(request.headers.get("authorization") ?? ""), digest(`Bearer ${secret}`))) {
    return new Response(null, { status: 401 });
  }
  if (process.env.VERCEL !== "1") {
    const report = await probeHyperdrive();
    if (report.failure) console.error(JSON.stringify({ event: "foodflow.homologacao", failure: report.failure, cleanupFailure: report.cleanupFailure }));
    return Response.json({ ...report, mediaAvailable: mediaAvailability().available }, {
      status: report.failure ? 503 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  }
  try {
    const context = workerContext();
    const hyperdrive = Boolean((context?.env as { NEON_HYPERDRIVE?: unknown } | undefined)?.NEON_HYPERDRIVE);
    const vercel = process.env.VERCEL === "1";
    const pooledNeon = !context && /^ep-[a-z0-9-]+-pooler\..+\.neon\.tech$/.test(new URL(process.env.DATABASE_URL ?? "http://local").hostname);
    const result = await db().execute<{ schema_ready: boolean; restricted_role: boolean }>(sql`
      select to_regclass('public.tenants') is not null and to_regclass('public.order_payments') is not null
        and to_regclass('public.message_reservations') is not null as schema_ready,
        current_user = 'foodflow_homolog_runtime' and not has_schema_privilege(current_user, 'public', 'CREATE') as restricted_role
    `);
    const schemaReady = result.rows[0]?.schema_ready === true;
    const restrictedRole = result.rows[0]?.restricted_role === true;
    const roleReady = process.env.FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE !== "true" || restrictedRole;
    return Response.json({ hyperdrive, schemaReady, vercel, pooledNeon, restrictedRole }, {
      status: roleReady && schemaReady && (hyperdrive || (vercel && pooledNeon)) ? 200 : 503,
      headers: { "Cache-Control": "no-store" } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
