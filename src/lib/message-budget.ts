import { createHash } from "node:crypto";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { messageBudgets, messageReservations } from "./schema";

const dayStart = sql`date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'`;
const monthInBrazil = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit",
});

export function billingMonth(now = new Date()) {
  return monthInBrazil.format(now);
}

export async function setMessageBudget(tenantId: string, monthlyMicros: number, allowPaid: boolean, dailyLimit = 30) {
  const values = { monthlyMicros, allowPaid, dailyLimit };
  await db().insert(messageBudgets).values({ tenantId, ...values })
    .onConflictDoUpdate({ target: messageBudgets.tenantId, set: values });
}

export async function messageBudgetSummary(tenantId: string, month = billingMonth()) {
  const [budget] = await db().select().from(messageBudgets).where(eq(messageBudgets.tenantId, tenantId));
  const usage = await db().select({
    state: messageReservations.state, micros: sql<string>`sum(${messageReservations.micros})`,
  }).from(messageReservations).where(and(eq(messageReservations.tenantId, tenantId), eq(messageReservations.billingMonth, month)))
    .groupBy(messageReservations.state);
  const [{ dailyCount }] = await db().select({ dailyCount: sql<number>`count(*)::integer` }).from(messageReservations)
    .where(and(eq(messageReservations.tenantId, tenantId), gte(messageReservations.createdAt, dayStart)));
  return {
    dailyLimit: budget?.dailyLimit ?? 30, dailyCount,
    monthlyMicros: budget?.monthlyMicros ?? 0, allowPaid: budget?.allowPaid ?? false,
    reservedMicros: Number(usage.find((row) => row.state === "reserved")?.micros ?? 0),
    consumedMicros: Number(usage.find((row) => row.state === "consumed")?.micros ?? 0),
  };
}

export async function reserveMessageBudget(tenantId: string, eventKey: string, estimatedMicros: number) {
  if (!eventKey || eventKey.length > 300 || !Number.isSafeInteger(estimatedMicros) || estimatedMicros < 0) return "invalid";
  const eventHash = createHash("sha256").update(eventKey).digest("hex");
  const month = billingMonth();
  return db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenantId}, 42))`);
    const [exists] = await tx.select({ eventHash: messageReservations.eventHash }).from(messageReservations)
      .where(and(eq(messageReservations.tenantId, tenantId), eq(messageReservations.eventHash, eventHash)));
    if (exists) return "duplicate";
    const [budget] = await tx.select().from(messageBudgets).where(eq(messageBudgets.tenantId, tenantId)).for("update");
    const [{ dailyCount }] = await tx.select({ dailyCount: sql<number>`count(*)::integer` }).from(messageReservations)
      .where(and(eq(messageReservations.tenantId, tenantId), gte(messageReservations.createdAt, dayStart)));
    if (dailyCount >= (budget?.dailyLimit ?? 30)) return "daily_limit";
    if (estimatedMicros > 0 && !budget?.allowPaid) return "disabled";
    if (estimatedMicros > 0) {
      const [usage] = await tx.select({ micros: sql<string>`coalesce(sum(${messageReservations.micros}), 0)` })
        .from(messageReservations).where(and(eq(messageReservations.tenantId, tenantId),
          eq(messageReservations.billingMonth, month), inArray(messageReservations.state, ["reserved", "consumed"])));
      if (Number(usage.micros) + estimatedMicros > budget!.monthlyMicros) return "limit";
    }
    await tx.insert(messageReservations).values({ tenantId, eventHash, billingMonth: month, micros: estimatedMicros });
    return "reserved";
  });
}

export async function resolveMessageReservation(tenantId: string, eventKey: string, deliveredToProvider: boolean) {
  const eventHash = createHash("sha256").update(eventKey).digest("hex");
  const [record] = await db().update(messageReservations).set({ state: deliveredToProvider ? "consumed" : "released" })
    .where(and(eq(messageReservations.tenantId, tenantId), eq(messageReservations.eventHash, eventHash),
      eq(messageReservations.state, "reserved"))).returning({ eventHash: messageReservations.eventHash });
  return Boolean(record);
}
