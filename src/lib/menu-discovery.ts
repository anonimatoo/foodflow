export type PurchasedPair = { first: string; second: string; support: number };

function normalized(value: string) {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();
}

export function menuSearch(query: string) {
  const words = normalized(query).split(/\s+/).filter(Boolean);
  return (fields: string[]) => {
    if (!words.length) return true;
    const text = normalized(fields.join(" "));
    return words.every((word) => text.includes(word));
  };
}

export function menuRecommendations<T extends { id: string; stock: number | null }>(
  products: T[], cartIds: string[], pairs: PurchasedPair[],
) {
  const inCart = new Set(cartIds);
  const scores = new Map<string, number>();
  for (const { first, second, support } of pairs) {
    const complement = inCart.has(first) ? second : inCart.has(second) ? first : undefined;
    if (complement && !inCart.has(complement)) scores.set(complement, Math.max(scores.get(complement) ?? 0, support));
  }
  return products.filter((product) => product.stock !== 0 && scores.has(product.id))
    .sort((a, b) => scores.get(b.id)! - scores.get(a.id)!).slice(0, 3);
}
