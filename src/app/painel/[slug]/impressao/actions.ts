"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { pairPrintDevice, queueReprint } from "@/lib/print-queue";
import { printDevices } from "@/lib/schema";
import { requireUser } from "@/lib/session";

type Result = { error?: string; message?: string; token?: string };
const operation = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("pair"), name: z.string().trim().min(2).max(60), sector: z.string().trim().min(2).max(50),
    width: z.enum(["58", "80"]), automatic: z.boolean() }),
  z.object({ operation: z.literal("revoke"), deviceId: z.uuid() }),
  z.object({ operation: z.literal("reprint"), deviceId: z.uuid(), orderId: z.uuid(), requestKey: z.uuid() }),
]);

export async function savePrintDevice(slug: string, _: Result, form: FormData): Promise<Result> {
  const actor = await requireUser();
  const access = await restaurantAccess(actor, slug);
  if (access?.role !== "owner") notFound();
  const parsed = operation.safeParse({ ...Object.fromEntries(form), automatic: form.has("automatic") });
  if (!parsed.success) return { error: "Revise os dados da impressora." };
  const change = parsed.data;
  const tenantId = access.tenant.id;
  if (change.operation === "pair") {
    const token = await pairPrintDevice(tenantId, { width: change.width === "58" ? 58 : 80,
      name: change.name, sector: change.sector, automatic: change.automatic });
    revalidatePath(`/painel/${slug}/impressao`);
    return { message: "Impressora registrada.", token };
  }
  if (change.operation === "revoke") {
    await db().update(printDevices).set({ active: false, automatic: false })
      .where(and(eq(printDevices.id, change.deviceId), eq(printDevices.tenantId, tenantId)));
  } else if (!await queueReprint(tenantId, change.orderId, change.deviceId, actor, change.requestKey)) {
    return { error: "Pedido pago ou impressora autorizada indisponível." };
  }
  revalidatePath(`/painel/${slug}/impressao`);
  return { message: change.operation === "revoke" ? "Acesso revogado para esta impressora." : "Solicitação de impressão registrada." };
}
