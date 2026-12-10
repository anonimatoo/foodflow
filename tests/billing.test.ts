import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { brazilMonthPeriod, cheapestPlan, estimatePlan } from "../src/lib/billing";
import { decryptSellerTokenRing, encryptSellerTokens } from "../src/lib/mercado-pago/encryption";
import { validatedAgreement } from "../src/lib/mercado-pago/subscriptions";

describe("FoodFlow Smart Pricing", () => {
  const plans = [{ key: "start", monthlyCents: 1990, orderFeeCents: 200 },
    { key: "growth", monthlyCents: 5990, orderFeeCents: 50 }, { key: "pro", monthlyCents: 14990, orderFeeCents: 15 },
    { key: "unlimited", monthlyCents: 24990, orderFeeCents: 0 }];

  it("recomenda por custo projetado sem alterar o plano", () => {
    expect(cheapestPlan(plans, 0)?.key).toBe("start");
    expect(cheapestPlan(plans, 100)?.key).toBe("growth");
    expect(cheapestPlan(plans, 350)?.key).toBe("pro");
    expect(cheapestPlan(plans, 1000)?.key).toBe("unlimited");
    expect(estimatePlan(5990, 50, 100)).toBe(10990);
    expect(brazilMonthPeriod(new Date("2026-12-01T01:59:00Z")).start.toISOString()).toBe("2026-11-01T03:00:00.000Z");
  });
});

it("confere conta recebedora, aplicação, valor, moeda e referência da assinatura", () => {
  const reference = randomUUID();
  const valid = { id: "agreement-fixture", collector_id: 47, application_id: 55, external_reference: reference,
    status: "authorized", last_modified: "2026-12-10T10:00:00Z",
    auto_recurring: { currency_id: "BRL", frequency: 1, frequency_type: "months", transaction_amount: 19.9 },
    summarized: { charged_amount: 19.9, charged_quantity: 1 } };
  expect(validatedAgreement(valid, reference, 1990, "47", "55")).toMatchObject({ status: "authorized" });
  expect(validatedAgreement(valid, reference, 5990, "47", "55")).toBeUndefined();
  expect(validatedAgreement(valid, reference, 1990, "97", "55")).toBeUndefined();
  expect(validatedAgreement(valid, reference, 1990, "47", "45")).toBeUndefined();
  expect(validatedAgreement(valid, randomUUID(), 1990, "47", "55")).toBeUndefined();
  expect(validatedAgreement({ ...valid, auto_recurring: { ...valid.auto_recurring, currency_id: "USD" } }, reference, 1990, "47", "55")).toBeUndefined();
});

it("lê o envelope pela chave anterior apenas para o mesmo tenant", () => {
  const tenant = randomUUID();
  const current = randomBytes(32);
  const previous = randomBytes(32);
  const data = { accessToken: "TEST-fixture", refreshToken: "fixture" };
  const ciphertext = encryptSellerTokens(previous, tenant, data);
  expect(decryptSellerTokenRing(current, previous, tenant, ciphertext)).toEqual({ data, previous: true });
  expect(() => decryptSellerTokenRing(current, previous, randomUUID(), ciphertext)).toThrow();
  expect(decryptSellerTokenRing(current, previous, tenant, encryptSellerTokens(current, tenant, data))).toEqual({ data, previous: false });
});

it("confere periodicidade anual antes de aceitar evidência do PreApproval", () => {
  const reference = randomUUID();
  const valid = { id: "agreement-fixture", collector_id: 47, application_id: 55, external_reference: reference,
    status: "authorized", last_modified: "2026-12-10T10:00:00Z",
    auto_recurring: { currency_id: "BRL", frequency: 12, frequency_type: "months", transaction_amount: 119.9 } };
  expect(validatedAgreement(valid, reference, 11990, "47", "55", 12)).toBeDefined();
  expect(validatedAgreement(valid, reference, 11990, "47", "55")).toBeUndefined();
});
