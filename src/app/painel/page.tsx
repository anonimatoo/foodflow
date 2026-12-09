import { eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/lib/db";
import { memberships, tenants } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { isPlatformAdmin } from "@/lib/platform-admin";
import { logout } from "../actions";

export default async function Restaurants() {
  const userId = await requireUser();
  const restaurants = await db().select({ slug: tenants.slug, name: tenants.tradeName })
    .from(memberships).innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(eq(memberships.userId, userId));

  return <section className="panel"><div className="heading"><h1>Meus restaurantes</h1>
    <form action={logout}><button className="button secondary">Sair</button></form></div>
    {isPlatformAdmin(userId) && <Link className="button secondary" href="/admin">Administração FoodFlow Pro</Link>}
    {restaurants.length ? <ul className="restaurant-list">{restaurants.map((item) =>
      <li key={item.slug}><Link href={`/painel/${item.slug}`}>{item.name}</Link></li>)}</ul> : <p>Sua conta ainda não possui restaurantes vinculados.</p>}
    <label>Código para entrar em uma equipe<input readOnly value={userId} /></label>
  </section>;
}
