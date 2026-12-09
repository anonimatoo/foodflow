import { AwsClient } from "aws4fetch";

export function neonStorageConfig(env: Readonly<Record<string, string | undefined>> = process.env) {
  const { MEDIA_PROVIDER, FOODFLOW_ENVIRONMENT, NEON_STORAGE_ENDPOINT, NEON_STORAGE_BUCKET,
    NEON_STORAGE_ACCESS_KEY_ID, NEON_STORAGE_SECRET_ACCESS_KEY, NEON_HOMOLOGATION_BRANCH_ID } = env;
  if (MEDIA_PROVIDER !== "neon" || FOODFLOW_ENVIRONMENT !== "homologacao" ||
      !/^br-[a-z0-9-]+$/.test(NEON_HOMOLOGATION_BRANCH_ID ?? "") || !NEON_STORAGE_ACCESS_KEY_ID || !NEON_STORAGE_SECRET_ACCESS_KEY
      || !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(NEON_STORAGE_BUCKET ?? "")) return;
  try {
    const endpoint = new URL(NEON_STORAGE_ENDPOINT ?? "");
    const region = endpoint.hostname.match(/\.storage\.c-\d+\.([a-z]{2}-[a-z]+-\d+)\.aws\.neon\.tech$/)?.[1];
    if (!region || endpoint.hostname.split(".")[0] !== NEON_HOMOLOGATION_BRANCH_ID || endpoint.protocol !== "https:" ||
        endpoint.username || endpoint.password || endpoint.pathname !== "/" || endpoint.search || endpoint.hash || endpoint.port) return;
    return {
      endpoint: endpoint.origin, bucket: NEON_STORAGE_BUCKET!,
      client: new AwsClient({ service: "s3", region, accessKeyId: NEON_STORAGE_ACCESS_KEY_ID,
        secretAccessKey: NEON_STORAGE_SECRET_ACCESS_KEY, retries: 0 }),
    };
  } catch { return; }
}

export function neonObjectUrl(storage: Pick<NonNullable<ReturnType<typeof neonStorageConfig>>, "endpoint" | "bucket">, object: string) {
  if (!/^foodflow\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(object)) throw new Error("Objeto inválido.");
  return new URL(`/${storage.bucket}/${object}`, storage.endpoint).href;
}

export async function uploadNeonObject(storage: NonNullable<ReturnType<typeof neonStorageConfig>>, object: string, file: File) {
  const url = neonObjectUrl(storage, object);
  const saved = await storage.client.fetch(url, {
    method: "PUT", headers: { "Content-Type": file.type, "Cache-Control": "public, max-age=3600" },
    body: await file.arrayBuffer(), redirect: "error", signal: AbortSignal.timeout(10000),
  });
  await saved.body?.cancel();
  if (!saved.ok) throw new Error("Upload Neon não confirmado.");

  try {
    const check = await fetch(url, { method: "HEAD", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) });
    if (!check.ok) throw new Error("A imagem não está acessível sem credenciais.");
  } catch (error) {
    await deleteNeonObject(storage, object).catch(() => {});
    throw error;
  }
  return url;
}

export async function deleteNeonObject(storage: NonNullable<ReturnType<typeof neonStorageConfig>>, object: string) {
  const response = await storage.client.fetch(neonObjectUrl(storage, object), {
    method: "DELETE", redirect: "error", signal: AbortSignal.timeout(10000),
  });
  await response.body?.cancel();
  return response.ok || response.status === 404;
}
