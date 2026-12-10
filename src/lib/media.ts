import { createHash, randomUUID } from "node:crypto";
import { and, desc, eq, inArray, or, sql } from "drizzle-orm";
import { imageSize } from "image-size";
import { z } from "zod";
import { deleteNeonObject, neonObjectUrl, neonStorageConfig, uploadNeonObject } from "./neon-storage";
import { db, workerContext } from "./db";
import { menuAssets, orderItems, products, tenantSettings } from "./schema";

const maxBytes = 768 * 1024;
const maxPixels = 12_000_000;

function mediaEnvironment() {
  const bindings = workerContext()?.env as Record<string, unknown> | undefined;
  const env = { ...process.env };
  for (const key of ["MEDIA_PROVIDER", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET",
    "FOODFLOW_ENVIRONMENT", "NEON_STORAGE_ENDPOINT", "NEON_STORAGE_BUCKET", "NEON_STORAGE_ACCESS_KEY_ID",
    "NEON_STORAGE_SECRET_ACCESS_KEY", "NEON_HOMOLOGATION_BRANCH_ID"]) {
    if (typeof bindings?.[key] === "string") env[key] = bindings[key];
  }
  return env;
}

export function mediaConfig(env = mediaEnvironment()) {
  return env.MEDIA_PROVIDER === "neon" ? neonStorageConfig(env) : cloudinaryConfig(env);
}

export function mediaAvailability(env = mediaEnvironment()) {
  if (mediaConfig(env)) return { available: true as const };
  return { available: false as const, detail: env.MEDIA_PROVIDER === "neon"
    ? "O armazenamento Neon não está disponível nesta implantação. A galeria existente continua acessível."
    : "O recurso de envio Cloudinary não está disponível nesta implantação. A galeria existente continua acessível." };
}

function cloudinaryConfig(env = mediaEnvironment()) {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
  if (!CLOUDINARY_CLOUD_NAME || !/^[a-z0-9-]{1,80}$/.test(CLOUDINARY_CLOUD_NAME) || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) return;
  return { cloud: CLOUDINARY_CLOUD_NAME, key: CLOUDINARY_API_KEY, secret: CLOUDINARY_API_SECRET };
}

export async function validateMenuPhoto(file: File) {
  const mime = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;
  if (!file.size || file.size > maxBytes || !(file.type in mime)) return false;
  try {
    const info = imageSize(new Uint8Array(await file.arrayBuffer()));
    return info.type === mime[file.type as keyof typeof mime] && info.width > 0 && info.height > 0 &&
      info.width * info.height <= maxPixels && info.width <= 6000 && info.height <= 6000;
  } catch { return false; }
}

async function cloudinaryRequest(config: NonNullable<ReturnType<typeof cloudinaryConfig>>, command: "upload" | "destroy",
  fields: Record<string, string>, file?: File) {
  const params = { ...fields, timestamp: String(Math.floor(Date.now() / 1000)) };
  const data = new FormData();
  const signed = Object.entries(params).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([key, value]) => `${key}=${value}`).join("&");
  for (const [key, value] of Object.entries(params)) data.set(key, value);
  data.set("signature", createHash("sha256").update(signed + config.secret).digest("hex"));
  data.set("api_key", config.key);
  if (file) data.set("file", file, "foodflow-image");
  const response = await fetch(`https://api.cloudinary.com/v1_1/${config.cloud}/image/${command}`, {
    body: data, method: "POST", signal: AbortSignal.timeout(15000), redirect: "error",
  });
  if (!response.ok) throw new Error("Falha no serviço de imagens.");
  return response.json() as Promise<unknown>;
}

export async function listMenuAssets(tenantId: string) {
  return db().select().from(menuAssets).where(eq(menuAssets.tenantId, tenantId)).orderBy(desc(menuAssets.createdAt)).limit(40);
}

type MediaTransaction = Parameters<Parameters<ReturnType<typeof db>["transaction"]>[0]>[0];

export async function withMediaLock<T>(tenantId: string, action: (tx: MediaTransaction) => Promise<T>) {
  return db().transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${"media:" + tenantId}, 0))`);
    return action(tx);
  });
}

export async function orderedPhotoUrls(tx: MediaTransaction, tenantId: string, ids: string[]) {
  if (!ids.length) return [];
  const assets = await tx.select({ id: menuAssets.id, url: menuAssets.url }).from(menuAssets)
    .where(and(eq(menuAssets.tenantId, tenantId), inArray(menuAssets.id, ids)));
  const byId = new Map(assets.map(({ id, url }) => [id, url]));
  if (ids.some((id) => !byId.has(id))) return;
  return ids.map((id) => byId.get(id)!);
}

export async function uploadMenuAsset(tenantId: string, file: File) {
  const env = mediaEnvironment();
  if (!mediaConfig(env) || !await validateMenuPhoto(file)) return false;
  return withMediaLock(tenantId, async (tx) => {
    const assets = await tx.select({ id: menuAssets.id }).from(menuAssets).where(eq(menuAssets.tenantId, tenantId)).limit(40);
    if (assets.length >= 40) return false;
    const id = randomUUID();
    const publicId = `foodflow/${tenantId}/${id}`;
    if (env.MEDIA_PROVIDER === "neon") {
      const storage = neonStorageConfig(env);
      if (!storage) return false;
      const extension = file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1];
      const object = `${publicId}.${extension}`;
      const url = await uploadNeonObject(storage, object, file);
      try {
        await tx.insert(menuAssets).values({ id, tenantId, publicId: `neon:${object}`, url, thumbnailUrl: url });
      } catch {
        await deleteNeonObject(storage, object).catch(() => {});
        throw new Error("Falha ao registrar a imagem Neon.");
      }
      return { id, url, createdAt: new Date() };
    }
    const config = cloudinaryConfig(env);
    if (!config) return false;
    const value = await cloudinaryRequest(config, "upload", {
      public_id: publicId, overwrite: "false", format: "webp", transformation: "c_limit,w_1600,h_1600,q_auto:good",
    }, file);
    let url: string;
    try {
      const info = z.object({ public_id: z.literal(publicId), format: z.literal("webp"), version: z.number().int().positive() }).parse(value);
      const origin = `https://res.cloudinary.com/${config.cloud}/image/upload`;
      url = `${origin}/v${info.version}/${publicId}.webp`;
      await tx.insert(menuAssets).values({
        id, tenantId, publicId, url,
        thumbnailUrl: `${origin}/c_fill,w_320,h_180,q_auto/v${info.version}/${publicId}.webp`,
      });
    } catch {
      await cloudinaryRequest(config, "destroy", { public_id: publicId, invalidate: "true" }).catch(() => {});
      throw new Error("Falha ao registrar a imagem.");
    }
    return { id, url, createdAt: new Date() };
  });
}

export async function deleteMenuAsset(tenantId: string, id: string) {
  return withMediaLock(tenantId, async (tx) => {
    const [asset] = await tx.select().from(menuAssets).where(and(eq(menuAssets.id, id), eq(menuAssets.tenantId, tenantId)));
    if (!asset) return false;
    const urls = [asset.url, asset.thumbnailUrl];
    const product = await tx.select({ id: products.id }).from(products).where(and(eq(products.tenantId, tenantId),
      or(...urls.map((url) => eq(products.imageUrl, url)), sql`${products.photoUrls} ? ${asset.url}`))).limit(1);
    const brand = await tx.select({ id: tenantSettings.tenantId }).from(tenantSettings).where(and(eq(tenantSettings.tenantId, tenantId),
      or(...urls.flatMap((url) => [eq(tenantSettings.logoUrl, url), eq(tenantSettings.bannerUrl, url)])))).limit(1);
    const pastItem = await tx.select({ id: orderItems.id }).from(orderItems).where(and(eq(orderItems.tenantId, tenantId),
      or(...urls.map((url) => eq(orderItems.imageUrl, url))))).limit(1);
    if (product.length || brand.length || pastItem.length) return false;
    if (asset.publicId.startsWith("neon:")) {
      const storage = neonStorageConfig(mediaEnvironment());
      const object = asset.publicId.slice(5);
      if (!storage || !object.startsWith(`foodflow/${tenantId}/`) || neonObjectUrl(storage, object) !== asset.url ||
          !await deleteNeonObject(storage, object)) return false;
    } else {
      const config = cloudinaryConfig();
      if (!config) return false;
      const response = await cloudinaryRequest(config, "destroy", { public_id: asset.publicId, invalidate: "true" });
      if (!z.object({ result: z.enum(["ok", "not found"]) }).safeParse(response).success) return false;
    }
    await tx.delete(menuAssets).where(and(eq(menuAssets.tenantId, tenantId), eq(menuAssets.id, id)));
    return true;
  });
}
