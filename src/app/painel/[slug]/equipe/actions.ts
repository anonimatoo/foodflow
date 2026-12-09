"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/session";
import { updateRestaurantTeam } from "@/lib/restaurant-team";
import { teamRoles } from "@/lib/team-roles";

const changeSchema = z.discriminatedUnion("operation", [
  z.object({ operation: z.literal("save"), userId: z.string().trim().pipe(z.uuid()), role: z.enum(teamRoles) }),
  z.object({ operation: z.literal("remove"), userId: z.uuid() }),
]);

type TeamState = { message?: string; error?: string };

export async function saveTeam(slug: string, _: TeamState, form: FormData): Promise<TeamState> {
  const actorId = await requireUser();
  const parsed = changeSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Revise os dados da equipe." };
  const result = await updateRestaurantTeam(actorId, slug, parsed.data);
  if (result === "forbidden") notFound();
  if (result === "unavailable") return { error: "Não foi possível alterar esse vínculo. Confira a conta e as permissões." };
  revalidatePath(`/painel/${slug}/equipe`);
  return { message: result === "unchanged" ? "A função já está registrada." : "Equipe atualizada." };
}
