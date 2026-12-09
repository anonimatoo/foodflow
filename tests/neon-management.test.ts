import { expect, it } from "vitest";
import { inspectNeon } from "../scripts/neon-management";

it("confirma o projeto e só cria a branch solicitada sob production", async () => {
  const parent = { name: "production", id: "br-prod", default: true };
  const child = { name: "homologacao", id: "br-homolog", parent_id: "br-prod" };
  const calls: unknown[] = [];
  const state = await inspectNeon(async (path, body) => {
    calls.push([path, body]);
    if (path.startsWith("/projects?")) return { projects: [{ id: "foodflow-1", name: "foodflow", region_id: "aws-us-east-2" }] };
    if (body) return { branch: child };
    if (path.endsWith("/br-prod/endpoints")) return { endpoints: [{
      id: "ep-purple-rain-bdcs4a4f", host: "ep-purple-rain-bdcs4a4f.neon.tech", branch_id: parent.id, type: "read_write",
    }] };
    if (path.endsWith("/br-homolog/endpoints")) return { endpoints: [{
      id: "ep-confirmed", host: "ep-confirmed.neon.tech", branch_id: child.id, type: "read_write",
    }] };
    return { branches: [parent] };
  }, undefined, true);
  expect(state.homologation?.id).toBe("br-homolog");
  expect(state.endpoints).toMatchObject([{ host: "ep-confirmed.neon.tech" }]);
  expect(calls).toContainEqual(["/projects/foodflow-1/branches",
    { branch: { name: "homologacao", parent_id: "br-prod", init_source: "schema-only" }, endpoints: [{ type: "read_write" }] }]);
});

it("recusa o identificador conhecido de produção como branch de homologação", async () => {
  const prod = { id: "br-twilight-smoke-bdxke34x", name: "production", default: true };
  await expect(inspectNeon(async (path) => {
    if (path.endsWith("/endpoints")) return { endpoints: [{
      id: "ep-purple-rain-bdcs4a4f", host: "ep-purple-rain-bdcs4a4f.neon.tech", branch_id: prod.id, type: "read_write",
    }] };
    if (path.endsWith("/branches")) return { branches: [prod, { ...prod, name: "homologacao", default: false }] };
    return { project: { id: "tiny-paper-73490748", name: "foodflow", region_id: "aws-us-east-2" } };
  }, "tiny-paper-73490748")).rejects.toThrow("destino seguro");
});
