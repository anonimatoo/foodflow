import { expect, it, vi } from "vitest";
import { verifySandboxIdentity } from "../scripts/mercado-pago-identity";

const env = { MP_TEST_ACCESS_TOKEN: "TEST-fixture" };

it("consulta a identidade sem exigir as configurações usadas para OAuth e descarta dados pessoais", async () => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id: 123, email: "fixture@example.test" }));
  expect(await verifySandboxIdentity(env, fetcher)).toEqual({ code: "identidade_confirmada" });
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher).toHaveBeenCalledWith("https://api.mercadopago.com/users/me", {
    headers: { authorization: "Bearer TEST-fixture", accept: "application/json" },
    redirect: "manual",
    signal: expect.any(AbortSignal),
  });
});

it("bloqueia credenciais ausentes, fora do sandbox ou malformadas antes da rede", async () => {
  const fetcher = vi.fn<typeof fetch>();
  expect(await verifySandboxIdentity({}, fetcher)).toEqual({ code: "credencial_ausente" });
  for (const invalid of [{ MP_TEST_ACCESS_TOKEN: "APP_USR-fixture" },
    { MP_TEST_ACCESS_TOKEN: "TEST-fixture\n" }, { ...env, MP_ENVIRONMENT: "production" }]) {
    expect(await verifySandboxIdentity(invalid, fetcher)).toEqual({ code: "credencial_invalida" });
  }
  expect(fetcher).not.toHaveBeenCalled();
});

it.each([401, 403, 302, 503])("preserva o status HTTP %s sem expor a resposta", async (status) => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response("detalhe privado", { status }));
  expect(await verifySandboxIdentity(env, fetcher)).toEqual({ code: "erro_http", status });
  expect(fetcher).toHaveBeenCalledOnce();
});

it.each([
  [() => new Response("{"), "resposta_invalida"],
  [() => Response.json({ id: Number.MAX_SAFE_INTEGER + 1 }), "identidade_nao_confirmada"],
  [() => Response.json({ id: "12345678901234567890" }), "identidade_confirmada"],
] as const)("classifica a resposta de identidade como %s", async (response, code) => {
  const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response());
  expect(await verifySandboxIdentity(env, fetcher)).toEqual({ code });
});

it.each([
  ["ENOTFOUND", "erro_dns"], ["CERT_HAS_EXPIRED", "erro_tls"], ["UND_ERR_CONNECT_TIMEOUT", "timeout"],
  ["ECONNRESET", "erro_transporte"],
])("classifica %s sem expor a exceção bruta", async (code, expected) => {
  const fetcher = vi.fn<typeof fetch>().mockRejectedValue(
    new TypeError("detalhe privado", { cause: Object.assign(new Error("detalhe privado"), { code }) }),
  );
  expect(await verifySandboxIdentity(env, fetcher)).toEqual({ code: expected });
});
