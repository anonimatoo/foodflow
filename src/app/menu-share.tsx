"use client";

import { useState } from "react";
import { Link2, MessageCircle, QrCode } from "lucide-react";

export function MenuShare({ slug, origin, name, color }: { slug: string; origin?: string; name?: string; color?: string }) {
  const [qrCode, setQrCode] = useState("");
  const [status, setStatus] = useState("");
  const publicLink = () => new URL(`/cardapio/${slug}`, origin ?? window.location.origin).href;
  function shareWhatsApp() {
    const target = new URL("https://wa.me/");
    target.searchParams.set("text", `${name ? name + " · " : ""}Cardápio digital ${publicLink()}`);
    window.open(target, "_blank", "noopener,noreferrer");
  }
  const [red, green, blue] = (color?.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)?.slice(1) ?? []).map((channel) => parseInt(channel, 16));
  const qrColor = Math.max(red, green, blue) <= 100 ? color : "#17251f";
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
      <button className="button secondary" type="button" onClick={shareWhatsApp}><MessageCircle size={17} aria-hidden /> Enviar pelo WhatsApp</button>
      <button className="button secondary" type="button" aria-expanded={Boolean(qrCode)} onClick={async () => {
        if (qrCode) return setQrCode("");
        try {
          const { toDataURL } = await import("qrcode");
          setQrCode(await toDataURL(publicLink(), { width: 224, color: { dark: qrColor, light: "#ffffff" } }));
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
