import { verifySandboxIdentityCli } from "./mercado-pago-ipv4";

const result = await verifySandboxIdentityCli();
const descriptions: Record<string, string> = {
  identidade_confirmada: "Identidade confirmada pelo Mercado Pago.",
  credencial_ausente: "Credencial ausente (MP_TEST_ACCESS_TOKEN).",
  credencial_invalida: "Credencial inválida para sandbox ou ambiente divergente.",
  timeout: "Timeout na consulta ou leitura da resposta do Mercado Pago.",
  curl_indisponivel: "curl indisponível no terminal.",
  erro_dns: "Erro DNS ao resolver o Mercado Pago.",
  erro_tls: "Erro TLS ao conectar ao Mercado Pago.",
  erro_transporte: "Falha de transporte HTTP do Mercado Pago.",
  resposta_invalida: "Resposta inválida do Mercado Pago.",
  identidade_nao_confirmada: "Identidade não confirmada pelo conteúdo da resposta.",
};
const transport = result.transport === "curl_ipv4" ? "curl IPv4" : "Node.js fetch";
const suffix = result.primaryFailure ? ` · Node.js fetch: ${descriptions[result.primaryFailure]}` : "";
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(result));
} else if (result.code === "erro_http") {
  console.error(`Mercado Pago respondeu HTTP ${result.status} · ${transport}${suffix}`);
} else {
  console.log(`${descriptions[result.code]} · ${transport}${suffix}`);
}
if (result.code !== "identidade_confirmada") process.exitCode = 1;
