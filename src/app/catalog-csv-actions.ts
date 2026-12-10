"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { csvLimitBytes } from "@/lib/catalog-csv";
import { catalogImportDigest, commitSmartCatalog, readSmartCatalog, reviewSmartCatalog, reviseImportRows, withdrawSmartBatch } from "@/lib/smart-import";
import { requireUser } from "@/lib/session";

type CsvState = { digest?: string; error?: string; message?: string; preview?: {
  name: string; description: string; priceCents: number; category?: string; duplicate: boolean; imageMissing: boolean;
}[] };

export async function importCatalog(slug: string, previous: CsvState, form: FormData): Promise<CsvState> {
  const actor = await requireUser();
  const access = await restaurantAccess(actor, slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  if (form.get("intent") === "withdraw") {
    const batch = z.uuid().safeParse(form.get("batch"));
    const result = batch.success && await withdrawSmartBatch(access.tenant.id, batch.data);
    if (!result) return { error: "Importação indisponível." };
    revalidatePath(`/painel/${slug}`);
    return { message: `${result.withdrawn} rascunhos retirados. ${result.kept} itens alterados ou utilizados foram preservados.` };
  }
  const file = form.get("csv");
  if (!(file instanceof File) || !file.size || file.size > csvLimitBytes) return { error: "Escolha um arquivo de até 128 KiB após a extração." };
  const source = z.enum(["csv", "pdf", "json", "xlsx", "photo", "text"]).catch("csv").parse(form.get("source"));
  const result = readSmartCatalog(await file.text(), source);
  if ("error" in result) return { error: result.error };
  const raw = form.get("corrections");
  const updated = typeof raw === "string" ? reviseImportRows(result.values, raw) : result;
  if ("error" in updated) return { ...previous, error: updated.error };
  const digest = source + ":" + catalogImportDigest(updated.values);
  if (form.get("intent") === "import" && previous.digest === digest) {
    try {
      const saved = await commitSmartCatalog(access.tenant.id, actor, source, updated.values, form.has("skipDuplicates"));
      if ("error" in saved) return { ...previous, error: saved.error };
      if ("duplicateBatch" in saved) return { message: "O conteúdo já foi registrado no histórico de importações." };
      revalidatePath(`/painel/${slug}`);
      return { message: `${saved.count} produtos importados como rascunho.` };
    } catch {
      return { ...previous, error: "A importação foi interrompida. O lote não foi gravado." };
    }
  }
  const rows = await reviewSmartCatalog(access.tenant.id, updated.values);
  return { digest,
    message: typeof raw === "string" ? "Correções conferidas. Confirme a importação dos rascunhos." : undefined,
    preview: rows.map(({ product, duplicate }) =>
    ({ name: product.name, description: product.description, priceCents: product.priceCents, category: product.category, duplicate, imageMissing: !product.imageUrl })) };
}
