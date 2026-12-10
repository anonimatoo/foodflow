import { checkoutTermsVersion } from "@/lib/checkout-policies";

export default function Terms() {
  return <section className="panel auth">
    <h1>Termos do checkout de teste</h1>
    <p>Versão {checkoutTermsVersion}. Este ambiente é destinado à homologação do FoodFlow Pro. Use contas, endereços e dados de teste. O Pix emitido serve à validação técnica e não constitui uma compra comercial nem garante entrega ou retirada.</p>
    <p>O checkout registra valores e itens informados pelo cardápio e apresenta o estado conhecido da transação. Em caso de dúvida, consulte o responsável pela homologação do estabelecimento.</p>
  </section>;
}
