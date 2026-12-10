import type { spawnSync } from "node:child_process";
import { expect, it, vi } from "vitest";
import { curlIpv4, verifySandboxIdentityCli } from "../scripts/mercado-pago-ipv4";
import { sandboxIdentityEndpoint } from "../scripts/mercado-pago-identity";

const fixtureToken = "TEST-fixture";
const env = { MP_TEST_ACCESS_TOKEN: fixtureToken };
const failed = (code: string) => vi.fn<typeof fetch>().mockRejectedValue(
  new TypeError("fetch failed", { cause: Object.assign(new Error(), { code }) }),
);

it.each([["UND_ERR_CONNECT_TIMEOUT", "timeout"], ["EAI_AGAIN", "erro_dns"]])(
  "confirma identidade por curl IPv4 após %s sem entregar o token em argv ou no ambiente filho",
  async (error, primaryFailure) => {
    const run = vi.fn().mockReturnValue({ status: 0, stdout: '{"id":12,"email":"fixture@example.test"}\n200' });
    const native = failed(error);
    const result = await verifySandboxIdentityCli(env, native, curlIpv4(run as typeof spawnSync));
    expect(result).toEqual({ code: "identidade_confirmada", transport: "curl_ipv4", primaryFailure });
    expect(native).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledOnce();
    const [command, args, options] = run.mock.calls[0];
    expect(command).toBe("curl");
    expect(args[0]).toBe("--disable");
    expect(args).toEqual(expect.arrayContaining([
      "--ipv4", "--proto", "=https", "--connect-timeout", "5", "--max-time", "10", "--header", "@-", sandboxIdentityEndpoint,
    ]));
    expect(args.join(" ")).not.toContain(fixtureToken);
    expect(args).not.toContain("--location");
    expect(args).not.toContain("--insecure");
    expect(options.input).toContain(`Authorization: Bearer ${fixtureToken}\n`);
    expect(options.env).not.toHaveProperty("MP_TEST_ACCESS_TOKEN");
    expect(options.shell).toBeUndefined();
  },
);

it.each([200, 302, 401, 403])("encerra no Node.js ao receber HTTP %s", async (status) => {
  const native = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"id":12}', { status }));
  const ipv4 = vi.fn<typeof fetch>();
  expect(await verifySandboxIdentityCli(env, native, ipv4)).toMatchObject(
    status === 200 ? { code: "identidade_confirmada", transport: "node_fetch" }
      : { code: "erro_http", status, transport: "node_fetch" },
  );
  expect(ipv4).not.toHaveBeenCalled();
});

it("preserva erros TLS do Node.js sem recorrer a curl", async () => {
  const ipv4 = vi.fn<typeof fetch>();
  expect(await verifySandboxIdentityCli(env, failed("CERT_HAS_EXPIRED"), ipv4))
    .toMatchObject({ code: "erro_tls", transport: "node_fetch" });
  expect(ipv4).not.toHaveBeenCalled();
});

it.each([
  [0, "detalhe privado\n401", { code: "erro_http", status: 401 }],
  [0, "detalhe privado\n403", { code: "erro_http", status: 403 }],
  [0, '{"name":"privado"}\n200', { code: "identidade_nao_confirmada" }],
  [6, "\n000", { code: "erro_dns" }],
  [28, "\n000", { code: "timeout" }],
  [60, "\n000", { code: "erro_tls" }],
])("preserva o resultado do curl, código %s", async (status, stdout, expected) => {
  const run = vi.fn().mockReturnValue({ status, stdout });
  expect(await verifySandboxIdentityCli(env, failed("EAI_AGAIN"), curlIpv4(run as typeof spawnSync)))
    .toEqual({ ...expected, transport: "curl_ipv4", primaryFailure: "erro_dns" });
});
