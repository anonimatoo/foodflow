"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { setMessageBudget } from "@/lib/message-budget";
import { requireUser } from "@/lib/session";
import { priceInCents } from "@/lib/validation";

export async function saveBudget(slug: string, _: { message?: string }, form: FormData): Promise<{ message?: string }> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const cents = priceInCents(String(form.get("monthly") ?? "").trim());
  if (!Number.isSafeInteger(cents) || cents < 0) return { message: "Informe um limite mensal válido em reais." };
  await setMessageBudget(access.tenant.id, cents * 10000, form.has("allowPaid") && cents > 0);
  revalidatePath(`/painel/${slug}`);
  return { message: "Orçamento salvo. O envio automatizado continua inativo." };
}
