import { expect, it } from "vitest";
import { describeRuntimeError } from "../scripts/runtime-role-errors";

it("classifica a mensagem Neon sem reproduzir a resposta privada do plano de controle", () => {
  const diagnostic = describeRuntimeError({
    code: "XX000", routine: "SendDeltasToControlPlane",
    message: "Received HTTP code 422 from control plane: Neon only supports being given plaintext passwords. Foi enviado SCRAM-SHA-256$private",
    detail: "postgres://private@example",
  });
  expect(diagnostic).toMatchObject({ sqlstate: "XX000", categoria: "erro interno", rotina: "SendDeltasToControlPlane" });
  expect(diagnostic.mensagem).toContain("rejeita verificadores");
  expect(JSON.stringify(diagnostic)).not.toContain("private");
});

it("descarta texto e rotina não seguros e mantém códigos úteis", () => {
  expect(describeRuntimeError({ code: "XX000", message: "erro api_key=secret", routine: "napi_secret_value" }))
    .toEqual({ sqlstate: "XX000", categoria: "erro interno", mensagem: "Erro interno do PostgreSQL. O SQLSTATE sozinho não identifica a causa.", rotina: undefined });
  expect(describeRuntimeError({ code: "42501", message: "token privado" }).categoria).toBe("SQL ou privilégios");
  expect(describeRuntimeError({ code: "XX000", message: "Received HTTP code 503 from control plane: corpo privado" }).mensagem)
    .toBe("Plano de controle Neon retornou HTTP 503 no encaminhamento de DDL.");
});
