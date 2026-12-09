"use client";

import { useState } from "react";

export function WhatsAppGuide({ slug }: { slug: string }) {
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  return <section className="panel branding-panel">
    <h2>WhatsApp Business · Modo Zero</h2>
    <p>Confira o link com um celular antes de usar. No WhatsApp Business, abra as ferramentas comerciais, edite a mensagem de saudação e cole o texto com o endereço do cardápio.</p>
    <div className="actions">
      <button type="button" className="button secondary" onClick={async () => {
        const text = `Olá! Veja nosso cardápio e acompanhe o seu pedido pelo FoodFlow: ${new URL(`/cardapio/${slug}`, location.origin).href}`;
        setMessage(text);
        try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); }
      }}>Copiar sugestão de saudação</button>
    </div>
    {message && <label>Mensagem sugerida<textarea readOnly value={message} rows={3} /></label>}
    {copied && <p role="status">Saudação copiada.</p>}
    <p>Se o número já usa outra integração, confirme primeiro com o responsável pela conta como a saudação é administrada.</p>
  </section>;
}
