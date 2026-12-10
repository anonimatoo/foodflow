import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { orders, printDevices, printJobs } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { PrintDeviceForm } from "./forms";

const stateLabels = {
  pending: "Na fila", leased: "Em processamento", sent: "Enviado à impressora",
  uncertain: "Envio incerto. Confira a impressora antes de reimprimir.", failed: "Envio falhou",
};
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function PrintCenter({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const tenantId = access.tenant.id;
  const [devices, jobs] = await Promise.all([
    db().select({ id: printDevices.id, name: printDevices.name, sector: printDevices.sector, width: printDevices.width,
      active: printDevices.active, automatic: printDevices.automatic, lastSeenAt: printDevices.lastSeenAt })
      .from(printDevices).where(eq(printDevices.tenantId, tenantId)).orderBy(printDevices.name),
    db().select({ id: printJobs.id, orderId: printJobs.orderId, number: orders.number, deviceId: printJobs.deviceId, status: printJobs.status,
      attempts: printJobs.attempts, at: printJobs.createdAt, leaseUntil: printJobs.leaseUntil, device: printDevices.name, active: printDevices.active })
      .from(printJobs).innerJoin(orders, and(eq(orders.tenantId, printJobs.tenantId), eq(orders.id, printJobs.orderId)))
      .innerJoin(printDevices, and(eq(printDevices.tenantId, printJobs.tenantId), eq(printDevices.id, printJobs.deviceId)))
      .where(eq(printJobs.tenantId, tenantId)).orderBy(desc(printJobs.createdAt)).limit(50),
  ]);
  return <section className="menu">
    <div className="heading"><h1>Central de impressão</h1><Link href={`/painel/${slug}`}>Voltar ao painel</Link></div>
    <section className="panel"><h2>Registrar impressora</h2><PrintDeviceForm slug={slug} operation="pair" /></section>
    <section className="panel"><h2>Impressoras e setores</h2>
      {!devices.length && <p>Nenhuma impressora registrada.</p>}
      <ul>{devices.map((device) => <li key={device.id}>
        <strong>{device.name}</strong> · {device.sector} · {device.width} mm
        <p>{device.active ? device.automatic ? "Automática" : "Sob demanda" : "Revogada"} · {device.lastSeenAt ? "Último contato " + date.format(device.lastSeenAt) : "Aguardando o agente"}</p>
        {device.active && <PrintDeviceForm slug={slug} operation="revoke" deviceId={device.id} />}
      </li>)}</ul>
    </section>
    <section className="panel"><h2>Últimas impressões</h2>
      {!jobs.length && <p>Nenhum envio registrado.</p>}
      <ul>{jobs.map((job) => {
        const status = job.status === "leased" && job.leaseUntil && job.leaseUntil <= new Date() ? "uncertain" : job.status;
        return <li key={job.id}>
          <strong>Pedido #{job.number} · {job.device}</strong>
          <p>{date.format(job.at)} · {stateLabels[status]} · Tentativas {job.attempts}</p>
          {job.active && ["sent", "failed", "uncertain"].includes(status) && <PrintDeviceForm slug={slug} operation="reprint"
            deviceId={job.deviceId} orderId={job.orderId} requestKey={randomUUID()} />}
        </li>;
      })}</ul>
    </section>
  </section>;
}
