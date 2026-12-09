import { describe, expect, it } from "vitest";
import { priceInCents, validCnpj } from "../src/lib/validation";

describe("CNPJ", () => {
  it("valida dígitos verificadores", () => {
    expect(validCnpj("11222333000181")).toBe(true);
    expect(validCnpj("11222333000180")).toBe(false);
    expect(validCnpj("11111111111111")).toBe(false);
  });
});

describe("centavos", () => {
  it("aceita ponto e vírgula sem arredondamento binário", () => {
    expect(priceInCents("32,90")).toBe(3290);
    expect(priceInCents("1.1")).toBe(110);
    expect(priceInCents("1e2")).toBeNaN();
    expect(priceInCents("1,999")).toBeNaN();
  });
});
