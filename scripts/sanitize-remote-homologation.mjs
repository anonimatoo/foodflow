import { appendFileSync, readFileSync, writeFileSync } from "node:fs";

const [round, exitCode, input] = process.argv.slice(2);
const titles = [
  "cadastro, sessão e isolamento entre restaurantes fictícios",
  "catálogo, responsividade e checkout sem pagamento",
  "equipe e acesso de cozinha",
  "estoque, CSV, ficha e custos",
];
const statuses = new Set(["passed", "failed", "timedOut", "skipped", "interrupted"]);
const scenarios = new Map();
const mutationPattern = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z) · Mutação de homologação retornou HTTP ([45]\d{2})\.(?: Ray ([0-9a-f]{16,32}-[A-Z]{3})\.)?(?: Requisição ([0-9a-f-]{36})\.)?$/;

function mutationFailures(output) {
  return (output ?? []).flatMap(({ text }) => {
    const match = typeof text === "string" && mutationPattern.exec(text.trim());
    if (!match) return [];
    const [, timestamp, status, ray, requestId] = match;
    return [{ timestamp, status: Number(status), ray, requestId }];
  });
}

function collect(suites) {
  for (const suite of suites ?? []) {
    for (const spec of suite.specs ?? []) {
      if (!titles.includes(spec.title)) continue;
      scenarios.set(spec.title, (scenarios.get(spec.title) ?? []).concat((spec.tests ?? []).flatMap((test) => (test.results ?? []).map((result) => ({
        status: statuses.has(result.status) ? result.status : "desconhecido",
        durationMs: Number.isSafeInteger(result.duration) && result.duration >= 0 ? result.duration : undefined,
        mutationFailures: mutationFailures(result.stdout),
      })))));
    }
    collect(suite.suites);
  }
}

try {
  collect(JSON.parse(readFileSync(input, "utf8")).suites);
} catch {
  // Installation failures or an interrupted Playwright process may produce no report.
}

const results = { round: Number(round), exitCode: Number(exitCode), scenarios: titles.map((title) =>
  ({ title, executions: scenarios.get(title) ?? [] })) };
const markdown = [
  `### Rodada ${results.round} · código ${results.exitCode}`,
  "",
  "| Cenário | Resultado |",
  "| --- | --- |",
  ...results.scenarios.map(({ title, executions }) => `| ${title} | ${executions.map(({ status, durationMs }) =>
    `${status}${durationMs === undefined ? "" : ` (${durationMs} ms)`}`).join(", ") || "sem evidência"} |`),
  "",
].join("\n");
writeFileSync(`homologation-results/rodada-${results.round}.json`, JSON.stringify(results, null, 2) + "\n");
console.log(markdown);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown + "\n");
if (results.exitCode !== 0 || results.scenarios.some(({ executions }) =>
  executions.length !== 1 || executions[0].status !== "passed")) process.exitCode = 1;
