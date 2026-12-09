"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { authenticate, createRestaurant } from "@/lib/accounts";
import { mayEditMenu, restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { products, tenantSettings } from "@/lib/schema";
import { endSession, requireUser, startSession } from "@/lib/session";
import { brandingInput, credentials, productInput, registration } from "@/lib/validation";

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

export async function addProduct(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayEditMenu(access.role)) notFound();

  const data = productInput.safeParse(Object.fromEntries(form));
  if (!data.success) return { error: "Revise o nome, o preço e o endereço HTTPS da imagem." };
  await db().insert(products).values({
    tenantId: access.tenant.id,
    name: data.data.name,
    description: data.data.description,
    priceCents: data.data.price,
    imageUrl: data.data.imageUrl || null,
  });
  revalidatePath(`/painel/${slug}`);
  revalidatePath(`/cardapio/${slug}`);
  return { message: "Produto cadastrado." };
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
