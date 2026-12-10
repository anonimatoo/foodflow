import { z } from "zod";

export type OptionGroup = { name: string; kind: "choice" | "addon"; choices: { label: string; surchargeCents: number }[] };
export type OptionSelection = { group: string; label: string; surchargeCents: number };
export const selectedOptions = z.array(z.object({
  group: z.string().min(1).max(50),
  label: z.string().min(1).max(65),
})).max(30).optional();

export function resolveOptions(groups: OptionGroup[], selections: z.output<typeof selectedOptions>): OptionSelection[] | null {
  const input = selections ?? [];
  const result: OptionSelection[] = [];
  for (const group of groups) {
    const choices = input.filter((option) => option.group === group.name);
    if (group.kind === "choice" && choices.length !== 1) return null;
    if (new Set(choices.map((choice) => choice.label)).size !== choices.length) return null;
    for (const choice of choices) {
      const match = group.choices.find((option) => option.label === choice.label);
      if (!match) return null;
      result.push({ group: group.name, ...match });
    }
  }
  return result.length === input.length ? result : null;
}
