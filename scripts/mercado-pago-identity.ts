export const sandboxIdentityEndpoint = "https://api.mercadopago.com/users/me";

const dnsErrors = new Set(["ENOTFOUND", "EAI_AGAIN", "EAI_FAIL", "ENODATA"]);
const tlsErrors = new Set([
  "CERT_HAS_EXPIRED", "CERT_NOT_YET_VALID", "DEPTH_ZERO_SELF_SIGNED_CERT",
  "SELF_SIGNED_CERT_IN_CHAIN", "UNABLE_TO_VERIFY_LEAF_SIGNATURE", "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
]);
const timeoutErrors = new Set(["ETIMEDOUT", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_HEADERS_TIMEOUT", "UND_ERR_BODY_TIMEOUT"]);

function transportFailure(error: unknown, signal: AbortSignal) {
  if (signal.aborted) return "timeout";
  for (let depth = 0; depth < 6 && error && typeof error === "object"; depth++) {
    const { code, name, cause } = error as { code?: string; name?: string; cause?: unknown };
    if (name === "TimeoutError" || name === "AbortError" || (code && timeoutErrors.has(code))) return "timeout";
    if (code === "ENOENT") return "curl_indisponivel";
    if (code && dnsErrors.has(code)) return "erro_dns";
    if (code && (tlsErrors.has(code) || code.startsWith("ERR_TLS_") || code.startsWith("ERR_SSL_"))) return "erro_tls";
    error = cause;
  }
  return "erro_transporte";
}

export async function verifySandboxIdentity(
  env: Readonly<Record<string, string | undefined>> = process.env,
  request: typeof fetch = fetch,
) {
  const token = env.MP_TEST_ACCESS_TOKEN;
  if (!token) return { code: "credencial_ausente" };
  if (!/^TEST-[A-Za-z0-9_-]+$/.test(token) || (env.MP_ENVIRONMENT && env.MP_ENVIRONMENT !== "sandbox")) {
    return { code: "credencial_invalida" };
  }

  const signal = AbortSignal.timeout(8000);
  try {
    const response = await request(sandboxIdentityEndpoint, {
      headers: { authorization: `Bearer ${token}`, accept: "application/json" },
      redirect: "manual",
      signal,
    });
    if (response.status !== 200) {
      await response.body?.cancel().catch(() => {});
      return { code: "erro_http", status: response.status };
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      if (error instanceof SyntaxError && !signal.aborted) return { code: "resposta_invalida" };
      throw error;
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) return { code: "resposta_invalida" };
    const id = (body as { id?: unknown }).id;
    const validId = typeof id === "number" ? Number.isSafeInteger(id) && id > 0 :
      typeof id === "string" && /^[1-9][0-9]{0,31}$/.test(id);
    return { code: validId ? "identidade_confirmada" : "identidade_nao_confirmada" };
  } catch (error) {
    return { code: transportFailure(error, signal) };
  }
}
