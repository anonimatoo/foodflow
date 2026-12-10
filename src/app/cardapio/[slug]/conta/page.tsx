import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { accountAddresses, accountFavorites, accountOrders } from "@/lib/consumer-data";
import { currentConsumer } from "@/lib/consumer-accounts";
import { shortAddress } from "@/lib/consumer-validation";
import { publicRestaurant } from "@/lib/menu";
import { formatPrice } from "@/lib/money";
import { AddressForm, DeleteAccount, ProfileForm, ReorderButton } from "./forms";
import { logoutConsumer, removeConsumerAddress, setConsumerFavorite } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { robots: { index: false, follow: false } };

const orderDate = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default async function ConsumerAccount({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const shop = await publicRestaurant(slug);
  if (!shop) notFound();
  const account = await currentConsumer(shop.id);
  if (!account) redirect(`/cardapio/${slug}/conta/acesso`);
  const [addresses, favorites, history] = await Promise.all([
    accountAddresses(shop.id, account.id), accountFavorites(shop.id, account.id), accountOrders(shop.id, account.id),
  ]);
  return <section className="consumer-account">
    <header className="module-intro"><p>{shop.tradeName}</p><h1>Minha conta</h1>
      <div className="actions"><Link href={`/cardapio/${slug}`}>Voltar ao cardápio</Link>
        <form action={logoutConsumer.bind(null, slug)}><button className="button secondary">Sair da conta de cliente</button></form></div>
    </header>
    <nav className="category-strip" aria-label="Seções da conta"><a href="#pedidos">Pedidos</a><a href="#favoritos">Favoritos</a><a href="#enderecos">Endereços</a><a href="#perfil">Perfil</a></nav>
    <section id="pedidos" className="panel"><h2>Meus pedidos</h2>
      {history.length ? <ul className="consumer-list">{history.map((order) => <li key={order.id}>
        <strong>Pedido #{order.number}</strong><span>{orderDate.format(order.date)}{order.total && ` · ${formatPrice(order.total)}`}</span>
        <Link href={`/pedido/${order.id}`}>Acompanhar pedido #{order.number}</Link>
        <ReorderButton slug={slug} orderId={order.id} />
      </li>)}</ul> : <p>Os pedidos feitos com esta conta aparecem aqui.</p>}
    </section>
    <section id="favoritos" className="panel"><h2>Favoritos</h2>
      {favorites.length ? <ul className="consumer-list">{favorites.map((product) => <li key={product.id}>
        <Link href={`/cardapio/${slug}#produto-${product.id}`}>{product.name}</Link>
        <form action={setConsumerFavorite.bind(null, slug, product.id, false)}><button className="button secondary">Remover favorito</button></form>
      </li>)}</ul> : <p>Marque seus produtos preferidos no cardápio.</p>}
    </section>
    <section id="enderecos" className="panel"><h2>Endereços salvos</h2>
      {addresses.map((address) => <details key={address.id}><summary>{address.label}</summary>
        <p>{shortAddress(address)}</p><AddressForm slug={slug} address={address} />
        <form action={removeConsumerAddress.bind(null, slug, address.id)}><button className="button secondary">Remover endereço</button></form>
      </details>)}
      {addresses.length < 8 && <details><summary>Adicionar endereço</summary><AddressForm slug={slug} /></details>}
    </section>
    <section id="perfil" className="panel"><h2>Meu perfil</h2><ProfileForm slug={slug} profile={account} /></section>
    <DeleteAccount slug={slug} />
  </section>;
}
