"use server";

import { z } from "zod";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { deleteMenuAsset, uploadMenuAsset } from "@/lib/media";
import { requireUser } from "@/lib/session";

export async function changeMenuImage(slug: string, _: { message?: string; error?: string }, form: FormData): Promise<{ message?: string; error?: string }> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const file = form.get("image");
  const id = z.uuid().safeParse(form.get("id"));
  try {
    if (id.success) {
      if (!await deleteMenuAsset(access.tenant.id, id.data)) return { error: "Imagem indisponível ou já usada no cardápio ou em pedidos." };
    } else if (!(file instanceof File) || !await uploadMenuAsset(access.tenant.id, file)) {
      return { error: "Use JPEG, PNG ou WebP de até 768 KiB. Verifique também o limite da galeria." };
    }
  } catch {
    return { error: "O serviço de imagens está indisponível. Tente novamente." };
  }
  revalidatePath(`/painel/${slug}/imagens`);
  return { message: id.success ? "Imagem excluída." : "Imagem enviada." };
}
