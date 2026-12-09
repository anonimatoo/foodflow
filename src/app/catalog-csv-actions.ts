"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { createHash } from "node:crypto";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { applyCatalogCsv, csvLimitBytes, inspectCatalogCsv } from "@/lib/catalog-csv";
import { requireUser } from "@/lib/session";

type CsvState = { digest?: string; error?: string; message?: string; preview?: { name: string; priceCents: number }[] };

export async function importCatalog(slug: string, previous: CsvState, form: FormData): Promise<CsvState> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const file = form.get("csv");
  if (!(file instanceof File) || !file.size || file.size > csvLimitBytes) return { error: "Escolha um CSV de até 128 KiB." };
  const content = await file.text();
  const fromPdf = form.get("source") === "pdf";
  const digest = createHash("sha256").update(fromPdf ? "pdf\0" : "csv\0").update(content).digest("hex");
  if (form.get("intent") === "import" && previous.digest === digest) {
    const result = await applyCatalogCsv(access.tenant.id, content, fromPdf);
    if ("error" in result) return { error: result.error };
    revalidatePath(`/painel/${slug}`);
    return { message: `${result.count} produtos importados como rascunho.` };
  }
  const result = inspectCatalogCsv(content);
  if (!result.values) return { error: result.error };
  return { digest, preview: result.values.map(({ name, priceCents }) => ({ name, priceCents })) };
}
