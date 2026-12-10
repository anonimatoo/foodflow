"use server";

import { promotionPickerIso } from "@/lib/store-hours";
import { auditMutation } from "@/lib/operation-audit";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { authenticate, createRestaurant, createRestaurantUnit, createTeamAccount } from "@/lib/accounts";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { moveCatalogEntry, createCategory, duplicateProduct, quickProduct, saveProduct } from "@/lib/catalog";
import { z } from "zod";
import { db } from "@/lib/db";
import { menuThemeInput } from "@/lib/menu-theme";
import { tenantSettings } from "@/lib/schema";
import { endSession, requireUser, startSession } from "@/lib/session";
import { brandingInput, catalogProductInput, categoryInput, credentials, productInput, registration, restaurantProfile, serviceInput } from "@/lib/validation";

export type FormState = { error?: string; message?: string };

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const data = registration.safeParse(Object.fromEntries(form));
  if (!data.success) return { error: "Revise os campos, incluindo o CNPJ e o endereço do cardápio." };
  let userId: string;
  try {
    userId = await createRestaurant(data.data);
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error;
    if (cause && typeof cause === "object" && "code" in cause && cause.code === "23505") {
      return { error: "O e-mail ou o endereço do cardápio já está em uso." };
    }
    throw error;
  }
  await startSession(userId);
  redirect(`/painel/${data.data.slug}`);
}

export async function registerUnit(_: FormState, form: FormData): Promise<FormState> {
  const userId = await requireUser();
  const data = restaurantProfile.safeParse(Object.fromEntries(form));
  if (!data.success) return { error: "Revise os dados, incluindo o CNPJ e o endereço do cardápio." };
  try {
    await createRestaurantUnit(userId, data.data);
  } catch (error) {
    const cause = error instanceof Error ? (error.cause ?? error) : error;
    if (cause && typeof cause === "object" && "code" in cause && cause.code === "23505") {
      return { error: "O endereço do cardápio já está em uso." };
    }
    throw error;
  }
  revalidatePath("/painel");
  redirect(`/painel/${data.data.slug}`);
}

export async function registerTeamAccount(_: FormState, form: FormData): Promise<FormState> {
  const data = credentials.safeParse(Object.fromEntries(form));
  if (!data.success) return { error: "Informe um e-mail e uma senha válida." };
  const userId = await createTeamAccount(data.data.email, data.data.password);
  if (!userId) return { error: "Não foi possível criar a conta. Se já tem cadastro, entre com seu e-mail." };
  await startSession(userId);
  redirect("/painel");
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const data = credentials.safeParse(Object.fromEntries(form));
  const userId = data.success && await authenticate(data.data.email, data.data.password);
  if (!userId) return { error: "E-mail ou senha inválidos. Se fez várias tentativas, aguarde 15 minutos." };
  await startSession(userId);
  redirect("/painel");
}

export async function logout() {
  await endSession();
  redirect("/entrar");
}

async function editableTenant(slug: string) {
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  return access.tenant.id;
}

function refreshMenu(slug: string) {
  revalidatePath(`/painel/${slug}`);
  revalidatePath(`/painel/${slug}/catalogo`, "layout");
  revalidatePath(`/cardapio/${slug}`);
  revalidatePath(`/checkout/${slug}`);
}

export async function updateCatalogProduct(slug: string, productId: string | null, _: FormState, form: FormData): Promise<FormState> {
  return auditMutation("catalog.product", async (advance) => {
    const tenantId = await editableTenant(slug);
    if (productId && !z.uuid().safeParse(productId).success) notFound();
    const fields = Object.fromEntries(form);
    const openPreview = form.get("preview") === "draft";
    const input = catalogProductInput.safeParse({
      ...fields, isActive: !openPreview && form.has("isActive"), featured: form.has("featured"),
      promoStartsAt: promotionPickerIso(fields.promoStartsAt), promoEndsAt: promotionPickerIso(fields.promoEndsAt),
    });
    const photoIds = z.array(z.uuid()).max(6).refine((ids) => new Set(ids).size === ids.length).safeParse(form.getAll("photoId"));
    if (!input.success || !photoIds.success) return { error: "Revise os dados, as fotos, o valor e o período da promoção." };
    advance("persistência");
    const { price, promotionalPrice, imageUrl, ...details } = input.data;
    const saved = await saveProduct(tenantId, {
      ...details, priceCents: price, promotionalPriceCents: promotionalPrice, imageUrl: imageUrl || null,
    }, productId ?? undefined, form.has("photoOrder") ? photoIds.data : undefined);
    if (!saved) return { error: "Produto ou categoria indisponível neste restaurante." };
    advance("revalidação");
    refreshMenu(slug);
    if (openPreview) redirect(`/painel/${slug}/previa`);
    return { message: productId ? "Produto atualizado." : "Produto cadastrado." };
  });
}

export async function addCategory(slug: string, _: FormState, form: FormData): Promise<FormState> {
  return auditMutation("catalog.category", async (advance) => {
    const tenantId = await editableTenant(slug);
    const input = categoryInput.safeParse(Object.fromEntries(form));
    if (!input.success) return { error: "Revise o nome e a posição da categoria." };
    advance("persistência");
    const { name, parentId, sortOrder } = input.data;
    if (!await createCategory(tenantId, name, parentId, sortOrder)) {
      return { error: "A categoria já existe ou a categoria principal é inválida." };
    }
    advance("revalidação");
    refreshMenu(slug);
    return { message: "Categoria criada." };
  });
}

export async function copyCatalogProduct(slug: string, productId: string) {
  const tenantId = await editableTenant(slug);
  if (!z.uuid().safeParse(productId).success || !await duplicateProduct(tenantId, productId)) notFound();
  refreshMenu(slug);
}

export async function saveQuickProduct(slug: string, productId: string, _: FormState, form: FormData): Promise<FormState> {
  const tenantId = await editableTenant(slug);
  if (!z.uuid().safeParse(productId).success) notFound();
  const price = productInput.shape.price.safeParse(form.get("price"));
  if (!price.success) return { error: "Informe um preço válido." };
  if (!await quickProduct(tenantId, productId, price.data, form.has("isActive"))) notFound();
  refreshMenu(slug);
  return { message: "Produto atualizado." };
}

export async function saveBranding(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();
  const input = brandingInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Revise as URLs HTTPS e informe o WhatsApp com código do país e DDD." };
  const settings = {
    logoUrl: input.data.logoUrl || null,
    bannerUrl: input.data.bannerUrl || null,
    brandColor: input.data.brandColor,
    whatsapp: input.data.whatsapp || null,
  };
  await db().insert(tenantSettings).values({ tenantId: access.tenant.id, ...settings })
    .onConflictDoUpdate({ target: tenantSettings.tenantId, set: settings });
  revalidatePath(`/painel/${slug}`);
  revalidatePath(`/cardapio/${slug}`);
  revalidatePath(`/checkout/${slug}`);
  return { message: "Identidade visual salva." };
}

export async function saveService(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const tenantId = await editableTenant(slug);
  const parsed = serviceInput.safeParse({ ...Object.fromEntries(form), days: form.getAll("day") });
  if (!parsed.success) return { error: "Revise os dias, horários, tempo de preparo e valores." };
  const { days, opening, closing, preparationMinutes, deliveryFee, minimum } = parsed.data;
  const details = {
    preparationMinutes, deliveryFeeCents: deliveryFee, minimumCents: minimum,
    serviceHours: days.length ? { days, opening, closing } : null,
  };
  await db().insert(tenantSettings).values({ tenantId, ...details })
    .onConflictDoUpdate({ target: tenantSettings.tenantId, set: details });
  refreshMenu(slug);
  return { message: "Atendimento atualizado." };
}


export async function reorderCatalog(slug: string, kind: "produto" | "categoria", id: string, form: FormData) {
  const tenantId = await editableTenant(slug);
  const direction = form.get("direction");
  if (!z.uuid().safeParse(id).success || (direction !== "up" && direction !== "down") ||
      (kind !== "produto" && kind !== "categoria")) notFound();
  if (await moveCatalogEntry(tenantId, kind, id, direction === "up" ? -1 : 1)) refreshMenu(slug);
}


export async function saveMenuTheme(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const tenantId = await editableTenant(slug);
  const parsed = menuThemeInput.safeParse({ ...Object.fromEntries(form), highlights: form.has("highlights") });
  if (!parsed.success) return { error: "Revise as cores e as opções do tema." };
  await db().insert(tenantSettings).values({ tenantId, menuTheme: parsed.data })
    .onConflictDoUpdate({ target: tenantSettings.tenantId, set: { menuTheme: parsed.data } });
  refreshMenu(slug);
  return { message: "Tema salvo e aplicado ao cardápio." };
}
