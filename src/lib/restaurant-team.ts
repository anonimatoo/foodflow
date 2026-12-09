import { and, eq, ne } from "drizzle-orm";
import { db } from "./db";
import { financialAudit, memberships, tenants, users } from "./schema";
import type { teamRoles } from "./team-roles";

type Change =
  | { operation: "save"; userId: string; role: typeof teamRoles[number] }
  | { operation: "remove"; userId: string };

export async function updateRestaurantTeam(actorId: string, slug: string, change: Change) {
  return db().transaction(async (tx) => {
    const [owner] = await tx.select({ tenantId: memberships.tenantId }).from(memberships)
      .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
      .where(and(eq(tenants.slug, slug), eq(memberships.userId, actorId), eq(memberships.role, "owner")))
      .for("update", { of: memberships });
    if (!owner) return "forbidden";
    const { tenantId } = owner;

    if (change.operation === "remove") {
      const [removed] = await tx.delete(memberships).where(and(eq(memberships.tenantId, tenantId),
        eq(memberships.userId, change.userId), ne(memberships.role, "owner"))).returning({ userId: memberships.userId });
      if (!removed) return "unavailable";
      await tx.insert(financialAudit).values({ tenantId, actorId, action: "access.team_removed", reference: removed.userId });
      return "saved";
    }

    const [user] = await tx.select({ id: users.id }).from(users).where(eq(users.id, change.userId));
    if (!user) return "unavailable";
    const [saved] = await tx.insert(memberships).values({ tenantId, userId: user.id, role: change.role })
      .onConflictDoUpdate({
        target: [memberships.tenantId, memberships.userId],
        set: { role: change.role },
        setWhere: and(ne(memberships.role, "owner"), ne(memberships.role, change.role)),
      }).returning({ userId: memberships.userId });
    if (!saved) {
      const [current] = await tx.select({ role: memberships.role }).from(memberships)
        .where(and(eq(memberships.tenantId, tenantId), eq(memberships.userId, user.id)));
      return current?.role === change.role ? "unchanged" : "unavailable";
    }
    await tx.insert(financialAudit).values({ tenantId, actorId, action: "access.team_role." + change.role, reference: saved.userId });
    return "saved";
  });
}
