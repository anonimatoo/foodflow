"use client";

import { useEffect, useState } from "react";

export function PixDetails({ code, expiresAt }: { code: string; expiresAt: string }) {
  const [src, setSrc] = useState("");
  const [remaining, setRemaining] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    let active = true;
    import("qrcode").then(({ toDataURL }) => toDataURL(code, { width: 224 })).then((url) => {
      if (active) setSrc(url);
    }).catch(() => {});
    return () => { active = false; };
  }, [code]);
  useEffect(() => {
    const expires = new Date(expiresAt).getTime();
    const tick = () => setRemaining(Math.max(0, Math.ceil((expires - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);
  if (remaining === 0) return <p>O prazo para usar este Pix terminou.</p>;
  return <div className="form">
    {src && (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} width={224} height={224} alt="QR Code do Pix de teste" />
    )}
    {remaining !== null && <p>Expira em {Math.floor(remaining / 60)} min {remaining % 60} s.</p>}
    <label>Pix copia e cola<textarea value={code} readOnly /></label>
    <button className="button secondary" type="button" onClick={async () => {
      try { await navigator.clipboard.writeText(code); setCopied(true); } catch { setCopied(false); }
    }}>{copied ? "Código copiado" : "Copiar código Pix"}</button>
  </div>;
}
