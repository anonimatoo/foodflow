"use server";

import { z } from "zod";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { deleteMenuAsset, mediaAvailability, uploadMenuAsset } from "@/lib/media";
import { requireUser } from "@/lib/session";

export type UploadedPhoto = { id: string; url: string; createdAt: Date };

export async function changeMenuImage(slug: string, _: { message?: string; error?: string }, form: FormData): Promise<{ message?: string; error?: string; photo?: UploadedPhoto }> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const file = form.get("image");
  const id = z.uuid().safeParse(form.get("id"));
  try {
    if (id.success) {
      if (!await deleteMenuAsset(access.tenant.id, id.data)) return { error: "Imagem indisponível ou já usada no cardápio ou em pedidos." };
    } else {
      const status = mediaAvailability();
      if (!status.available) return { error: status.detail };
      const photo = file instanceof File && await uploadMenuAsset(access.tenant.id, file);
      if (!photo) return { error: "Use JPEG, PNG ou WebP de até 768 KiB. Verifique também o limite de 40 fotos da galeria." };
      revalidatePath(`/painel/${slug}/imagens`);
      return { message: "Imagem enviada.", photo };
    }
  } catch {
    return { error: "O serviço de imagens está indisponível. Tente novamente." };
  }
  revalidatePath(`/painel/${slug}/imagens`);
  return { message: id.success ? "Imagem excluída." : "Imagem enviada." };
}
