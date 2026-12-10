import { cache } from "react";
import { restaurantAccess } from "@/lib/access";
import { requireUser } from "@/lib/session";

export const workspaceAccess = cache(async (slug: string) => restaurantAccess(await requireUser(), slug));
