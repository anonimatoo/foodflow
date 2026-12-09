"use client";

import type { ComponentType } from "react";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { submitCardToken } from "../../checkout/actions";

type CardBrick = typeof import("@mercadopago/sdk-react").CardPayment;

export function TestCard({ orderId, keyValue, total, maxInstallments }: { orderId: string; keyValue: string; total: number; maxInstallments: number }) {
  const router = useRouter();
  const [widget, setWidget] = useState<CardBrick | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    import("@mercadopago/sdk-react")
      .then(({ CardPayment, initMercadoPago }) => {
        if (active) {
          initMercadoPago(keyValue, { locale: "pt-BR" });
          setWidget(() => CardPayment);
        }
      }).catch(() => { if (active) setMessage("Formulário de pagamento temporariamente indisponível."); });
    return () => { active = false; };
  }, [keyValue]);

  const Brick = widget as ComponentType<Parameters<CardBrick>[0]> | null;
  return <>
    <p>Use exclusivamente cartões e documentos de teste fornecidos pelo Mercado Pago.</p>
    {message && <p role="status">{message}</p>}
    {Brick && <Brick initialization={{ amount: total / 100 }} customization={{ paymentMethods: { maxInstallments, types: { included: ["credit_card", "debit_card"] } } }}
      onError={() => setMessage("O formulário de cartão de teste encontrou um erro.")}
      onSubmit={async (form) => {
        try {
          const result = await submitCardToken(orderId, {
            token: form.token, paymentMethodId: form.payment_method_id, issuerId: form.issuer_id || undefined,
            installments: form.installments, document: form.payer?.identification,
          });
          setMessage(result.error ?? "Transação consultada.");
          router.refresh();
        } catch {
          setMessage("Consulta temporariamente indisponível.");
        }
      }} />}
  </>;
}
