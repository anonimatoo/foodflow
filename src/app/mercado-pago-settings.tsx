import { getSandboxConnection, sandboxOAuthSettings } from "@/lib/mercado-pago/oauth";
import { MercadoPagoDiagnostic } from "./mercado-pago-diagnostic";
import { connectMercadoPago, disconnectMercadoPago } from "./mercado-pago-actions";

const feedback = new Map([
  ["conectado", "Conta de teste conectada."],
  ["removido", "Credenciais removidas do FoodFlow Pro."],
  ["negado", "A autorização foi cancelada."],
  ["incompativel", "O Mercado Pago retornou credenciais incompatíveis com o sandbox."],
  ["erro", "O Mercado Pago não confirmou a conexão. Tente conectar novamente."],
]);

export async function MercadoPagoSettings({ slug, tenantId, result }: { slug: string; tenantId: string; result?: string }) {
  const connection = await getSandboxConnection(tenantId);
  const configured = Boolean(sandboxOAuthSettings());
  return <section className="panel branding-panel">
    <h2>Mercado Pago</h2>
    <p>Ambiente: Sandbox.</p>
    {connection && <p>Conta autorizada de teste · ID final {connection.sellerId.slice(-4)}.</p>}
    {result && feedback.has(result) && <p role="status">{feedback.get(result)}</p>}
    <p>{connection
      ? connection.expiresAt > new Date() ? "Conta de teste conectada." : "A conexão de teste expirou."
      : "Nenhuma conta de teste conectada."}</p>
    {!configured && <p>A configuração do sandbox está pendente.</p>}
    <div className="actions">
      {configured && <form action={connectMercadoPago.bind(null, slug)}>
        <button className="button secondary">{connection ? "Reconectar conta de teste" : "Conectar minha conta Mercado Pago"}</button>
      </form>}
      {connection && <form action={disconnectMercadoPago.bind(null, slug)}>
        <button className="button secondary">Remover conexão do FoodFlow Pro</button>
      </form>}
    </div>
    {configured && <MercadoPagoDiagnostic slug={slug} />}
    {connection && <p>Para revogar o acesso na origem, remova a aplicação também nas permissões da conta Mercado Pago.</p>}
  </section>;
}
