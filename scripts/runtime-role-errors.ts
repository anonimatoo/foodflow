const categories: Record<string, string> = {
  "08": "conexão", "0A": "recurso não suportado", "23": "integridade",
  "25": "estado da transação", "28": "autenticação", "40": "transação",
  "42": "SQL ou privilégios", "53": "recursos", "57": "operação interrompida", XX: "erro interno",
};

export function describeRuntimeError(error: unknown) {
  const fields = error as { code?: unknown; message?: unknown; routine?: unknown } | null;
  const raw = typeof fields?.message === "string" ? fields.message : "";
  const code = typeof fields?.code === "string" && /^[0-9A-Z]{5}$/.test(fields.code) && !fields.code.startsWith("E")
    ? fields.code : undefined;
  const routines = new Set(["SendDeltasToControlPlane", "NeonXactCallback", "CreateRole", "AlterRole",
    "GrantRole", "ExecuteGrantStmt", "aclcheck_error", "auth_failed", "CommitTransaction", "GetDeltas"]);
  const routine = typeof fields?.routine === "string" && routines.has(fields.routine) ? fields.routine : undefined;
  const controlPlane = /^Received HTTP code ([1-5]\d\d) from control plane(?::|$)/i.exec(raw)?.[1];
  const apiStatus = /^Neon API retornou HTTP ([1-5]\d\d)\.$/.exec(raw)?.[1];
  let message = "Falha sem mensagem pública reconhecida.";
  if (/Neon only supports being given plaintext passwords/i.test(raw)) message = "O Neon exige a senha original no comando SQL e rejeita verificadores pré-calculados.";
  else if (controlPlane) message = `Plano de controle Neon retornou HTTP ${controlPlane} no encaminhamento de DDL.`;
  else if (apiStatus) message = `API Neon retornou HTTP ${apiStatus}.`;
  else if (/^Failed to perform curl request:/i.test(raw)) message = "O encaminhamento de DDL ao plano de controle Neon falhou.";
  else if (/^Failed to get encrypted password:/i.test(raw)) message = "O Neon falhou ao ler a senha armazenada para encaminhar a alteração.";
  else if (raw === "Neon não negociou SCRAM-SHA-256-PLUS.") message = raw;
  else if (code === "28P01") message = "A autenticação do papel foi recusada.";
  else if (code === "42501") message = "O PostgreSQL recusou a operação por falta de privilégios.";
  else if (code === "42710") message = "O objeto já existe. Confira o estado antes de prosseguir.";
  else if (code === "XX000") message = "Erro interno do PostgreSQL. O SQLSTATE sozinho não identifica a causa.";
  return { sqlstate: code, categoria: categories[code?.slice(0, 2) ?? ""] ?? "indeterminada", mensagem: message, rotina: routine };
}
