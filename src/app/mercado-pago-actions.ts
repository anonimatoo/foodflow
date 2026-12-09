"use server";

import { notFound, redirect } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { beginOAuth, removeSandboxConnection, sandboxOAuthSettings } from "@/lib/mercado-pago/oauth";
import { requireUser } from "@/lib/session";

export async function connectMercadoPago(slug: string) {
  const userId = await requireUser();
  const access = await restaurantAccess(userId, slug);
  if (access?.role !== "owner") notFound();
  const settings = sandboxOAuthSettings();
  if (!settings) notFound();
  redirect(await beginOAuth(access.tenant.id, userId, settings));
}

export async function disconnectMercadoPago(slug: string) {
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  await removeSandboxConnection(access.tenant.id);
  redirect(`/painel/${slug}?mercadoPago=removido`);
}
