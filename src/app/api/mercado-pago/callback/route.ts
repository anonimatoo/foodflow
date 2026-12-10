import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { claimOAuthState, sandboxOAuthSettings, saveSellerConnection } from "@/lib/mercado-pago/oauth";
import { memberships, tenants } from "@/lib/schema";
import { requireUser } from "@/lib/session";

export async function GET(request: NextRequest) {
  const settings = sandboxOAuthSettings();
  if (!settings) return new NextResponse(null, { status: 404 });

  const ownerId = await requireUser();
  const { searchParams } = request.nextUrl;
  const state = searchParams.get("state") ?? "";
  const code = searchParams.get("code");
  const authorization = await claimOAuthState(ownerId, state);
  if (!authorization) return new NextResponse("Autorização inválida ou expirada.", { status: 400 });

  const [tenant] = await db().select({ slug: tenants.slug }).from(tenants)
    .innerJoin(memberships, and(eq(memberships.tenantId, tenants.id), eq(memberships.userId, ownerId), eq(memberships.role, "owner")))
    .where(eq(tenants.id, authorization.tenantId));
  if (!tenant) return new NextResponse(null, { status: 404 });

  let result = "negado";
  if (code && code.length <= 2048 && !searchParams.has("error")) {
    try {
      const response = await settings.client.create({
        body: { client_id: settings.clientId, client_secret: settings.clientSecret, redirect_uri: settings.redirectUri, code },
      });
      result = await saveSellerConnection(authorization, settings.encryptionKey, response) ? "conectado" : "incompativel";
    } catch {
      result = "erro";
    }
  }
  const back = new URL(`/painel/${tenant.slug}/pagamentos`, settings.redirectUri);
  back.searchParams.set("mercadoPago", result);
  return NextResponse.redirect(back, { headers: { "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } });
}
