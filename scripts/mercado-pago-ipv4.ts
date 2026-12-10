import { spawnSync } from "node:child_process";
import { sandboxIdentityEndpoint, verifySandboxIdentity } from "./mercado-pago-identity";

type NetworkError = "ENOTFOUND" | "ETIMEDOUT" | "ERR_TLS_CURL" | "ENOENT" | "ECONNRESET";

function fail(code: NetworkError): never {
  throw Object.assign(new Error("Falha no transporte curl IPv4."), { code });
}

export function curlIpv4(run: typeof spawnSync = spawnSync): typeof fetch {
  return async (url, options) => {
    if (url !== sandboxIdentityEndpoint) fail("ECONNRESET");
    const authorization = new Headers(options?.headers).get("authorization");
    const env = { ...process.env };
    delete env.MP_TEST_ACCESS_TOKEN;
    const result = run("curl", [
      "--disable", "--ipv4", "--silent", "--proto", "=https",
      "--connect-timeout", "5", "--max-time", "10", "--max-filesize", "1048576",
      "--header", "@-", "--write-out", "\n%{http_code}", sandboxIdentityEndpoint,
    ], {
      input: `Authorization: ${authorization}\nAccept: application/json\n`,
      encoding: "utf8", timeout: 12_000, maxBuffer: 2 ** 21, env,
    });

    if (result.error && "code" in result.error) {
      if (result.error.code === "ENOENT") fail("ENOENT");
      if (result.error.code === "ETIMEDOUT") fail("ETIMEDOUT");
    }
    const output = String(result.stdout ?? "");
    const separator = output.lastIndexOf("\n");
    const status = output.slice(separator + 1);
    if (separator >= 0 && /^[2-5][0-9]{2}$/.test(status)) {
      // A known non-200 status remains authoritative even if curl failed while receiving its body.
      if (status !== "200") return new Response(null, { status: Number(status) });
      if (result.status === 0) return new Response(output.slice(0, separator), { status: 200 });
    }
    if (result.status === 5 || result.status === 6) fail("ENOTFOUND");
    if (result.status === 28) fail("ETIMEDOUT");
    if ([35, 51, 53, 54, 58, 59, 60, 77, 82, 83, 90, 91].includes(result.status ?? -1)) fail("ERR_TLS_CURL");
    fail("ECONNRESET");
  };
}

export async function verifySandboxIdentityCli(
  env: Readonly<Record<string, string | undefined>> = process.env,
  native: typeof fetch = fetch,
  ipv4: typeof fetch = curlIpv4(),
) {
  const primary = await verifySandboxIdentity(env, native);
  if (primary.code !== "timeout" && primary.code !== "erro_dns") {
    return { ...primary, transport: "node_fetch", primaryFailure: undefined };
  }
  return { ...await verifySandboxIdentity(env, ipv4), transport: "curl_ipv4", primaryFailure: primary.code };
}
