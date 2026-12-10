import openNext from "./.open-next/worker.js";

const worker = {
  async fetch(request, env, ctx) {
    const audit = env.FOODFLOW_ENVIRONMENT === "homologacao" && env.FOODFLOW_RUNTIME_AUDIT === "true";
    const panel = audit && request.method === "POST" && /^\/painel(?:\/|$)/.test(new URL(request.url).pathname);
    if (!panel) return openNext.fetch(request, env, ctx);

    const requestId = crypto.randomUUID();
    const started = performance.now();
    const headers = new Headers(request.headers);
    headers.set("x-foodflow-request-id", requestId);
    let status;
    try {
      const response = await openNext.fetch(new Request(request, { headers }), env, ctx);
      status = response.status;
      const responseHeaders = new Headers(response.headers);
      responseHeaders.set("x-foodflow-request-id", requestId);
      return new Response(response.body, { status, statusText: response.statusText, headers: responseHeaders });
    } finally {
      console.info(JSON.stringify({ event: "foodflow.request", requestId, status,
        durationMs: Math.round(performance.now() - started) }));
    }
  },

  scheduled(_event, env, ctx) {
    const secret = env.FOODFLOW_FINANCE_JOB_SECRET;
    if (!secret || env.MP_ENVIRONMENT !== "sandbox") return;

    const request = new Request("https://foodflow.internal/api/internal/finance", {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
    });
    ctx.waitUntil(openNext.fetch(request, env, ctx).then((response) => {
      if (!response.ok) console.error("O lote financeiro de sandbox não foi concluído.");
      return response.body?.cancel();
    }));
  },
};
export default worker;
