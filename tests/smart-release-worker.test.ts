import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { activeVersionId, authorizeBase, checkConfig, checkVersion, flags, releaseReceipt, secretNames,
  verifyUnchanged, type Active, type Version } from "../scripts/smart-release-worker";

const base = "f249c58b3baa1220c49a1141671669dab49ef657";
const target = "4665b3099789bd46140d109e6ae6927329732792";
const baseVersion = "550b24fd-bc86-48c3-affc-3741b9e8baa0";
const versionId = "789e4c01-edd6-42a8-9ee9-f1fbdfbbde21";
const deploymentId = "7b32990b-d16a-42e9-9c11-e65ce6115714";
const laterDeploymentId = "19a82be4-8598-4b98-b225-b0817c5e2eab";
const key = "chave-de-testes-que-nao-existe-no-worker";

function binding(name: string, text: string) {
  return { name, text, type: "plain_text" };
}

function version(id = baseVersion, sha: string | null = base): Version {
  return { id, annotations: sha === null ? {} : { "workers/tag": sha },
    resources: { bindings: [...secretNames.map((name) => ({ name, type: "secret_text" })),
      ...flags.map((flag) => binding(flag, "false")), binding("FOODFLOW_ENVIRONMENT", "homologacao"),
      binding("MP_ENVIRONMENT", "sandbox")] } };
}

function deployment(activeVersion = version(), receipt?: string): Active {
  return { version: activeVersion, deployment: { id: deploymentId,
    annotations: receipt ? { "workers/message": receipt } : {}, versions: [{ version_id: activeVersion.id, percentage: 100 }] } };
}

const officialAncestry = (before: string, after: string) => [base, target].includes(before) && after === target;

describe("procedência da publicação de homologação", () => {
  it("autoriza a revisão anterior pelo par inicial de SHA e versão confirmados", () => {
    expect(authorizeBase(deployment(), target, key, officialAncestry)).toBe(base);
  });

  it("reconhece a revisão já publicada pelo recibo, com decisão idempotente", () => {
    const active = deployment(version(versionId, target), releaseReceipt(key, versionId, target));
    expect(authorizeBase(active, target, key, officialAncestry)).toBe(target);
    expect(() => verifyUnchanged(active, active, target)).not.toThrow();
  });

  it("recusa versão desconhecida mesmo com a tag exata do destino", () => {
    const ancestry = vi.fn(() => true);
    expect(() => authorizeBase(deployment(version(versionId, target)), target, key, ancestry))
      .toThrow(`Commit esperado ${target}. Tag ativa ${target}. Versão remota ${versionId}. A versão ativa não tem registro`);
    expect(ancestry).not.toHaveBeenCalled();
  });

  it("recusa troca de commit mantendo a versão inicial ou reaproveitando um recibo", () => {
    expect(() => authorizeBase(deployment(version(baseVersion, target)), target, key, officialAncestry)).toThrow(/registro/);
    const receipt = releaseReceipt(key, versionId, target);
    expect(() => authorizeBase(deployment(version(versionId, base), receipt), target, key, officialAncestry)).toThrow(/registro/);
    expect(() => authorizeBase(deployment(version(baseVersion, target), receipt), target, key, officialAncestry)).toThrow(/registro/);
  });

  it("recusa um commit registrado, mas divergente do histórico autorizado", () => {
    const divergent = "a".repeat(40);
    const active = deployment(version(versionId, divergent), releaseReceipt(key, versionId, divergent));
    expect(() => authorizeBase(active, target, key, officialAncestry)).toThrow(/ancestralidade/);
  });

  it("sanitiza tag inválida e recusa tag ausente", () => {
    expect(() => authorizeBase(deployment(version(versionId, null)), target, key, officialAncestry)).toThrow(/Tag ativa ausente/);
    try {
      authorizeBase(deployment(version(versionId, "dado-sensivel")), target, key, officialAncestry);
      throw new Error("A rejeição era esperada.");
    } catch (error) {
      expect(String(error)).toContain("Tag ativa formato inválido");
      expect(String(error)).not.toContain("dado-sensivel");
    }
  });

  it("recusa Worker, Hyperdrive e ambiente diferentes dos oficiais", () => {
    const config = JSON.parse(readFileSync("wrangler.homologacao.jsonc", "utf8"));
    expect(() => checkConfig(config)).not.toThrow();
    expect(() => checkConfig({ ...config, name: "foodflow-pro-producao" })).toThrow(/Worker de homologação/);
    expect(() => checkConfig({ ...config, hyperdrive: [{ ...config.hyperdrive[0], id: "outro" }] })).toThrow(/Worker de homologação/);
    expect(() => checkConfig({ ...config, vars: { ...config.vars, FOODFLOW_ENVIRONMENT: "production" } })).toThrow(/Worker de homologação/);
  });

  it("recusa tráfego dividido", () => {
    const active = deployment();
    expect(activeVersionId(active.deployment, target)).toBe(baseVersion);
    active.deployment.versions = [{ version_id: baseVersion, percentage: 90 }, { version_id: versionId, percentage: 10 }];
    expect(() => activeVersionId(active.deployment, target)).toThrow(/tráfego está dividido/);
  });

  it("detecta troca concorrente, inclusive reaplicação da mesma versão", () => {
    const active = deployment();
    const replay = { ...active, deployment: { ...active.deployment, id: laterDeploymentId } };
    expect(() => verifyUnchanged(active, replay, target)).toThrow(/mudou durante a preparação/);
    expect(() => verifyUnchanged(active, deployment(version(versionId)), target)).toThrow(/mudou durante a preparação/);
  });

  it("recusa segredo ausente e variável de texto no lugar de um segredo", () => {
    const invalid = version();
    invalid.resources.bindings[0] = binding(secretNames[0], "dado-sensivel");
    expect(() => checkVersion(invalid)).toThrow(/Segredos esperados ausentes.*MP_TEST_ACCESS_TOKEN/);
  });

  it.each(flags)("recusa a flag financeira %s ligada", (flag) => {
    const invalid = version();
    invalid.resources.bindings.find((entry) => entry.name === flag)!.text = "true";
    expect(() => checkVersion(invalid)).toThrow(/quatro flags diverge/);
  });
});
