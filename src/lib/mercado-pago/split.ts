export function sandboxSplitEligible(sellerId: string, env: Readonly<Record<string, string | undefined>> = process.env) {
  return env.MP_ENVIRONMENT === "sandbox" && env.MP_ENABLE_TEST_SPLIT === "true" &&
    env.MP_TEST_SPLIT_SELLER_IDS?.split(",").map((value) => value.trim()).includes(sellerId) === true;
}

export function sandboxCommissionCents(sellerId: string, totalCents: number, env: Readonly<Record<string, string | undefined>> = process.env) {
  if (!sandboxSplitEligible(sellerId, env)) return 0;
  if (!/^\d{1,4}$/.test(env.MP_TEST_COMMISSION_BPS ?? "")) return 0;
  const bps = Number(env.MP_TEST_COMMISSION_BPS);
  if (bps <= 0 || bps >= 10000 || !Number.isSafeInteger(totalCents) || totalCents < 1) return 0;
  return Math.floor(totalCents / 10000) * bps + Math.floor((totalCents % 10000) * bps / 10000);
}
