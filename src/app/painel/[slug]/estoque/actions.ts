"use server";

import { auditMutation } from "@/lib/operation-audit";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { ingredientQuantity, moveIngredient, saveRecipeLine } from "@/lib/ingredient-stock";
import { ingredients } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { priceInCents } from "@/lib/validation";

type State = { message?: string; error?: string };
const quantity = z.string().transform(ingredientQuantity).pipe(z.number().int().nonnegative().max(999_999_999));
const inputs = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("create"), name: z.string().trim().min(2).max(80),
    unit: z.enum(["g", "ml", "un"]), minimum: quantity }),
  z.object({ operation: z.literal("move"), kind: z.enum(["purchase", "consumption", "waste"]),
    ingredientId: z.uuid(), requestId: z.uuid(), quantity: quantity.refine((amount) => amount > 0), cost: z.string().optional() }),
  z.object({ operation: z.literal("recipe"), ingredientId: z.uuid(), productId: z.uuid(),
    portions: z.coerce.number().int().min(1).max(10_000), quantity }),
]);

export async function saveStock(slug: string, _: State, form: FormData): Promise<State> {
  return auditMutation("stock.change", async (advance) => {
    const actor = await requireUser();
    const access = await restaurantAccess(actor, slug);
    if (!access || !mayEditMenu(access.role)) notFound();
    const parsed = inputs.safeParse(Object.fromEntries(form));
    if (!parsed.success) return { error: "Revise os campos do estoque." };
    const data = parsed.data;
    const tenantId = access.tenant.id;
    advance("persistência");
    if (data.operation === "create") {
      const [row] = await db().insert(ingredients).values({ tenantId, name: data.name.normalize("NFC"), unit: data.unit, minimum: data.minimum })
        .onConflictDoNothing().returning({ id: ingredients.id });
      if (!row) return { error: "Já existe um ingrediente com esse nome." };
    } else if (data.operation === "move") {
      const costCents = data.kind === "purchase" ? priceInCents(data.cost?.trim() ?? "") : null;
      if (costCents !== null && !Number.isSafeInteger(costCents)) return { error: "Informe o custo da compra em reais." };
      const result = await moveIngredient(tenantId, actor, { kind: data.kind, requestId: data.requestId, ingredientId: data.ingredientId,
        quantity: data.quantity, costCents });
      if (result === "balance") return { error: "A quantidade ultrapassa o saldo ou o limite do estoque." };
      if (result === "unavailable" || result === "conflict") return { error: "Movimento indisponível. Atualize a página e confira os dados." };
      if (result === "duplicate") return { message: "Movimento já registrado." };
    } else if (!await saveRecipeLine(tenantId, data)) {
      return { error: "Produto ou ingrediente indisponível neste restaurante." };
    }
    advance("revalidação");
    revalidatePath(`/painel/${slug}/estoque`);
    return { message: "Registro atualizado." };
  });
}
