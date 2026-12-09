import { expect, it } from "vitest";
import { validateMenuPhoto } from "../src/lib/media";

it("limita a imagem por tamanho e confirma tipo pelo conteúdo", async () => {
  const raw = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jWnQAAAAASUVORK5CYII=", "base64");
  expect(await validateMenuPhoto(new File([raw], "foto.png", { type: "image/png" }))).toBe(true);
  expect(await validateMenuPhoto(new File([raw], "foto.webp", { type: "image/webp" }))).toBe(false);
  expect(await validateMenuPhoto(new File([new Uint8Array(768 * 1024 + 1)], "foto.png", { type: "image/png" }))).toBe(false);
});
