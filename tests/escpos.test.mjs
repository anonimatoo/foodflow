import { expect, it } from "vitest";
import { escposTicket } from "../agents/escpos.mjs";

it("produz comandos ESC/POS e limita as linhas à largura do papel", () => {
  const job = { width: 58, sector: "Cozinha", ticket: { number: 42, items: [
    { quantity: 2, name: "Hambúrguer artesanal com queijo da casa", options: [], combo: [], notes: "\x1b@Sem molho" },
  ] } };
  const output = escposTicket(job, true);
  expect([...output.subarray(0, 2)]).toEqual([27, 64]);
  expect([...output.subarray(-3)]).toEqual([29, 86, 0]);
  const text = output.subarray(2, -3).toString("ascii");
  expect(text).toContain("Hamburguer artesanal");
  expect(text).not.toContain("\x1b");
  expect(text.split("\n").every((line) => line.length <= 32)).toBe(true);
  expect(escposTicket({ ...job, width: 80 }).toString("ascii")).toContain("-".repeat(48));
});
