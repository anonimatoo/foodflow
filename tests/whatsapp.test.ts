import { createHmac } from "node:crypto";
import { expect, it } from "vitest";
import { classifyMetaOutbound, inboundReply, reminderEligible } from "../src/lib/whatsapp/assistant";
import { parseMetaRequest, verifyMetaSignature } from "../src/lib/whatsapp/meta";

it("recusa assinatura adulterada e limita o corpo do webhook", async () => {
  const body = Buffer.from('{"object":"whatsapp_business_account"}');
  const signature = "sha256=" + createHmac("sha256", "fixture").update(body).digest("hex");
  expect(verifyMetaSignature(body, signature, "fixture")).toBe(true);
  expect(verifyMetaSignature(Buffer.from("adulterado"), signature, "fixture")).toBe(false);
  expect(await parseMetaRequest(new Request("https://example.test", { method: "POST", body }), 8)).toBeUndefined();
});

it("responde sem encaminhar dados de pagamento e bloqueia categorias potencialmente pagas", () => {
  expect(inboundReply("Quero o cardápio", "Bistrô", "https://example.test/menu")).toContain("https://example.test/menu");
  expect(inboundReply("quero falar com um atendente", "Bistrô", "https://example.test/menu")).toContain("atendente");
  expect(classifyMetaOutbound("template", 0, 1000)).toBe("potentially_paid");
  expect(classifyMetaOutbound("proactive", 0, 1000)).toBe("potentially_paid");
  expect(classifyMetaOutbound("inbound_reply", 0, 1000)).toBe("service_window");
  expect(classifyMetaOutbound("inbound_reply", 0, 24 * 3600 * 1000)).toBe("potentially_paid");
});

it("só admite lembrete consentido antes da expiração e na janela de atendimento", () => {
  const now = Date.parse("2026-12-10T14:00:00Z");
  const input = { createdAt: new Date(now - 9 * 60_000), expiresAt: new Date(now + 10 * 60000),
    lastInboundAt: new Date(now - 3600000), consent: true, optedOut: false };
  expect(reminderEligible(input, now)).toBe(true);
  expect(reminderEligible({ ...input, consent: false }, now)).toBe(false);
  expect(reminderEligible({ ...input, optedOut: true }, now)).toBe(false);
  expect(reminderEligible({ ...input, lastInboundAt: new Date(now - 86400000) }, now)).toBe(false);
  expect(reminderEligible({ ...input, expiresAt: new Date(now + 10_000) }, now)).toBe(false);
});
