import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { restaurantAccess } from "@/lib/access";
import { restaurantSettings } from "@/lib/menu";
import { kitchenTicket, mayPrintKitchenTicket, ticketWidths } from "@/lib/print-tickets";
import { requireUser } from "@/lib/session";
import { PrintButton } from "@/app/print-button";
import { RestaurantBrand } from "@/app/restaurant-brand";

const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

export default async function KitchenTicketPage({ params, searchParams }: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ largura?: string | string[] }>;
}) {
  const { slug, id } = await params;
  const width = z.enum(ticketWidths).safeParse((await searchParams).largura ?? "80");
  if (!width.success || !z.uuid().safeParse(id).success) notFound();

  const access = await restaurantAccess(await requireUser(), slug);
  if (!access || !mayPrintKitchenTicket(access.role)) notFound();
  const ticket = await kitchenTicket(access.tenant.id, id, access.role);
  if (!ticket) notFound();
  const settings = await restaurantSettings(access.tenant.id);

  return <section className="print-document">
    <div className="actions no-print">
      <Link href={`/painel/${slug}/cozinha`}>Voltar à cozinha</Link>
      {ticketWidths.map((size) => <Link key={size} href={`?largura=${size}`}
        aria-current={width.data === size ? "true" : undefined}>{size} mm</Link>)}
      <PrintButton />
    </div>
    <article className={`thermal-ticket thermal-ticket-${width.data}`} aria-label={`Comanda de ${width.data} mm`}>
      <RestaurantBrand name={access.tenant.tradeName} settings={settings ? { ...settings, whatsapp: null } : undefined} />
      <p>{access.tenant.legalName}<br />CNPJ {access.tenant.cnpj.replace(/^(..)(...)(...)(....)(..)$/, "$1.$2.$3/$4-$5")}</p>
      <h1>Comanda #{ticket.number}</h1>
      <p>{date.format(ticket.createdAt)} · {ticket.modality === "delivery" ? "Entrega" : "Retirada"}</p>
      {ticket.address && <p>Entrega para {ticket.address}</p>}
      <ul>{ticket.items.map((item) => <li key={item.id}>
        <strong>{item.quantity} × {item.name}</strong>
        {item.options.map((option, index) => <div key={index}>{option.group}: {option.label}</div>)}
        {item.combo.map((name, index) => <div key={index}>Inclui: {name}</div>)}
        {item.notes && <div>{item.notes}</div>}
      </li>)}</ul>
      <p>Uso interno · Documento não fiscal</p>
    </article>
  </section>;
}
