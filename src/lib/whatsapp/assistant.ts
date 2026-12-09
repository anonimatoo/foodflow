export function inboundReply(text: string, shopName: string, menuUrl: string) {
  const intent = text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (/\b(atendente|humano|suporte|ajuda|reclamacao)\b/.test(intent)) {
    return `Você está falando com ${shopName}. Um atendente poderá responder por aqui. Informe sua dúvida, sem enviar dados de cartão ou senhas.`;
  }
  if (/\b(pix|paguei|pagamento|acompanhar|status|entrega)\b/.test(intent)) {
    return `Para consultar pagamento ou entrega, abra o link de acompanhamento recebido ao concluir o pedido. Para fazer outro pedido, acesse ${menuUrl}.`;
  }
  return `Olá! Confira horários, produtos e preços de ${shopName} em ${menuUrl}. Você pode montar o carrinho pelo site.`;
}

export function classifyMetaOutbound(kind: "inbound_reply" | "template" | "proactive", inboundAt: number, now = Date.now()) {
  const age = now - inboundAt;
  return kind === "inbound_reply" && Number.isFinite(age) && age >= 0 && age < 23 * 60 * 60 * 1000
    ? "service_window" : "potentially_paid";
}

export function reminderEligible(input: { createdAt: Date; expiresAt: Date; lastInboundAt: Date; consent: boolean; optedOut: boolean }, now = Date.now()) {
  return input.consent && !input.optedOut && input.createdAt.getTime() <= now - 8 * 60_000 &&
    input.expiresAt.getTime() > now + 2 * 60_000 &&
    classifyMetaOutbound("inbound_reply", input.lastInboundAt.getTime(), now) === "service_window";
}
