export function kitchenTiming(createdAt: string, preparationMinutes: number | undefined, now: number) {
  const arrival = Date.parse(createdAt);
  if (!Number.isFinite(arrival)) return { elapsedMinutes: 0, overdueMinutes: 0 };
  const elapsedMinutes = Math.max(0, Math.floor((now - arrival) / 60_000));
  const overdueMinutes = preparationMinutes ? Math.max(0, elapsedMinutes - preparationMinutes) : 0;
  return { elapsedMinutes, overdueMinutes };
}
