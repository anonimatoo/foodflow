import { z } from "zod";

const field = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max);
export const consumerPassword = z.string().min(12).max(128);
export const consumerEmail = z.string().trim().toLowerCase().email().max(254);
export const consumerProfile = z.object({
  name: field(100),
  phone: z.string().max(24).transform((value) => value.replace(/[^0-9]/g, ""))
    .refine((value) => !value || /^[1-9][0-9]{9,13}$/.test(value)),
});
export const consumerAddress = z.object({
  label: field(30),
  cep: z.string().trim().regex(/^\d{5}-?\d{3}$/).transform((value) => value.replace("-", "")),
  street: field(60), number: field(12), complement: optional(30), neighborhood: field(35),
  city: field(35), state: z.enum(["AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB",
    "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO"]),
  reference: optional(35),
});
export function shortAddress(address: Omit<z.output<typeof consumerAddress>, "label" | "state"> & { state: string }) {
  return [
    `${address.street}, ${address.number}`, address.complement, address.neighborhood,
    `${address.city}/${address.state}`, address.cep, address.reference,
  ].filter(Boolean).join(" · ");
}
