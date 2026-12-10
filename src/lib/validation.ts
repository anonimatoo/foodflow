import { selectedOptions, type OptionGroup } from "./product-options";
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

export const restaurantProfile = z.object({
  tradeName: z.string().trim().min(2).max(100),
  legalName: z.string().trim().min(2).max(150),
  slug: z.string().trim().min(3).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  cnpj: z.string().max(20).transform((value) => value.replace(/[.\/\s-]/g, "")).refine(validCnpj),
});

export const registration = credentials.extend(restaurantProfile.shape);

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
  notes: z.string().trim().max(200).optional(),
  options: selectedOptions,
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

const menuSortOrder = z.coerce.number().int().min(0).max(10000);
const optionalUuid = z.union([z.uuid(), z.literal("")]).transform((value) => value || null);
const optionalStock = z.union([z.literal("").transform(() => null), z.string().regex(/^\d{1,6}$/).transform(Number)]);
const optionalPrice = z.union([z.literal("").transform(() => null), productInput.shape.price]);
const optionLines = z.string().max(5000).transform((value, ctx) => {
  const groups = new Map<string, OptionGroup>();
  for (const line of value.split(/\r?\n/).filter((row) => row.trim())) {
    const parts = line.split("|").map((part) => part.trim());
    const [type, name, label, price] = parts;
    const surchargeCents = priceInCents(price ?? "");
    const group = groups.get(name);
    const kind = type === "escolha" ? "choice" : "addon";
    if (parts.length !== 4 || !["escolha", "adicional"].includes(type) || !name || name.length > 50 ||
      !label || label.length > 65 || !Number.isSafeInteger(surchargeCents) || surchargeCents < 0 ||
      (group && (group.kind !== kind || group.choices.some((item) => item.label === label) || group.choices.length >= 12)) ||
      (!group && groups.size >= 8)) {
      ctx.addIssue({ code: "custom", message: "Opções do produto inválidas." });
      return z.NEVER;
    }
    const option = { label, surchargeCents };
    if (group) group.choices.push(option);
    else groups.set(name, { kind, name, choices: [option] });
  }
  return [...groups.values()];
});
const comboLines = z.string().max(1000).transform((value) =>
  value.split(/\r?\n/).map((row) => row.trim()).filter(Boolean),
).pipe(z.array(z.string().min(2).max(100)).max(15));
const optionalIso = z.union([z.literal("").transform(() => null), z.iso.datetime({ offset: true }).transform((value) => new Date(value))]);

export const categoryInput = z.object({ name: z.string().trim().min(2).max(80), parentId: optionalUuid, sortOrder: menuSortOrder });

export const catalogProductInput = productInput.extend({
  categoryId: optionalUuid.default(null),
  ingredients: z.string().trim().max(500).default(""),
  optionGroups: optionLines.default([]),
  comboItems: comboLines.default([]),
  sortOrder: menuSortOrder.default(0),
  stock: optionalStock.default(null),
  featured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  promotionalPrice: optionalPrice.default(null),
  promoStartsAt: optionalIso.default(null),
  promoEndsAt: optionalIso.default(null),
}).refine(({ price, promotionalPrice, promoStartsAt, promoEndsAt }) =>
  promotionalPrice === null ? !promoStartsAt && !promoEndsAt :
  promotionalPrice < price && promoStartsAt && promoEndsAt && promoStartsAt < promoEndsAt,
);

const hoursTime = z.string().regex(/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/);
const amount = z.string().trim().transform(priceInCents).pipe(z.number().int().nonnegative());
export const serviceInput = z.object({
  opening: z.union([z.literal(""), hoursTime]),
  closing: z.union([z.literal(""), hoursTime]),
  days: z.array(z.coerce.number().int().min(0).max(6)).max(7),
  preparationMinutes: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(1).max(720)]),
  deliveryFee: z.union([z.literal("").transform(() => null), amount]),
  minimum: amount,
}).refine(({ days, opening, closing }) => days.length ? Boolean(opening && closing && opening !== closing && new Set(days).size === days.length) : !opening && !closing);

export const checkoutGuest = z.object({
  customerName: z.string().trim().min(2).max(120),
  email: z.string().trim().toLowerCase().email().max(254),
  phone: z.string().max(24).transform((value) => value.replace(/[+()\s-]/g, "")).pipe(z.string().regex(/^[0-9]{10,13}$/)),
  modality: z.enum(["pickup", "delivery"]),
  address: z.string().trim().max(250),
  terms: z.literal("on"),
  whatsappReminder: z.literal("on").optional(),
}).refine((value) => value.modality === "pickup" || value.address.length >= 12);
