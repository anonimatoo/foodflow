import { z } from "zod";
import { neonProductionEndpointId } from "../src/lib/database-url";

export const foodflowProjectId = "tiny-paper-73490748";
export const productionBranchId = "br-twilight-smoke-bdxke34x";
export const candidateHomologationHost = "ep-little-fire-bd2p1nvv.c-8.us-east-2.aws.neon.tech";

const projectInfo = z.object({ id: z.string(), name: z.string(), region_id: z.string(), org_id: z.string().nullish(), branch_logical_size_limit: z.number().optional() });
const branchInfo = z.object({ id: z.string(), name: z.string(), default: z.boolean().optional(), parent_id: z.string().nullish() });
const endpointInfo = z.object({ id: z.string(), host: z.string(), branch_id: z.string(), type: z.string() });
type Client = ReturnType<typeof neonManagement>;

export function neonManagement(key: string) {
  return async (path: string, body?: unknown) => {
    const response = await fetch(`https://console.neon.tech/api/v2${path}`, {
      method: body ? "POST" : "GET",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
    if (!response.ok) throw new Error(`Neon API retornou HTTP ${response.status}.`);
    return response.json() as Promise<unknown>;
  };
}

export async function inspectNeon(client: Client, projectId?: string, create = false) {
  let project;
  if (projectId) {
    const payload = z.object({ project: projectInfo }).parse(await client(`/projects/${encodeURIComponent(projectId)}`));
    project = payload.project;
  } else {
    const payload = z.object({ projects: z.array(projectInfo) }).parse(await client("/projects?limit=100"));
    const matches = payload.projects.filter((item) => item.name === "foodflow" && item.region_id === "aws-us-east-2");
    if (matches.length !== 1) throw new Error("Informe NEON_PROJECT_ID. O projeto foodflow não foi identificado de forma única.");
    project = matches[0];
  }
  if ((projectId && project.id !== projectId) || project.name !== "foodflow" || project.region_id !== "aws-us-east-2") throw new Error("Projeto Neon fora do escopo informado.");
  const base = `/projects/${encodeURIComponent(project.id)}`;
  const { branches } = z.object({ branches: z.array(branchInfo) }).parse(await client(`${base}/branches`));
  const production = branches.find((branch) => branch.name === "production" && branch.default === true);
  if (!production || (project.id === foodflowProjectId && production.id !== productionBranchId)) throw new Error("Confirme a branch padrão production no painel Neon.");
  const { endpoints: productionEndpoints } = z.object({ endpoints: z.array(endpointInfo) })
    .parse(await client(`${base}/branches/${production.id}/endpoints`));
  if (!productionEndpoints.some((endpoint) => endpoint.id === neonProductionEndpointId)) {
    throw new Error("O endpoint informado de production não pertence ao projeto selecionado.");
  }
  let homologation = branches.find((branch) => branch.name === "homologacao");
  if (!homologation && create) {
    const result = z.object({ branch: branchInfo }).parse(await client(`${base}/branches`, {
      branch: { name: "homologacao", parent_id: production.id, init_source: "schema-only" }, endpoints: [{ type: "read_write" }],
    }));
    homologation = result.branch;
  }
  if (homologation?.default || homologation?.id === productionBranchId || homologation?.id === production.id || (homologation && homologation.name !== "homologacao")) {
    throw new Error("A branch selecionada não é um destino seguro de homologação.");
  }
  const allEndpoints = homologation
    ? z.object({ endpoints: z.array(endpointInfo) }).parse(await client(`${base}/branches/${homologation.id}/endpoints`)).endpoints
    : [];
  const endpoints = allEndpoints.filter((endpoint) =>
    endpoint.branch_id === homologation?.id && endpoint.type === "read_write" && endpoint.id !== neonProductionEndpointId);
  return { project, production, homologation, endpoints };
}
