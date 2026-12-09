"use server";

import { quoteCart } from "@/lib/checkout";
import { publicRestaurant } from "@/lib/menu";

export async function reviewCart(slug: string, items: unknown) {
  const restaurant = await publicRestaurant(slug);
  if (!restaurant) return { error: "Cardápio indisponível." } as const;
  return quoteCart(restaurant.id, items);
}
