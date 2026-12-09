import type { PoolClient } from "pg";
import { expect, it, vi } from "vitest";
import { hyperdriveConnection, verifyHyperdriveRole } from "../src/lib/hyperdrive-role";

function validate(client: PoolClient) {
  return new Promise<void>((resolve, reject) => verifyHyperdriveRole(client, (error) => error ? reject(error) : resolve()));
}

it("aceita o identificador intermediário e verifica o papel efetivo no cliente entregue pelo pool", async () => {
  const proxyUrl = "postgres://intermediario:fixture@proxy.example/neondb";
  expect(hyperdriveConnection({ connectionString: proxyUrl })).toBe(proxyUrl);
  const query = vi.fn().mockResolvedValueOnce({ rows: [{ identity: true, restricted: true }] })
    .mockResolvedValueOnce({ rows: [{ ready: true }] });
  await validate({ query } as unknown as PoolClient);
  expect(query.mock.calls[0][0]).toContain("session_user");
  expect(query).toHaveBeenCalledTimes(2);
});

it("recusa binding ausente ou inválido com erros sem dados da URL", () => {
  expect(() => hyperdriveConnection(undefined)).toThrow(expect.objectContaining({ code: "BINDING_MISSING" }));
  expect(() => hyperdriveConnection({ connectionString: "https://proxy.example" })).toThrow(expect.objectContaining({ code: "BINDING_INVALID" }));
});

it.each([
  [{ identity: false, restricted: true }, "ROLE_MISMATCH"],
  [{ identity: true, restricted: false }, "ROLE_PRIVILEGES_EXCESSIVE"],
])("bloqueia o checkout do cliente sem prosseguir para a consulta de privilégios", async (identity, code) => {
  const query = vi.fn().mockResolvedValue({ rows: [identity] });
  await expect(validate({ query } as unknown as PoolClient)).rejects.toMatchObject({ code });
  expect(query).toHaveBeenCalledTimes(1);
});

it("mantém falha de autenticação e recusa permissões incompatíveis", async () => {
  const query = vi.fn().mockRejectedValueOnce({ code: "28P01" })
    .mockResolvedValueOnce({ rows: [{ identity: true, restricted: true }] }).mockResolvedValueOnce({ rows: [{ ready: false }] });
  const connection = { query } as unknown as PoolClient;
  await expect(validate(connection)).rejects.toMatchObject({ code: "28P01" });
  await expect(validate(connection)).rejects.toMatchObject({ code: "PERMISSIONS_MISSING" });
});
