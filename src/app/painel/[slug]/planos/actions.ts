"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { estimatePlan, readTenantBilling } from "@/lib/billing";
import { restaurantAccess } from "@/lib/access";
import { beginSandboxSubscription, manageSandboxSubscription } from "@/lib/mercado-pago/subscriptions";
import { couponCode } from "@/lib/coupons";
import { db } from "@/lib/db";
import { billingAccounts, billingPlans, checkoutCoupons, financialAudit, pricingRecommendations, tenantSettings } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { priceInCents } from "@/lib/validation";

type State = { message?: string; error?: string };

export async function financeSettings(slug: string, _: State, form: FormData): Promise<State> {
  const actorId = await requireUser();
  const access = await restaurantAccess(actorId, slug);
  if (access?.role !== "owner") notFound();
  const tenantId = access.tenant.id;
  const operation = form.get("operation");
  if (operation === "pricing") {
    const info = await readTenantBilling(tenantId);
    const plan = info.recommendation;
    if (!plan) return { error: "Ainda não há plano disponível para comparação." };
    await db().insert(pricingRecommendations).values({
      tenantId, actorId, planKey: plan.key, planName: plan.name, projectedOrderCount: info.projected,
      projectedMonthlyCents: estimatePlan(plan.monthlyCents, plan.orderFeeCents, info.projected),
    });
  } else if (operation === "profile") {
    const parsed = z.object({
      address: z.string().trim().max(250), cancellation: z.string().trim().max(500),
      installments: z.coerce.number().int().min(1).max(12),
    }).safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: "Revise endereço, política e limite de parcelas." };
    const details = { businessAddress: parsed.data.address || null, cancellationPolicy: parsed.data.cancellation || null,
      maxInstallments: parsed.data.installments };
    await db().insert(tenantSettings).values({ tenantId, ...details })
      .onConflictDoUpdate({ target: tenantSettings.tenantId, set: details });
  } else if (operation === "coupon") {
    const parsed = z.object({
      code: couponCode, kind: z.enum(["fixed", "percent"]), amount: z.string(),
      minimum: z.string(), maxUses: z.union([z.literal(""), z.coerce.number().int().min(1).max(100000)]),
    }).safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: "Revise o código e o limite de usos." };
    const { code, kind, amount, minimum, maxUses } = parsed.data;
    const cents = priceInCents(amount);
    const minimumCents = priceInCents(minimum);
    if (!Number.isSafeInteger(cents) || !(cents > 0) || (kind === "percent" && cents >= 10000) ||
        !Number.isSafeInteger(minimumCents) || minimumCents < 0) return { error: "Informe valores válidos para o cupom." };
    const [saved] = await db().insert(checkoutCoupons).values({ tenantId, code, kind, amount: cents, minimumCents,
      maxUses: maxUses === "" ? null : maxUses }).onConflictDoNothing().returning({ id: checkoutCoupons.id });
    if (!saved) return { error: "Já existe um cupom com esse código." };
  } else if (operation === "disable") {
    const id = z.uuid().safeParse(form.get("id"));
    if (!id.success) return { error: "Cupom inválido." };
    await db().update(checkoutCoupons).set({ active: false })
      .where(and(eq(checkoutCoupons.tenantId, tenantId), eq(checkoutCoupons.id, id.data)));
  } else if (operation === "subscribe") {
    const selection = z.object({ plan: z.string().regex(/^[a-z0-9-]{2,32}:[0-9]{1,8}:[0-9]{1,8}:(1|12)$/), payer: z.string().trim().toLowerCase().email().max(254), consent: z.literal("on") })
      .safeParse(Object.fromEntries(form));
    if (!selection.success) return { error: "Confirme o plano, o comprador de teste e a autorização." };
    try {
      const result = await beginSandboxSubscription(tenantId, actorId, slug, ...quotedPlan(selection.data.plan, selection.data.payer));
      revalidatePath(`/painel/${slug}/planos`);
      if (result !== "created") return { error: result === "unconfirmed" ? "Autorização pendente. Consulte o provedor antes de tentar outra assinatura." : "Não há autorização de teste disponível para esta seleção." };
      return { message: "Abra o link oficial para autorizar a assinatura de teste." };
    } catch { return { error: "Não foi possível iniciar a assinatura de teste." }; }
  } else if (operation === "sync" || operation === "cancel") {
    try {
      if (!await manageSandboxSubscription(tenantId, operation)) return { error: "O provedor ainda não confirmou essa operação." };
      await db().insert(financialAudit).values({ tenantId, actorId, action: `billing.operator_${operation}` });
    } catch { return { error: "A consulta ao provedor não foi concluída." }; }
  } else if (operation === "trial") {
    const planKey = z.string().min(1).max(35).safeParse(form.get("plan"));
    if (!planKey.success || form.get("consent") !== "on") return { error: "Selecione um plano e confirme o teste sem cobrança." };
    const [plan] = await db().select().from(billingPlans).where(and(eq(billingPlans.key, planKey.data), eq(billingPlans.active, true)));
    if (!plan?.trialDays) return { error: "Este plano não oferece período experimental." };
    const recorded = await db().transaction(async (tx) => {
      const [added] = await tx.insert(billingAccounts).values({ tenantId, planKey: plan.key, state: "trial",
        monthlySnapshotCents: plan.monthlyCents, orderFeeSnapshotCents: plan.orderFeeCents,
        trialUntil: new Date(Date.now() + plan.trialDays * 86400000) }).onConflictDoNothing().returning();
      if (!added) return false;
      await tx.insert(financialAudit).values({ tenantId, actorId, action: "billing.trial_started", reference: plan.key });
      return true;
    });
    if (!recorded) return { error: "O restaurante já tem um vínculo de plano." };
  } else {
    return { error: "Ação desconhecida." };
  }
  revalidatePath(`/painel/${slug}/planos`);
  revalidatePath(`/checkout/${slug}`);
  return { message: "Configuração salva." };
}

function quotedPlan(value: string, payer: string): [string, string, number, number, 1 | 12] {
  const [key, price, orderFee, period] = value.split(":");
  return [key, payer, Number(price), Number(orderFee), period === "12" ? 12 : 1];
}
