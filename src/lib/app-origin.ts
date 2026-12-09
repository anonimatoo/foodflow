type Environment = Readonly<Record<string, string | undefined>>;

export const mercadoPagoCallbackPath = "/api/mercado-pago/callback";
export const mercadoPagoWebhookPath = "/api/mercado-pago/webhook";

export function httpsAppOrigin(value: string | undefined) {
  if (!value) return;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash) {
      return url.origin;
    }
  } catch { /* Invalid configuration is handled by the caller. */ }
}

export function appOrigin(env: Environment = process.env) {
  return httpsAppOrigin(env.APP_URL);
}

export function publishedAppOrigin(env: Environment = process.env) {
  const origin = appOrigin(env);
  if (!env.NEXT_PUBLIC_APP_URL) return origin;
  const publicOrigin = httpsAppOrigin(env.NEXT_PUBLIC_APP_URL);
  return origin && origin === publicOrigin ? origin : undefined;
}

export function mercadoPagoEndpoints(env: Environment = process.env) {
  const origin = appOrigin(env);
  if (!origin) return;
  const callback = new URL(mercadoPagoCallbackPath, origin).href;
  const webhook = new URL(mercadoPagoWebhookPath, origin).href;
  if (env.MP_REDIRECT_URI !== callback || (env.MP_WEBHOOK_URL && env.MP_WEBHOOK_URL !== webhook)) return;
  return { origin, callback, webhook };
}
