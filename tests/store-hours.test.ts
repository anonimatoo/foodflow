import { expect, it } from "vitest";
import { storeOpen } from "../src/lib/store-hours";

it("usa Brasília e mantém o horário de sexta depois da meia-noite", () => {
  const hours = { days: [5], opening: "20:00", closing: "02:00" };
  expect(storeOpen(hours, new Date("2026-12-12T04:00:00Z"))).toBe(true);
  expect(storeOpen(hours, new Date("2026-12-12T05:00:00Z"))).toBe(false);
  expect(storeOpen(hours, new Date("2026-12-13T04:00:00Z"))).toBe(false);
});
