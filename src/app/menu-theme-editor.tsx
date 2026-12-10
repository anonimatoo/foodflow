"use client";

import { useActionState, useState, type CSSProperties } from "react";
import { defaultMenuTheme, menuPresets, menuThemeStyle, type MenuTheme } from "@/lib/menu-theme";
import { saveMenuTheme } from "./actions";

const fields = [
  ["layout", "Exibição", { grid: "Grade", list: "Lista" }],
  ["font", "Tipografia", { system: "Contemporânea", serif: "Serifada", rounded: "Arredondada" }],
  ["shape", "Bordas", { soft: "Suaves", square: "Retas", pill: "Arredondadas" }],
  ["header", "Cabeçalho", { banner: "Com banner", compact: "Compacto" }],
  ["cart", "Carrinho", { floating: "Flutuante", inline: "Ao fim do cardápio" }],
  ["mode", "Aparência", { light: "Clara", dark: "Escura" }],
] as const;

export function MenuThemeEditor({ slug, name, current, logo, banner }: {
  slug: string; name: string; current?: MenuTheme | null; logo?: string | null; banner?: string | null;
}) {
  const [theme, setTheme] = useState(current ?? defaultMenuTheme);
  const [state, action, pending] = useActionState(saveMenuTheme.bind(null, slug), {});
  return <section className="panel branding-panel"><h2>Personalização do cardápio</h2>
    <div className="theme-editor-grid">
      <form action={action} className="form">
        <label>Tema inicial<select defaultValue="" onChange={(event) => {
          const preset = menuPresets[Number(event.currentTarget.value)];
          if (event.currentTarget.value && preset) setTheme({ ...defaultMenuTheme, primary: preset[1],
            secondary: preset[2], background: preset[3], buttons: preset[1], mode: preset[4] ?? "light", font: preset[5] ?? "system" });
        }}><option value="">Escolha um estilo</option>{menuPresets.map(([label], index) => <option key={label} value={index}>{label}</option>)}</select></label>
        <fieldset className="promotion-fields theme-colors"><legend>Cores</legend>
          {([["primary", "Primária"], ["secondary", "Secundária"], ["background", "Fundo"], ["buttons", "Botões"]] as const)
            .map(([key, label]) => <label key={key}>{label}<input type="color" name={key} value={theme[key]} onChange={(event) =>
              setTheme((previous) => ({ ...previous, [key]: event.target.value }))} /></label>)}
        </fieldset>
        {fields.map(([key, label, options]) => <label key={key}>{label}<select name={key} value={theme[key]} onChange={(event) =>
          setTheme((previous) => ({ ...previous, [key]: event.target.value }))}>
          {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select></label>)}
        <label className="check-label"><input type="checkbox" name="highlights" checked={theme.highlights} onChange={(event) =>
          setTheme((previous) => ({ ...previous, highlights: event.target.checked }))} /> Exibir destaque e mais pedidos</label>
        <p>Logotipo e banner vêm da seção de identidade visual.</p>
        {state.error && <p className="error" role="alert">{state.error}</p>}
        {state.message && <p role="status">{state.message}</p>}
        <button className="button" disabled={pending}>Salvar tema</button>
      </form>
      <div aria-label="Prévia do tema" className="themed-menu theme-preview" data-layout={theme.layout} data-header={theme.header} style={menuThemeStyle(theme) as CSSProperties}>
        <p>Prévia do tema</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {banner && theme.header === "banner" && <img className="restaurant-banner" src={banner} alt="" referrerPolicy="no-referrer" />}
        <div className="restaurant-identity">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo && <img className="restaurant-logo" src={logo} alt="" referrerPolicy="no-referrer" />}
          <h3>{name}</h3>
        </div>
        <div className="menu-grid">{["Produto do catálogo", "Outra opção"].map((label) =>
          <article key={label} className="panel menu-item"><div>
            {theme.highlights && <span className="menu-tag">Em destaque</span>}
            <h4>{label}</h4><span className="button theme-sample">Adicionar</span>
          </div></article>)}</div>
      </div>
    </div>
  </section>;
}
