"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/lib/db";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { billingAccounts, billingPlans, financialAudit, platformOperatingCosts } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { priceInCents } from "@/lib/validation";

type State = { error?: string; message?: string };

export async function savePlatformBilling(_: State, form: FormData): Promise<State> {
  const actorId = await requireUser();
  if (!isPlatformAdmin(actorId)) notFound();
  if (form.get("operation") === "cost") {
    const entry = z.object({ description: z.string().trim().min(3).max(120), cost: z.string() }).safeParse(Object.fromEntries(form));
    if (!entry.success) return { error: "Informe a descrição e o custo em reais." };
    const amountCents = priceInCents(entry.data.cost);
    if (!Number.isSafeInteger(amountCents) || amountCents < 1) return { error: "Informe um valor maior que zero." };
    await db().insert(platformOperatingCosts).values({ actorId, description: entry.data.description, amountCents });
  } else if (form.get("operation") === "commission") {
    const parsed = z.object({ tenantId: z.uuid(), kind: z.enum(["plan", "fixed", "percent"]), value: z.string(), consent: z.literal("on") })
      .safeParse(Object.fromEntries(form));
    if (!parsed.success || process.env.MP_ENVIRONMENT !== "sandbox") return { error: "Confirme a edição de teste." };
    const { tenantId, kind, value } = parsed.data;
    const amount = priceInCents(value);
    if (kind !== "plan" && (!Number.isSafeInteger(amount) || amount < 0 || (kind === "percent" && amount >= 10000))) {
      return { error: "Informe um valor ou percentual válido." };
    }
    const saved = await db().transaction(async (tx) => {
      const [updated] = await tx.update(billingAccounts).set({ overrideKind: kind === "plan" ? null : kind,
        overrideAmount: kind === "plan" ? null : amount, updatedAt: new Date() }).where(eq(billingAccounts.tenantId, tenantId)).returning();
      if (!updated) return false;
      await tx.insert(financialAudit).values({ tenantId, actorId, action: "billing.test_commission_updated" });
      return true;
    });
    if (!saved) return { error: "O restaurante não tem vínculo de plano." };
  } else {
    const parsed = z.object({ key: z.string().regex(/^[a-z0-9-]{2,32}$/), name: z.string().trim().min(2).max(70),
      monthly: z.string(), annual: z.string(), orderFee: z.string(), trialDays: z.coerce.number().int().min(0).max(365) }).safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: "Revise nome, código e período de teste." };
    const { key, name, monthly, annual, orderFee, trialDays } = parsed.data;
    const monthlyCents = priceInCents(monthly);
    const annualCents = annual.trim() ? priceInCents(annual) : null;
    if (annualCents !== null && (!Number.isSafeInteger(annualCents) || annualCents <= 0)) return { error: "Informe o preço anual ou deixe em branco." };
    const orderFeeCents = priceInCents(orderFee);
    if (![monthlyCents, orderFeeCents].every((amount) => Number.isSafeInteger(amount) && amount >= 0)) return { error: "Revise os valores do plano." };
    await db().transaction(async (tx) => {
      const values = { name, monthlyCents, annualCents, orderFeeCents, trialDays, active: form.has("active") };
      await tx.insert(billingPlans).values({ key, ...values }).onConflictDoUpdate({ target: billingPlans.key, set: values });
      await tx.insert(financialAudit).values({ actorId, action: "billing.plan_saved", reference: key });
    });
  }
  revalidatePath("/admin");
  revalidatePath("/planos");
  return { message: "Configuração registrada." };
}
