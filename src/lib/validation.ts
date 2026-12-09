import { z } from "zod";

export function validCnpj(value: string): boolean {
  if (!/^\d{14}$/.test(value) || /^(\d)\1+$/.test(value)) return false;
  const digits = [...value].map(Number);
  for (const length of [12, 13]) {
    const sum = digits.slice(0, length).reduce((total, digit, index) =>
      total + digit * (((length - index - 1) % 8) + 2), 0);
    const remainder = sum % 11;
    if (digits[length] !== (remainder < 2 ? 0 : 11 - remainder)) return false;
  }
  return true;
}

export const credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(12).max(128),
});

export const registration = credentials.extend({
  tradeName: z.string().trim().min(2).max(100),
  legalName: z.string().trim().min(2).max(150),
  slug: z.string().trim().min(3).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  cnpj: z.string().max(20).transform((value) => value.replace(/[.\/\s-]/g, "")).refine(validCnpj),
});

export function priceInCents(price: string): number {
  if (!/^\d{1,5}([,.]\d{1,2})?$/.test(price)) return NaN;
  const [whole, fraction = ""] = price.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export const productInput = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500),
  price: z.string().trim().transform(priceInCents).pipe(z.number().int().positive()),
  imageUrl: z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(1024)]),
});

export const cartInput = z.array(z.object({
  productId: z.uuid(),
  quantity: z.number().int().min(1).max(20),
})).min(1).max(40).refine(
  (items) => new Set(items.map((item) => item.productId)).size === items.length,
);

const optionalImage = z.union([z.literal(""), z.url({ protocol: /^https$/ }).max(1024)]);
export const brandingInput = z.object({
  logoUrl: optionalImage,
  bannerUrl: optionalImage,
  brandColor: z.string().regex(/^#[0-9a-f]{6}$/i),
  whatsapp: z.string().max(24).transform((value) => value.replace(/[+()\s-]/g, ""))
    .pipe(z.union([z.literal(""), z.string().regex(/^55[1-9]{2}[0-9]{8,9}$/)])),
});
