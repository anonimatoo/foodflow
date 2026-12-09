import { asc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { restaurantAccess } from "@/lib/access";
import { db } from "@/lib/db";
import { memberships, users } from "@/lib/schema";
import { requireUser } from "@/lib/session";
import { teamRoleLabels } from "@/lib/team-roles";
import { TeamForm } from "./forms";

export default async function TeamPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const access = await restaurantAccess(await requireUser(), slug);
  if (access?.role !== "owner") notFound();
  const members = await db().select({ email: users.email, userId: users.id, role: memberships.role })
    .from(memberships).innerJoin(users, eq(users.id, memberships.userId))
    .where(eq(memberships.tenantId, access.tenant.id)).orderBy(asc(users.email));

  return <section className="menu">
    <div className="heading"><h1>Equipe de {access.tenant.tradeName}</h1><Link href={`/painel/${slug}`}>Voltar ao painel</Link></div>
    <section className="panel"><h2>Adicionar pessoa</h2>
      <p>Peça à pessoa o código exibido na seção “Meus restaurantes” da conta dela.</p>
      <TeamForm slug={slug} />
    </section>
    <ul className="menu-grid">{members.map(({ role, userId, email }) => <li className="panel" key={userId}>
      <h2>{email}</h2>
      {role === "owner" ? <p>{teamRoleLabels.owner}</p> : <TeamForm slug={slug} member={{ userId, role }} />}
    </li>)}</ul>
  </section>;
}
