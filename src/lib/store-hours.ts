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


const saoPauloDateTime = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const saoPauloOffset = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Sao_Paulo", timeZoneName: "longOffset",
});

export function promotionPickerValue(date: Date | undefined | null) {
  return date ? saoPauloDateTime.format(date).replace(" ", "T") : "";
}

export function promotionPickerIso(raw: FormDataEntryValue | undefined) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) return raw;
  const local = raw.length === 16 ? raw + ":00" : raw;
  const utc = new Date(local + "Z");
  if (Number.isNaN(utc.getTime())) return raw;
  // São Paulo's local day can differ from UTC. Use the offset at the candidate instant and round-trip.
  const offset = saoPauloOffset.formatToParts(utc).find((part) => part.type === "timeZoneName")?.value.slice(3);
  if (!offset) return raw;
  const candidate = new Date(local + offset);
  return !Number.isNaN(candidate.getTime()) && promotionPickerValue(candidate) === local ? local + offset : raw;
}
