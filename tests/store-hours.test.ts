import { expect, it } from "vitest";
import { promotionPickerIso, promotionPickerValue, storeOpen } from "../src/lib/store-hours";

it("usa Brasília e mantém o horário de sexta depois da meia-noite", () => {
  const hours = { days: [5], opening: "20:00", closing: "02:00" };
  expect(storeOpen(hours, new Date("2026-12-12T04:00:00Z"))).toBe(true);
  expect(storeOpen(hours, new Date("2026-12-12T05:00:00Z"))).toBe(false);
  expect(storeOpen(hours, new Date("2026-12-13T04:00:00Z"))).toBe(false);
});

it("converte a seleção local de São Paulo e mantém entradas ISO já aceitas", () => {
  expect(promotionPickerIso("2026-12-20T23:55")).toBe("2026-12-20T23:55:00-03:00");
  expect(promotionPickerValue(new Date("2026-12-21T02:55:00Z"))).toBe("2026-12-20T23:55:00");
  expect(promotionPickerIso("2026-12-21T02:55:00Z")).toBe("2026-12-21T02:55:00Z");
  expect(promotionPickerIso("2026-02-30T15:00")).toBe("2026-02-30T15:00");
});
