"use server";

import { notFound, redirect } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { beginOAuth, removeSandboxConnection, rotateSandboxEncryption, sandboxOAuthSettings } from "@/lib/mercado-pago/oauth";
import { checkSandboxSeller } from "@/lib/mercado-pago/payments";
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
  const actorId = await requireUser();
  const access = await restaurantAccess(actorId, slug);
  if (access?.role !== "owner") notFound();
  await removeSandboxConnection(access.tenant.id, actorId);
  redirect(`/painel/${slug}/pagamentos?mercadoPago=removido`);
}

export async function diagnoseMercadoPago(slug: string, _: { message?: string }, form: FormData): Promise<{ message?: string }> {
  const actorId = await requireUser();
  const access = await restaurantAccess(actorId, slug);
  if (access?.role !== "owner") notFound();
  try {
    if (form.get("operation") === "rotate") {
      return { message: await rotateSandboxEncryption(access.tenant.id, actorId)
        ? "Criptografia da conexão verificada com a chave atual." : "Não há chave anterior configurada ou conexão disponível." };
    }
    const status = await checkSandboxSeller(access.tenant.id);
    const messages = {
      unconfigured: "Configure o sandbox pelo gerenciador de segredos.",
      disconnected: "Conecte uma conta de vendedor de teste válida.",
      verified: "O Mercado Pago confirmou a identidade do vendedor de teste.",
      mismatch: "O identificador retornado diverge da conta conectada.",
      unavailable: "O Mercado Pago ainda não respondeu à consulta autenticada.",
    };
    return { message: messages[status] };
  } catch { return { message: "A verificação da conta de teste não foi concluída." }; }
}
