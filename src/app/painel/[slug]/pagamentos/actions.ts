"use server";

import { z } from "zod";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { restaurantAccess } from "@/lib/access";
import { loadPaymentOrder, reconcilePayment, reverseSandboxPayment } from "@/lib/mercado-pago/payments";
import { requireUser } from "@/lib/session";

export async function managePayment(slug: string, _: { message?: string }, form: FormData): Promise<{ message?: string }> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const data = z.object({ id: z.uuid(), operation: z.enum(["refresh", "cancel", "refund"]) }).safeParse(Object.fromEntries(form));
  if (!data.success) return { message: "Ação inválida." };
  const record = await loadPaymentOrder(data.data.id);
  if (!record || record.order.tenantId !== access.tenant.id || !record.charge.providerPaymentId) notFound();
  let confirmed: boolean;
  try {
    confirmed = data.data.operation === "refresh"
      ? await reconcilePayment(record.order, record.charge, record.charge.providerPaymentId)
      : await reverseSandboxPayment(record.order, record.charge, data.data.operation);
  } catch {
    confirmed = false;
  }
  revalidatePath(`/painel/${slug}/pagamentos`);
  revalidatePath(`/painel/${slug}/cozinha`);
  return { message: confirmed ? "Resposta conciliada com o provedor de teste." : "Operação ainda não confirmada pelo provedor." };
}
