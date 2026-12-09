import type { Metadata } from "next";
import Link from "next/link";
import { Utensils } from "lucide-react";
import "./style.css";

export const metadata: Metadata = {
  title: { default: "FoodFlow Pro", template: "%s | FoodFlow Pro" },
  description: "Seu WhatsApp vendendo. Sua cozinha produzindo.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>
    <header className="header"><div className="wrapper topbar">
      <Link className="brand" href="/"><span className="icon"><Utensils size={19} aria-hidden /></span>FoodFlow <strong>Pro</strong></Link>
      <Link href="/painel" className="nav-link">Painel</Link>
    </div></header>
    <main className="wrapper">{children}</main>
  </body></html>;
}
