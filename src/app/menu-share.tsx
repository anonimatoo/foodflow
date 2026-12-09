"use client";

import { useState } from "react";
import { Link2, QrCode } from "lucide-react";

export function MenuShare({ slug, origin }: { slug: string; origin?: string }) {
  const [qrCode, setQrCode] = useState("");
  const [status, setStatus] = useState("");
  const publicLink = () => new URL(`/cardapio/${slug}`, origin ?? window.location.origin).href;
  return <div className="menu-share">
    <div className="actions">
      <button className="button secondary" type="button" onClick={async () => {
        try {
          if (navigator.share) await navigator.share({ title: "Cardápio digital", url: publicLink() });
          else {
            await navigator.clipboard.writeText(publicLink());
            setStatus("Link copiado.");
          }
        } catch (error) {
          if (!(error instanceof Error && error.name === "AbortError")) setStatus(publicLink());
        }
      }}><Link2 size={17} aria-hidden /> Compartilhar</button>
      <button className="button secondary" type="button" aria-expanded={Boolean(qrCode)} onClick={async () => {
        if (qrCode) return setQrCode("");
        try {
          const { toDataURL } = await import("qrcode");
          setQrCode(await toDataURL(publicLink(), { width: 224 }));
        } catch {
          setStatus("Não foi possível gerar o QR Code.");
        }
      }}><QrCode size={17} aria-hidden /> QR Code</button>
    </div>
    {status && <p role="status">{status}</p>}
    {qrCode && <div className="menu-qr">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qrCode} width={224} height={224} alt="QR Code do endereço público do cardápio" />
      <a href={qrCode} download={`cardapio-${slug}.png`}>Baixar QR Code</a>
    </div>}
  </div>;
}
