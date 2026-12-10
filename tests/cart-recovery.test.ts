import { randomBytes, randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { createCartRecovery, restoreCartRecovery } from "../src/lib/cart-recovery";

it("recupera somente o carrinho do restaurante dentro da janela e sem observações pessoais", () => {
  const key = randomBytes(32);
  const item = { productId: randomUUID(), quantity: 2 };
  const token = createCartRecovery("bistro", [{ ...item, notes: "campo livre omitido" }], key, 1000)!;
  expect(restoreCartRecovery("bistro", token, key, 2000)).toEqual([item]);
  expect(restoreCartRecovery("outro", token, key, 2000)).toBeUndefined();
  expect(restoreCartRecovery("bistro", token.replace(/^./, token.startsWith("z") ? "a" : "z"), key, 2000)).toBeUndefined();
  expect(restoreCartRecovery("bistro", token, key, 1000 + 86400000)).toBeUndefined();
});
