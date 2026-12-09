import { expect, it } from "vitest";
import { probeFailure } from "../src/lib/homologation-diagnostics";

it("identifica a falha de pool Hyperdrive sem emitir o texto do servidor", () => {
  expect(probeFailure("conexão", { cause: { code: "58000", message: "Failed to acquire a connection from the pool." } }))
    .toEqual({ stage: "conexão", category: "hyperdrive", code: "HYPERDRIVE_POOL_ACQUIRE", sqlstate: "58000" });
});
it("redige mensagens, query e cadeia de erros do driver", () => {
  const error = { message: "postgresql://private", query: "token=private", cause: { code: "28P01", detail: "private" } };
  expect(probeFailure("conexão", error)).toEqual({ stage: "conexão", category: "autenticação", code: "28P01" });
  expect(JSON.stringify(probeFailure("conexão", { message: "private", code: "PRIVATE_TOKEN" }))).not.toContain("private");
});

it("reconhece a mensagem de proxy descrita no OpenNext", () => {
  expect(probeFailure("conexão", { message: "proxy request failed, cannot connect to the specified address." }))
    .toEqual({ stage: "conexão", category: "rede", code: "WORKER_PROXY_CONNECTION_FAILED" });
});
