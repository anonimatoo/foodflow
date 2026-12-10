export const probeStages = ["contexto", "binding", "driver", "conexão", "usuário", "consulta", "schema", "permissões", "encerramento"] as const;
export type Stage = typeof probeStages[number];
export type Failure = { stage: Stage; category: string; code: string; sqlstate?: string };
const controlCodes = new Set(["CONTEXT_UNAVAILABLE", "BINDING_MISSING", "BINDING_INVALID", "ROLE_MISMATCH", "ROLE_PRIVILEGES_EXCESSIVE", "PROOF_FAILED", "SCHEMA_INCOMPLETE", "PERMISSIONS_MISSING"]);
const networkCodes = new Set(["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND", "EAI_AGAIN", "EPIPE"]);

export function probeFailure(stage: Stage, error: unknown): Failure {
  let next = error;
  for (let depth = 0; depth < 4 && next && typeof next === "object"; depth++) {
    const { code, cause, message } = next as { code?: unknown; cause?: unknown; message?: unknown };
    if (code === "58000") {
      if (message === "Failed to acquire a connection from the pool.") return { stage, category: "hyperdrive", sqlstate: "58000", code: "HYPERDRIVE_POOL_ACQUIRE" };
      if (message === "Internal error.") return { stage, category: "hyperdrive", sqlstate: "58000", code: "HYPERDRIVE_INTERNAL" };
      if (message === "Server connection attempt failed: connection_refused") return { stage, category: "hyperdrive", sqlstate: "58000", code: "HYPERDRIVE_ORIGIN_REFUSED" };
    }
    if (typeof code === "string") {
      if (controlCodes.has(code)) return { stage, category: "verificação", code };
      if (networkCodes.has(code)) return { stage, category: "rede", code };
      if (/^(?:[0-9]{2}|[0-9][A-Z]|[A-Z][0-9]|XX)[0-9A-Z]{3}$/.test(code)) {
        const category = code.startsWith("28") ? "autenticação" : code === "42501" ? "permissões"
          : code.startsWith("08") ? "conexão" : code.startsWith("53") ? "recursos" : "postgresql";
        return { stage, category, code };
      }
    }
    if (message === "proxy request failed, cannot connect to the specified address." ||
        message === "proxy request failed, cannot connect to the specified address") {
      return { stage, category: "rede", code: "WORKER_PROXY_CONNECTION_FAILED" };
    }
    if (message === "Connection terminated due to connection timeout") return { stage, category: "conexão", code: "CONNECT_TIMEOUT" };
    if (message === "Connection terminated unexpectedly") return { stage, category: "conexão", code: "CONNECTION_TERMINATED" };
    next = cause;
  }
  return { stage, category: "desconhecida", code: "UNCLASSIFIED" };
}
