import { and, eq } from "drizzle-orm";
import { db } from "./db";
import { memberships, tenants } from "./schema";

export async function restaurantAccess(userId: string, slug: string) {
  const [access] = await db()
    .select({ tenant: tenants, role: memberships.role })
    .from(memberships)
    .innerJoin(tenants, eq(tenants.id, memberships.tenantId))
    .where(and(eq(memberships.userId, userId), eq(tenants.slug, slug)));
  return access;
}

export function mayEditMenu(role: typeof memberships.$inferSelect.role) {
  return role === "owner" || role === "manager";
}
