import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Utensils } from "lucide-react";
import "./style.css";
import { InstallApp } from "./install-app";

export const viewport: Viewport = { themeColor: "#17251f" };

export const metadata: Metadata = {
  title: { default: "FoodFlow Pro", template: "%s | FoodFlow Pro" },
  icons: { icon: "/foodflow-mark.svg" },
  description: "Seu WhatsApp vendendo. Sua cozinha produzindo.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>
    <a className="skip-content" href="#conteudo">Ir para o conteúdo</a>
    <header className="header"><div className="wrapper topbar">
      <Link className="brand" href="/"><span className="icon"><Utensils size={19} aria-hidden /></span>FoodFlow <strong>Pro</strong></Link>
      <Link href="/painel" className="nav-link">Painel</Link>
    </div></header>
    <InstallApp />
    <main className="wrapper" id="conteudo" tabIndex={-1}>{children}</main>
  </body></html>;
}
