import { candidateHomologationHost, foodflowProjectId, inspectNeon, neonManagement } from "./neon-management";

try {
  const key = process.env.NEON_API_KEY;
  if (!key) throw new Error("Configure NEON_API_KEY no gerenciador de segredos do Codex.");
  if (process.argv.includes("--create-branch") && process.env.NEON_FREE_PLAN_CONFIRMED !== "true") {
    throw new Error("Confirme o plano Free e a cota de branches no painel antes da criação.");
  }
  const state = await inspectNeon(neonManagement(key), process.env.NEON_PROJECT_ID ?? foodflowProjectId, process.argv.includes("--create-branch"));
  console.log(JSON.stringify({
    project: state.project.id, region: state.project.region_id,
    productionBranch: state.production.id, homologationBranch: state.homologation?.id ?? null,
    candidateEndpointConfirmed: state.endpoints.some(({ host }) => host === candidateHomologationHost),
    directEndpoints: state.endpoints.map(({ id, host }) => ({ id, host })),
  }, null, 2));
} catch (error) {
  console.error(error instanceof Error && error.name !== "ZodError" ? error.message : "Resposta inesperada da API Neon.");
  process.exitCode = 1;
}
