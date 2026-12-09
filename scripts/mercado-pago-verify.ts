import { MercadoPagoConfig, User } from "mercadopago";
import { sandboxOAuthSettings } from "../src/lib/mercado-pago/oauth";

try {
  const token = process.env.MP_TEST_ACCESS_TOKEN;
  const key = process.env.MP_TEST_PUBLIC_KEY;
  if (!sandboxOAuthSettings() || !token || (key && !key.startsWith("TEST-"))) {
    console.error("Configuração sandbox incompleta. Confira os segredos rotacionados e o callback HTTPS oficial.");
    process.exitCode = 1;
  } else {
    const account = await new User(new MercadoPagoConfig({ accessToken: token, options: { timeout: 8000 } })).get();
    if (!Number.isSafeInteger(account.id) || !account.id || account.id <= 0) throw new Error("Conta de teste indisponível.");
    console.log("O Mercado Pago respondeu à consulta autenticada de identidade com a credencial de teste.");
  }
} catch {
  console.error("A consulta de identidade do sandbox não foi concluída.");
  process.exitCode = 1;
}
