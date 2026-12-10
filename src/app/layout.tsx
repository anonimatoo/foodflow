import type { Metadata, Viewport } from "next";
import Link from "next/link";
import Image from "next/image";
import "./style.css";
import "./ultimate.css";
import { InstallApp } from "./install-app";

export const viewport: Viewport = { themeColor: "#1B132B" };

export const metadata: Metadata = {
  title: { default: "FoodFlow Pro", template: "%s | FoodFlow Pro" },
  icons: { icon: "/foodflow-mark.svg" },
  description: "Seu restaurante vende. O FoodFlow cuida do resto.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="pt-BR"><body>
    <a className="skip-content" href="#conteudo">Ir para o conteúdo</a>
    <header className="header"><div className="wrapper topbar">
      <Link className="brand" href="/"><Image src="/foodflow-mark.svg" alt="" width={34} height={34} /><span>FoodFlow Pro <strong>X</strong></span></Link>
      <Link href="/painel" className="nav-link">Painel</Link>
    </div></header>
    <InstallApp />
    <main className="wrapper" id="conteudo" tabIndex={-1}>{children}</main>
  </body></html>;
}
