"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { kitchenTiming } from "@/lib/kitchen-timing";
import type { kitchenOrders } from "@/lib/kitchen";
import { advanceOrder } from "./actions";

type KitchenOrder = Awaited<ReturnType<typeof kitchenOrders>>[number];
const statuses = {
  confirmed: "Confirmado", preparing: "Em preparação", ready: "Pronto", out_for_delivery: "Saiu para entrega",
};
const clock = new Intl.DateTimeFormat("pt-BR", { timeStyle: "short", timeZone: "America/Sao_Paulo" });

export function KitchenBoard({ slug, orders, canPrint }: { slug: string; orders: KitchenOrder[]; canPrint: boolean }) {
  const router = useRouter();
  const [now, setNow] = useState(0);
  const audio = useRef<AudioContext | null>(null);
  const previous = useRef<Set<string>>(new Set());
  const [sound, setSound] = useState(false);
  const [prioritizeDelays, setPrioritizeDelays] = useState(false);
  useEffect(() => {
    const start = window.setTimeout(() => setNow(Date.now()), 0);
    const timer = window.setInterval(() => {
      if (!document.hidden) {
        setNow(Date.now());
        router.refresh();
      }
    }, 20_000);
    const refresh = () => { if (!document.hidden) router.refresh(); };
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  useEffect(() => {
    const current = new Set(orders.map((order) => order.id));
    if (sound && orders.some((order) => order.state === "confirmed" && !previous.current.has(order.id)) && audio.current?.state === "running") {
      const beep = audio.current.createOscillator();
      beep.frequency.value = 660;
      beep.connect(audio.current.destination);
      beep.start();
      beep.stop(audio.current.currentTime + .16);
    }
    previous.current = current;
  }, [orders, sound]);
  const tickets = orders.map((order) => ({
    order,
    ...kitchenTiming(order.createdAt, ["confirmed", "preparing"].includes(order.state) ? order.preparationMinutes : undefined, now),
  }));
  if (prioritizeDelays) tickets.sort((first, second) => second.overdueMinutes - first.overdueMinutes);
  const delayed = tickets.filter((ticket) => ticket.overdueMinutes > 0).length;
  return <>
    <div className="actions no-print">
      <button type="button" className="button secondary" aria-pressed={sound} onClick={async () => {
        try {
          if (!sound) {
            audio.current ??= new AudioContext();
            await audio.current.resume();
          }
          setSound(!sound);
        } catch { setSound(false); }
      }}>{sound ? "Silenciar alertas" : "Ativar alerta de novos pedidos"}</button>
      <button type="button" className="button secondary" onClick={() => router.refresh()}>Atualizar painel</button>
      <button type="button" className="button secondary" aria-pressed={prioritizeDelays}
        onClick={() => setPrioritizeDelays(!prioritizeDelays)}>Priorizar atrasados</button>
    </div>
    {orders.length > 0 && <p role="status">{delayed} {delayed === 1 ? "pedido em atraso" : "pedidos em atraso"}</p>}
    {orders.length === 0 ? <p>Nenhum pedido pago em operação.</p> : <ul className="menu-grid">
      {tickets.map(({ order, elapsedMinutes, overdueMinutes }) => <li key={order.id} className="panel kitchen-ticket">
        <h2>Pedido #{order.number}</h2>
        <p>{statuses[order.state as keyof typeof statuses]} · {order.modality === "delivery" ? "Entrega" : "Retirada"}</p>
        <p>Recebido às {clock.format(new Date(order.createdAt))}{now > 0 && ` · há ${elapsedMinutes} min`}</p>
        {order.deliveryAddress && <p>Entrega: {order.deliveryAddress}</p>}
        {order.preparationMinutes && <p>Meta de preparo: {order.preparationMinutes} min.</p>}
        {overdueMinutes > 0 && <p className="error">Atrasado há {overdueMinutes} min.</p>}
        <ul className="product-list">{order.items.map((item) => <li key={item.id}>
          <div><strong>{item.quantity} × {item.productName}</strong>{item.options.map(({ group, label }) => <p key={`${group}-${label}`}>{group}: {label}</p>)}{item.comboItems.map((name, index) => <p key={index}>Inclui: {name}</p>)}{item.notes && <p>{item.notes}</p>}</div>
        </li>)}</ul>
        <TicketActions slug={slug} order={order} canPrint={canPrint} />
      </li>)}
    </ul>}
  </>;
}

function TicketActions({ slug, order, canPrint }: { slug: string; order: KitchenOrder; canPrint: boolean }) {
  const [state, action, pending] = useActionState(advanceOrder.bind(null, slug), {});
  const next = order.state === "confirmed" ? "Iniciar preparo" : order.state === "preparing" ? "Marcar pronto"
    : order.state === "ready" && order.modality === "delivery" ? "Despachar entrega" : "Concluir pedido";
  return <form className="form no-print" action={action}>
    <input type="hidden" name="id" value={order.id} />
    <input type="hidden" name="from" value={order.state} />
    {state.message && <p role="status">{state.message}</p>}
    <div className="actions">
      <button className="button" disabled={pending}>{next}</button>
      {canPrint && <Link className="button secondary" href={`/painel/${slug}/cozinha/comanda/${order.id}`}>Imprimir comanda</Link>}
    </div>
  </form>;
}
