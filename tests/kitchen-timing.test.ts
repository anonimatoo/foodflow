import { expect, it } from "vitest";
import { kitchenTiming } from "../src/lib/kitchen-timing";

it("mede atraso pela meta registrada e mantém pedidos sem meta fora do alerta", () => {
  const arrival = "2026-12-09T09:00:00-03:00";
  const now = Date.parse("2026-12-09T12:29:00Z");
  expect(kitchenTiming(arrival, 20, now)).toEqual({ elapsedMinutes: 29, overdueMinutes: 9 });
  expect(kitchenTiming(arrival, 29, now).overdueMinutes).toBe(0);
  expect(kitchenTiming(arrival, undefined, now).overdueMinutes).toBe(0);
  expect(kitchenTiming(arrival, 20, 0).elapsedMinutes).toBe(0);
});
