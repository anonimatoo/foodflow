import { formatPrice } from "@/lib/money";
import type { tenantSettings } from "@/lib/schema";
import { storeOpen, weekdays } from "@/lib/store-hours";

export function StoreService({ settings }: { settings?: typeof tenantSettings.$inferSelect }) {
  if (!settings) return null;
  const open = storeOpen(settings.serviceHours);
  return <div className="store-service">
    {open !== null && settings.serviceHours && <p>
      <strong>{open ? "Aberto agora" : "Fechado agora"}</strong> · {settings.serviceHours.days.map((day) => weekdays[day]).join(", ")} · {settings.serviceHours.opening}–{settings.serviceHours.closing} (Brasília)
    </p>}
    <p>{settings.preparationMinutes !== null && <span>Preparo estimado: {settings.preparationMinutes} min · </span>}
      {settings.deliveryFeeCents === null ? "Retirada" : `Entrega por ${formatPrice(settings.deliveryFeeCents)}`}
      {settings.minimumCents > 0 && ` · Pedido mínimo de ${formatPrice(settings.minimumCents)}`}
    </p>
  </div>;
}
