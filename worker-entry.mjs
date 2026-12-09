import openNext from "./.open-next/worker.js";

const worker = {
  fetch: openNext.fetch.bind(openNext),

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
