import { z } from "zod";

const hex = z.string().regex(/^#[a-f\d]{6}$/i);
export const menuThemeInput = z.object({
  primary: hex, secondary: hex, background: hex, buttons: hex,
  font: z.enum(["system", "serif", "rounded"]),
  layout: z.enum(["grid", "list"]),
  shape: z.enum(["soft", "square", "pill"]),
  header: z.enum(["banner", "compact"]),
  cart: z.enum(["floating", "inline"]),
  mode: z.enum(["light", "dark"]),
  highlights: z.boolean(),
});
export type MenuTheme = z.infer<typeof menuThemeInput>;

export const defaultMenuTheme: MenuTheme = {
  primary: "#086647", secondary: "#dff3e9", background: "#f8fafc", buttons: "#086647",
  font: "system", layout: "grid", shape: "soft", header: "banner", cart: "floating", mode: "light", highlights: true,
};

export const menuPresets = [
  ["Burger Premium", "#963c24", "#f9e8d7", "#fff8f0"],
  ["Pizza Express", "#a52939", "#ffe6d9", "#fffbf4"],
  ["Gourmet Luxo", "#8a6929", "#383027", "#201b15", "dark", "serif"],
  ["Fresh Food", "#226140", "#daefda", "#f7fdf4"],
  ["Delivery Moderno", "#2548a1", "#e4ecff", "#f6f8ff"],
  ["Cafeteria", "#6e4735", "#efdfd0", "#fff9f4", "light", "serif"],
  ["Açaí Tropical", "#6e358e", "#efe4f8", "#fdf7ff"],
  ["Restaurante Executivo", "#234964", "#e0ebf1", "#f7fafb"],
  ["Japonês Premium", "#a73539", "#37262b", "#211c20", "dark", "serif"],
  ["Minimalista", "#30343b", "#ededed", "#ffffff"],
] as const;

function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map((part) => parseInt(part, 16) / 255)
    .map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722;
}

export const menuTextColor = (hex: string) => luminance(hex) > .179 ? "#000000" : "#ffffff";

export function menuThemeStyle(theme: MenuTheme) {
  const surface = theme.mode === "dark" ? "#202724" : "#ffffff";
  return {
    "--theme-bg": theme.background,
    "--theme-ink": menuTextColor(theme.background),
    "--theme-primary": theme.primary,
    "--theme-secondary": theme.secondary,
    "--theme-secondary-ink": menuTextColor(theme.secondary),
    "--theme-button": theme.buttons,
    "--theme-button-ink": menuTextColor(theme.buttons),
    "--theme-surface": surface,
    "--theme-surface-ink": menuTextColor(surface),
    "--theme-radius": { square: "3px", soft: "16px", pill: "28px" }[theme.shape],
    fontFamily: { system: "system-ui, sans-serif", serif: "Georgia, serif", rounded: "ui-rounded, system-ui, sans-serif" }[theme.font],
  };
}
