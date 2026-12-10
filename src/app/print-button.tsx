"use client";

export function PrintButton() {
  return <button className="button no-print" type="button" onClick={() => window.print()}>Imprimir ou salvar em PDF</button>;
}
