"use client";

import { inboundReply } from "@/lib/whatsapp/assistant";
import { useState } from "react";
import { MessageCircle, Smartphone } from "lucide-react";

export function WhatsAppGuide({ slug, name, contact }: { slug: string; name: string; contact?: string | null }) {
  const [message, setMessage] = useState("");
  const [copied, setCopied] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [conversation, setConversation] = useState<{ sent: string; received: string } | null>(null);
  function simulate(text: string) {
    const sent = text.trim();
    if (sent) setConversation({ sent, received: inboundReply(sent, name, new URL(`/cardapio/${slug}`, location.origin).href) });
  }
  return <section className="panel branding-panel ultimate-whatsapp">
    <div className="whatsapp-controls"><MessageCircle aria-hidden /><h2>WhatsApp Business · Modo Zero</h2>
    <p>{contact ? "Número comercial cadastrado · +" + contact : "Número comercial ainda não informado."}</p>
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
    <p>O Modo Zero usa atendimento manual no WhatsApp Business.</p></div>
    <div className="bot-simulator"><div className="chat-heading"><Smartphone size={18} aria-hidden /><h3>Simulador do atendimento</h3></div>
      <p>Teste a resposta automática sem enviar uma mensagem pelo WhatsApp.</p>
      <label>Mensagem de teste<input value={prompt} maxLength={260} onChange={(event) => setPrompt(event.target.value)} /></label>
      <button type="button" className="button" disabled={!prompt.trim()} onClick={() => simulate(prompt)}>Simular resposta</button>
      <div className="actions">{["Ver cardápio", "Consultar pedido", "Falar com atendente"].map((text) =>
        <button key={text} type="button" className="button secondary" onClick={() => simulate(text)}>{text}</button>)}</div>
      {conversation && <><p className="bot-sent">{conversation.sent}</p><p className="bot-reply" role="status">{conversation.received}</p></>}
    </div>
  </section>;
}
