import { execFile } from "node:child_process";
import { createConnection, isIPv4 } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

function ascii(value) {
  return String(value ?? "").normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\x20-\x7E]/g, " ").trim();
}

export function escposTicket(job, cut = false) {
  const { ticket, width, sector } = job;
  if (![58, 80].includes(width)) throw new Error("Largura inválida.");
  const columns = width === 58 ? 32 : 48;
  const lines = [ascii(sector), `COMANDA #${ascii(ticket.number)}`, "-".repeat(columns)];
  for (const item of ticket.items) {
    lines.push(`${ascii(item.quantity)} x ${ascii(item.name)}`);
    for (const option of item.options) lines.push(`  ${ascii(option.group)}: ${ascii(option.label)}`);
    for (const combo of item.combo) lines.push(`  Inclui: ${ascii(combo)}`);
    if (item.notes) lines.push(`  Obs: ${ascii(item.notes)}`);
  }
  lines.push("-".repeat(columns), "DOCUMENTO NAO FISCAL");
  const payload = lines.flatMap((line) => line.match(new RegExp(`.{1,${columns}}`, "g")) ?? [""]).join("\n");
  return Buffer.concat([Buffer.from([0x1b, 0x40]), Buffer.from(payload + "\n\n\n", "ascii"),
    cut ? Buffer.from([0x1d, 0x56, 0x00]) : Buffer.alloc(0)]);
}

function privateAddress(host) {
  if (!isIPv4(host)) return false;
  const [first, second] = host.split(".").map(Number);
  return first === 10 || (first === 172 && second >= 16 && second <= 31) || (first === 192 && second === 168);
}

function sendTcp(host, port, bytes) {
  return new Promise((done) => {
    let connected = false;
    const socket = createConnection({ host, port });
    socket.setTimeout(6_000);
    socket.once("connect", () => {
      connected = true;
      socket.end(bytes, () => {
        done("sent");
        socket.destroy();
      });
    });
    socket.once("timeout", () => {
      done(connected ? "uncertain" : "offline");
      socket.destroy();
    });
    socket.once("error", () => done(connected ? "uncertain" : "offline"));
  });
}

function sendCups(queue, bytes) {
  return new Promise((done) => {
    const process = execFile("lp", ["-d", queue, "-o", "raw"], { timeout: 10_000 }, (error) => {
      done(error ? error.code === "ENOENT" ? "offline" : "uncertain" : "sent");
    });
    process.stdin?.once("error", () => {});
    process.stdin?.end(bytes);
  });
}

function target(env) {
  const host = env.FOODFLOW_PRINT_TCP_HOST;
  const queue = env.FOODFLOW_PRINT_CUPS_QUEUE;
  if (Boolean(host) === Boolean(queue)) throw new Error("Configure uma impressora de rede ou uma fila CUPS.");
  if (host) {
    const port = Number(env.FOODFLOW_PRINT_TCP_PORT ?? 9100);
    if (!privateAddress(host) || !Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Informe IPv4 privado e porta válida.");
    return (bytes) => sendTcp(host, port, bytes);
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(queue)) throw new Error("Nome da fila CUPS inválido.");
  return (bytes) => sendCups(queue, bytes);
}

async function run() {
  const print = target(process.env);
  const testWidth = process.argv.find((arg) => arg.startsWith("--test="))?.split("=")[1];
  const cut = process.env.FOODFLOW_PRINT_CUT === "true";
  if (testWidth) {
    const result = await print(escposTicket({ width: Number(testWidth), sector: "Teste", ticket: { number: 0,
      items: [{ quantity: 1, name: "FoodFlow", options: [], combo: [] }] } }, cut));
    console.log(`Teste de envio: ${result}. Confira a saída física.`);
    if (result !== "sent") process.exitCode = 1;
    return;
  }

  const token = process.env.FOODFLOW_PRINT_TOKEN;
  const origin = new URL(process.env.FOODFLOW_PRINT_ORIGIN ?? "");
  if (!/^[a-f0-9]{64}$/.test(token ?? "") || origin.protocol !== "https:" || origin.username || origin.password ||
      origin.pathname !== "/" || origin.search || origin.hash) throw new Error("Informe a origem HTTPS do FoodFlow e a chave do agente.");
  const request = (action, data) => fetch(new URL(`/api/print-agent?action=${action}`, origin), {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8_000),
    headers: { Authorization: `Bearer ${token}`, ...(data && { "Content-Type": "application/json" }) },
    body: data ? JSON.stringify(data) : undefined,
  });
  console.log("Agente iniciado.");
  for (;;) {
    try {
      const response = await request("claim");
      if (response.status === 401) throw new Error("unauthorized");
      if (response.status === 200) {
        const job = await response.json();
        const result = await print(escposTicket(job, cut));
        const receipt = await request("finish", { id: job.id, lease: job.lease, result });
        console.log(receipt.ok ? `Envio registrado: ${result}.` : "Retorno não confirmado. Revise o histórico antes de reimprimir.");
      } else if (response.status !== 204) {
        console.error("Fila temporariamente indisponível.");
      }
    } catch (error) {
      if (error instanceof Error && error.message === "unauthorized") throw new Error("A chave foi rejeitada ou revogada.");
      console.error("Falha de comunicação com a fila. O agente tentará novamente.");
    }
    await delay(30_000);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  try { await run(); } catch (error) {
    console.error(error instanceof Error && error.message !== "Invalid URL" ? error.message : "Configure a origem HTTPS.");
    process.exitCode = 1;
  }
}
