import { verifySandboxIdentity } from "./mercado-pago-identity";

const result = await verifySandboxIdentity();
const descriptions: Record<string, string> = {
  identidade_confirmada: "Identidade confirmada pelo Mercado Pago.",
  credencial_ausente: "Credencial ausente (MP_TEST_ACCESS_TOKEN).",
  credencial_invalida: "Credencial inválida para sandbox ou ambiente divergente.",
  timeout: "Timeout na consulta ou leitura da resposta do Mercado Pago.",
  erro_dns: "Erro DNS ao resolver o Mercado Pago.",
  erro_tls: "Erro TLS ao conectar ao Mercado Pago.",
  erro_transporte: "Falha de transporte HTTP do Mercado Pago.",
  resposta_invalida: "Resposta inválida do Mercado Pago.",
  identidade_nao_confirmada: "Identidade não confirmada pelo conteúdo da resposta.",
};
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(result));
} else if (result.code === "erro_http") {
  console.error(`Mercado Pago respondeu HTTP ${result.status}.`);
} else {
  console.log(descriptions[result.code]);
}
if (result.code !== "identidade_confirmada") process.exitCode = 1;
