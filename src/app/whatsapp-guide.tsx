"use client";

import { inboundReply } from "@/lib/whatsapp/assistant";
import { useState } from "react";

export function WhatsAppGuide({ slug, name }: { slug: string; name: string }) {
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [reply, setReply] = useState("");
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
    <div className="bot-simulator"><h3>Simulador do atendimento</h3>
      <p>Teste a resposta automática sem enviar uma mensagem pelo WhatsApp.</p>
      <label>Mensagem de teste<input value={prompt} maxLength={260} onChange={(event) => setPrompt(event.target.value)} /></label>
      <button type="button" className="button" disabled={!prompt.trim()} onClick={() =>
        setReply(inboundReply(prompt.trim(), name, new URL(`/cardapio/${slug}`, location.origin).href))}>Simular resposta</button>
      {reply && <p className="bot-reply" role="status">{reply}</p>}
    </div>
    {copied && <p role="status">Saudação copiada.</p>}
    <p>Se o número já usa outra integração, confirme primeiro com o responsável pela conta como a saudação é administrada.</p>
  </section>;
}
