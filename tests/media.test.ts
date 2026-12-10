import { expect, it } from "vitest";
import { validateMenuPhoto } from "../src/lib/media";

it("limita a imagem por tamanho e confirma tipo pelo conteúdo", async () => {
  const raw = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWnQAAAAASUVORK5CYII=", "base64");
  expect(await validateMenuPhoto(new File([raw], "foto.png", { type: "image/png" }))).toBe(true);
  expect(await validateMenuPhoto(new File([raw], "foto.webp", { type: "image/webp" }))).toBe(false);
  expect(await validateMenuPhoto(new File([new Uint8Array(768 * 1024 + 1)], "foto.png", { type: "image/png" }))).toBe(false);
});

it("vincula armazenamento Neon público à branch de homologação autorizada", async () => {
  const { neonObjectUrl, neonStorageConfig } = await import("../src/lib/neon-storage");
  const variables = { MEDIA_PROVIDER: "neon", FOODFLOW_ENVIRONMENT: "homologacao", NEON_HOMOLOGATION_BRANCH_ID: "br-test",
    NEON_STORAGE_ENDPOINT: "https://br-test.storage.c-8.us-east-2.aws.neon.tech", NEON_STORAGE_BUCKET: "menu-publico",
    NEON_STORAGE_ACCESS_KEY_ID: "fixture", NEON_STORAGE_SECRET_ACCESS_KEY: "fixture" };
  const storage = neonStorageConfig(variables);
  expect(storage).toBeDefined();
  expect(neonStorageConfig({ ...variables, NEON_HOMOLOGATION_BRANCH_ID: "br-outro" })).toBeUndefined();
  expect(neonStorageConfig({ ...variables, FOODFLOW_ENVIRONMENT: "production" })).toBeUndefined();
  expect(() => neonObjectUrl(storage!, "../arquivo")).toThrow("Objeto inválido");
});
