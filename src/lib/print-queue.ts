import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, asc, eq, gt, inArray, lte } from "drizzle-orm";
import { db } from "./db";
import { kitchenTicket } from "./print-tickets";
import { orders, printDevices, printJobs } from "./schema";

export type PrintResult = "sent" | "offline" | "uncertain";
type Transaction = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];
type Device = typeof printDevices.$inferSelect;
const operationStates = ["confirmed", "preparing", "ready", "out_for_delivery", "completed"] as const;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function pairPrintDevice(tenantId: string, device: Pick<Device, "name" | "sector" | "width" | "automatic">) {
  const token = randomBytes(32).toString("hex");
  await db().insert(printDevices).values({ ...device, tenantId, tokenHash: hash(token) });
  return token;
}

export async function findPrintDevice(authorization: string | null) {
  const token = /^Bearer ([a-f0-9]{64})$/.exec(authorization ?? "")?.[1];
  if (!token) return;
  const [device] = await db().select().from(printDevices).where(and(eq(printDevices.active, true), eq(printDevices.tokenHash, hash(token))));
  return device;
}

export async function queueAutomaticPrint(tx: Transaction, tenantId: string, orderId: string) {
  const devices = await tx.select({ id: printDevices.id }).from(printDevices)
    .where(and(eq(printDevices.tenantId, tenantId), eq(printDevices.active, true), eq(printDevices.automatic, true)));
  if (devices.length) await tx.insert(printJobs)
    .values(devices.map(({ id }) => ({ tenantId, orderId, deviceId: id, requestKey: "automatic" })))
    .onConflictDoNothing();
}

export async function queueReprint(tenantId: string, orderId: string, deviceId: string, userId: string, requestKey: string) {
  return db().transaction(async (tx) => {
    const [order] = await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.tenantId, tenantId), eq(orders.id, orderId),
      eq(orders.financialStatus, "approved"), inArray(orders.operationalStatus, operationStates))).for("share");
    const [device] = await tx.select({ id: printDevices.id }).from(printDevices).where(and(eq(printDevices.tenantId, tenantId),
      eq(printDevices.id, deviceId), eq(printDevices.active, true))).for("share");
    if (!order || !device) return false;
    await tx.insert(printJobs).values({ tenantId, orderId, deviceId, requestedBy: userId, requestKey }).onConflictDoNothing();
    return true;
  });
}

export async function claimPrintJob(device: Device) {
  const job = await db().transaction(async (tx) => {
    const now = new Date();
    const [active] = await tx.update(printDevices).set({ lastSeenAt: now })
      .where(and(eq(printDevices.id, device.id), eq(printDevices.tenantId, device.tenantId), eq(printDevices.active, true))).returning();
    if (!active) return;
    const scoped = and(eq(printJobs.deviceId, device.id), eq(printJobs.tenantId, device.tenantId));
    await tx.update(printJobs).set({ status: "uncertain", result: "lease_expired", lease: null, leaseUntil: null })
      .where(and(scoped, eq(printJobs.status, "leased"), lte(printJobs.leaseUntil, now)));
    // One active claim at a time per printer. A lease expiring is ambiguous and never retried automatically.
    const [leased] = await tx.select({ id: printJobs.id }).from(printJobs).where(and(scoped, eq(printJobs.status, "leased"))).limit(1);
    if (leased) return;
    const [pending] = await tx.select().from(printJobs).where(and(scoped, eq(printJobs.status, "pending"), lte(printJobs.availableAt, now)))
      .orderBy(asc(printJobs.createdAt), asc(printJobs.id)).limit(1).for("update", { skipLocked: true });
    if (!pending) return;
    const [claim] = await tx.update(printJobs).set({ status: "leased", attempts: pending.attempts + 1,
      lease: randomUUID(), leaseUntil: new Date(now.getTime() + 60_000) }).where(eq(printJobs.id, pending.id)).returning();
    return claim;
  });
  if (!job?.lease) return;
  const ticket = await kitchenTicket(device.tenantId, job.orderId, "kitchen");
  if (!ticket) {
    await db().update(printJobs).set({ status: "failed", result: "order_unavailable", lease: null, leaseUntil: null })
      .where(and(eq(printJobs.id, job.id), eq(printJobs.lease, job.lease)));
    return;
  }
  return { id: job.id, lease: job.lease, width: device.width, sector: device.sector, ticket };
}

export async function finishPrintJob(device: Device, jobId: string, lease: string, result: PrintResult) {
  return db().transaction(async (tx) => {
    const match = and(eq(printJobs.id, jobId), eq(printJobs.tenantId, device.tenantId), eq(printJobs.deviceId, device.id),
      eq(printJobs.lease, lease), eq(printJobs.status, "leased"), gt(printJobs.leaseUntil, new Date()));
    const [job] = await tx.select({ attempts: printJobs.attempts }).from(printJobs).where(match).for("update");
    if (!job) return false;
    const retry = result === "offline" && job.attempts < 3;
    await tx.update(printJobs).set({
      status: retry ? "pending" : result === "offline" ? "failed" : result,
      availableAt: new Date(Date.now() + (retry ? job.attempts * 30_000 : 0)),
      result, lease: null, leaseUntil: null,
    }).where(eq(printJobs.id, jobId));
    return true;
  });
}
