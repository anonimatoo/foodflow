"use client";

import { useActionState, useState } from "react";
import { Braces, Camera, FileSpreadsheet } from "lucide-react";
import { formatPrice } from "@/lib/money";
import { PdfCatalogInput } from "./pdf-catalog-input";
import { importCatalog } from "./catalog-csv-actions";

type ReviewField = "name" | "price" | "description" | "category";
type Repairs = Record<number, Partial<Record<ReviewField, string>>>;

type Source = "csv" | "json" | "xlsx" | "pdf";
const sources = [
  { key: "csv", label: "CSV", detail: "Modelo FoodFlow", icon: FileSpreadsheet },
  { key: "xlsx", label: "Excel", detail: "Planilhas XLSX", icon: FileSpreadsheet },
  { key: "json", label: "JSON / JSON-LD", detail: "Exportações estruturadas", icon: Braces },
  { key: "pdf", label: "PDF, imagem e texto", detail: "OCR e texto copiado", icon: Camera },
] as const;
const accepts = { csv: ".csv,text/csv", json: ".json,application/json", xlsx: ".xlsx", pdf: ".pdf" };

async function workbookFile(file: File) {
  if (!file.size || file.size > 2 * 1024 * 1024) throw new Error("Escolha um XLSX de até 2 MiB.");
  const data = await file.arrayBuffer();
  const worker = new Worker(new URL("./catalog-xlsx.worker.ts", import.meta.url), { type: "module" });
  try {
    const rows = await new Promise<unknown[]>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("A leitura do XLSX excedeu 10 segundos.")), 10_000);
      worker.onmessage = ({ data: result }) => {
        clearTimeout(timeout);
        if (Array.isArray(result.rows)) resolve(result.rows);
        else reject(new Error(result.error || "A planilha está inválida."));
      };
      worker.onerror = () => {
        clearTimeout(timeout);
        reject(new Error("Não foi possível ler a planilha."));
      };
      worker.postMessage(data, [data]);
    });
    return new File([JSON.stringify(rows)], "planilha-extraida.json", { type: "application/json" });
  } finally { worker.terminate(); }
}

export function CatalogCsvForm({ slug, history = [] }: { slug: string; history?: {
  id: string; source: string; count: number; createdAt: Date; withdrawnAt: Date | null;
}[] }) {
  const [selected, setSelected] = useState<File | null>(null);
  const [extractedSource, setExtractedSource] = useState<"pdf" | "photo" | "text">("text");
  const [source, setSource] = useState<Source>("csv");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const [ready, setReady] = useState(false);
  const [repairs, setRepairs] = useState<Repairs>({});
  const [state, action, pending] = useActionState(importCatalog.bind(null, slug), {});
  function changeSource(value: Source) {
    setSource(value); setSelected(null); setError(""); setReady(false); setRepairs({});
  }
  return <>
    <form className="form smart-import" action={(data) => {
      if (data.get("intent") === "preview") {
        setReady(true);
        setRepairs({});
      } else if (Object.keys(repairs).length) {
        data.set("corrections", JSON.stringify(Object.entries(repairs).map(([row, edit]) => ({ row: Number(row), ...edit }))));
      }
      if (selected) data.set("csv", selected);
      data.set("source", source === "pdf" ? extractedSource : source);
      action(data);
    }}>
      <fieldset disabled={reading || pending} className="promotion-fields">
        <legend>1. Escolha a origem</legend>
        <div className="import-sources" aria-label="Fontes suportadas">{sources.map(({ key, label, detail, icon: Icon }) =>
          <button type="button" key={key} aria-pressed={source === key} onClick={() => changeSource(key)}>
            <Icon aria-hidden /><strong>{label}</strong><small>{detail}</small>
          </button>)}</div>
        <label>Formato<select value={source} onChange={(event) => changeSource(event.currentTarget.value as Source)}><option value="csv">CSV do FoodFlow</option><option value="xlsx">Planilha XLSX</option>
          <option value="json">JSON estruturado</option><option value="pdf">PDF, imagem ou texto copiado</option></select></label>
        {source !== "pdf" && <label>Arquivo {source.toUpperCase()}<input key={source} type="file" accept={accepts[source]} onChange={async (event) => {
          const file = event.currentTarget.files?.[0];
          setSelected(null); setError(""); setReady(false); setRepairs({});
          if (!file) return;
          if (source !== "xlsx") { setSelected(file); return; }
          setReading(true);
          try { setSelected(await workbookFile(file)); }
          catch (cause) { setError(cause instanceof Error ? cause.message : "Não foi possível ler o XLSX."); }
          finally { setReading(false); }
        }} /></label>}
        {source === "pdf" && <PdfCatalogInput onReviewed={(file, provenance) => { setSelected(file); setExtractedSource(provenance); setReady(false); setRepairs({}); }} />}
      </fieldset>
      {reading && <p role="status">Preparando a primeira aba no navegador…</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {ready && state.error && <p className="error" role="alert">{state.error}</p>}
      {state.message && <p role="status">{state.message}</p>}
      <div className="actions">
        <button className="button secondary" name="intent" value="preview" disabled={pending || reading || !selected}>
          {source === "csv" || source === "pdf" ? "Validar CSV" : "Validar arquivo"}
        </button>
      </div>
      {ready && state.preview && <fieldset className="promotion-fields">
        <legend>2. Revise os produtos e confirme</legend>
        <p>{state.preview.length} registros reconhecidos. Os itens novos entram como rascunhos.</p>
        <ul className="product-list">{state.preview.map((row, index) =>
          <li key={index}><div><span>{row.name}{row.category && ` · ${row.category}`}
            <small>{row.duplicate ? " · Duplicado" : ""}{row.imageMissing ? " · Sem foto" : ""}</small>
          </span><details><summary>Corrigir produto {index + 1}</summary>
            <div className="form">
              {([
                ["name", "Nome", row.name, 100],
                ["price", "Preço em reais", (row.priceCents / 100).toFixed(2).replace(".", ","), 16],
                ["category", "Categoria", row.category ?? "", 80],
                ["description", "Descrição", row.description, 500],
              ] as const).map(([field, label, original, length]) => <label key={field}>{label} do registro {index + 1}
                <input value={repairs[index]?.[field] ?? original} maxLength={length} inputMode={field === "price" ? "decimal" : undefined}
                  onChange={(event) => {
                    const value = event.target.value;
                    setRepairs((previous) => ({ ...previous, [index]: { ...previous[index], [field]: value } }));
                  }} />
              </label>)}
            </div>
          </details></div><strong>{formatPrice(row.priceCents)}</strong></li>,
        )}</ul>
        {state.preview.some((row) => row.duplicate) && <label className="check-label">
          <input type="checkbox" name="skipDuplicates" /> Ignorar duplicados e importar só produtos novos
        </label>}
        {Object.keys(repairs).length > 0 && <button className="button secondary" name="intent" value="revise" disabled={pending}>Conferir correções</button>}
        <button className="button" name="intent" value="import" disabled={pending}>Importar rascunhos</button>
      </fieldset>}
    </form>
    {history.length > 0 && <section><h3>Importações recentes</h3><ul className="catalog-import-history">
      {history.map((batch) => <li key={batch.id}>
        <span>{batch.source.toUpperCase()} · {batch.count} produtos · {batch.createdAt.toLocaleDateString("pt-BR")}
          {batch.withdrawnAt && " · Retirada concluída"}</span>
        {!batch.withdrawnAt && <form action={action} onSubmit={(event) => {
          if (!window.confirm("Retirar os rascunhos que ainda estão como foram importados?")) event.preventDefault();
          else setReady(true);
        }}>
          <input type="hidden" name="batch" value={batch.id} />
          <button className="button secondary" name="intent" value="withdraw" disabled={pending}>Desfazer importação</button>
        </form>}
      </li>)}
    </ul></section>}
  </>;
}
