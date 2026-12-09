"use server";

import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { restaurantAccess } from "@/lib/access";
import { advanceKitchenOrder, mayUseKitchen } from "@/lib/kitchen";
import { requireUser } from "@/lib/session";

const input = z.object({ id: z.uuid(), from: z.enum(["confirmed", "preparing", "ready", "out_for_delivery"]) });

export async function advanceOrder(slug: string, _: { message?: string }, form: FormData): Promise<{ message?: string }> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayUseKitchen(access.role)) notFound();
  const parsed = input.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { message: "Ação indisponível." };
  const changed = await advanceKitchenOrder(access.tenant.id, parsed.data.id, parsed.data.from, access.role);
  revalidatePath(`/painel/${slug}/cozinha`);
  if (!changed) return { message: "O pedido mudou ou está indisponível. Confira o painel atualizado." };
  return {};
}
