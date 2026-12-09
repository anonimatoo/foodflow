import { expect, it } from "vitest";
import { sandboxCommissionCents } from "../src/lib/mercado-pago/split";

it("aplica comissão somente para vendedor sandbox elegível e arredonda em centavos", () => {
  const sandbox = { MP_ENVIRONMENT: "sandbox", MP_ENABLE_TEST_SPLIT: "true",
    MP_TEST_SPLIT_SELLER_IDS: "42, 89", MP_TEST_COMMISSION_BPS: "250" };
  expect(sandboxCommissionCents("42", 3150, sandbox)).toBe(78);
  expect(sandboxCommissionCents("11", 3150, sandbox)).toBe(0);
  expect(sandboxCommissionCents("42", 3150, { ...sandbox, MP_ENVIRONMENT: "production" })).toBe(0);
  expect(sandboxCommissionCents("42", 3150, { ...sandbox, MP_TEST_COMMISSION_BPS: "10000" })).toBe(0);
});
