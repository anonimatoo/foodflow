import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { probeFailure } from "./homologation-diagnostics";

type Operation = "catalog.product" | "catalog.category" | "team.change" | "stock.change";
type Phase = "autorização" | "persistência" | "revalidação";
type ActionState = { message?: string; error?: string };

export async function auditMutation(operation: Operation, execute: (advance: (phase: Phase) => void) => Promise<ActionState>) {
  if (process.env.FOODFLOW_RUNTIME_AUDIT !== "true" || process.env.FOODFLOW_ENVIRONMENT !== "homologacao") {
    return execute(() => {});
  }
  const fromWorker = (await headers()).get("x-foodflow-request-id");
  const requestId = fromWorker && /^[0-9a-f-]{36}$/.test(fromWorker) ? fromWorker : undefined;
  const start = performance.now();
  let phase: Phase = "autorização";
  let persisted = false;
  const log = (status: string, failure?: { category: string; code: string; sqlstate?: string }) => {
    console.info(JSON.stringify({ event: "foodflow.mutation", requestId, operation, phase,
      durationMs: Math.round(performance.now() - start), status, persisted,
      failure: failure ? { category: failure.category, code: failure.code, sqlstate: failure.sqlstate } : undefined }));
  };

  try {
    const result = await execute((next) => {
      phase = next;
      if (next === "revalidação") persisted = true;
    });
    log(result.error ? "recusada" : "concluída");
    return result;
  } catch (error) {
    unstable_rethrow(error);
    log("falha", probeFailure("consulta", error));
    return { error: persisted
      ? "A alteração foi gravada. Atualize a página antes de tentar novamente."
      : "A alteração não pôde ser confirmada. Consulte o registro antes de tentar novamente." };
  }
}
