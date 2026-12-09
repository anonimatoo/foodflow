const localTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Sao_Paulo", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});
export const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const calendarDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function storeOpen(hours: { days: number[]; opening: string; closing: string } | null | undefined, now = new Date()) {
  if (!hours) return null;
  const parts = localTime.formatToParts(now);
  const day = calendarDays.indexOf(parts.find((part) => part.type === "weekday")?.value ?? "");
  const time = `${parts.find((part) => part.type === "hour")?.value}:${parts.find((part) => part.type === "minute")?.value}`;
  if (hours.opening < hours.closing) return hours.days.includes(day) && time >= hours.opening && time < hours.closing;
  return (hours.days.includes(day) && time >= hours.opening) ||
    (hours.days.includes((day + 6) % 7) && time < hours.closing);
}
