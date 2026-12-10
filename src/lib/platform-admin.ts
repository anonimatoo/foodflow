import { z } from "zod";

export function isPlatformAdmin(userId: string) {
  return z.uuid().safeParse(userId).success &&
    process.env.FOODFLOW_PLATFORM_ADMIN_IDS?.split(",").some((id) => id.trim() === userId) === true;
}
