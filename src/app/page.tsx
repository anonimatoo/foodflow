import Link from "next/link";
import Image from "next/image";
import { ArrowRight, BookOpen, ClipboardList, MessageCircle, PackageOpen, Palette, Sparkles } from "lucide-react";

const modules = [
  { title: "Cardápio digital", text: "Envie um link ou QR Code com seus produtos, preços e opções.", icon: BookOpen },
  { title: "Smart Import", text: "Revise produtos de planilhas, PDFs, fotografias e exportações antes de publicar.", icon: Sparkles },
  { title: "Theme Studio", text: "Personalize cores, tipografia, logo e banner da sua loja.", icon: Palette },
  { title: "WhatsApp", text: "Compartilhe seu cardápio e teste as respostas do assistente em um simulador.", icon: MessageCircle },
  { title: "Pedidos e cozinha", text: "Acompanhe pedidos e organize a preparação e a impressão.", icon: ClipboardList },
  { title: "Estoque e rentabilidade", text: "Acompanhe ingredientes e simule preços com os custos da sua operação.", icon: PackageOpen },
];

export default function Home() {
  return <div className="ultimate-landing">
    <nav aria-label="Institucional" className="landing-nav"><a href="#recursos">Recursos</a><a href="#demonstracao">Demonstração</a><Link href="/planos">Planos</Link><a href="#perguntas">Perguntas frequentes</a></nav>
    <section className="landing-hero">
      <div className="landing-copy">
        <h1>Seu restaurante vendendo mais. Sua operação trabalhando melhor.</h1>
        <p>Cardápio digital, pedidos, pagamentos, atendimento automatizado e gestão em uma única plataforma.</p>
        <div className="actions"><Link className="button" href="/cadastro">Começar agora <ArrowRight size={18} aria-hidden /></Link>
          <a className="button secondary" href="#demonstracao">Ver demonstração</a>
          <Link className="landing-account" href="/entrar">Acessar minha conta</Link></div>
      </div>
      <div className="landing-device" aria-hidden="true">
        <div className="landing-device-bar" />
        <Image src="/premium-kitchen.webp" width={750} height={415} alt="" priority unoptimized />
        <div><span>Cardápio de demonstração</span><strong>Hambúrguer artesanal</strong></div>
      </div>
    </section>
    <section id="recursos" className="landing-section"><h2>Do cardápio à cozinha</h2>
      <div className="landing-modules">{modules.map(({ title, text, icon: Icon }) =>
        <article key={title}><Icon aria-hidden /><h3>{title}</h3><p>{text}</p></article>)}</div>
    </section>
    <section id="demonstracao" className="landing-section landing-demo"><h2>Explore um cardápio de demonstração</h2>
      <details><summary>Lanches</summary><p>Hambúrguer artesanal · Pão brioche, queijo e salada.</p></details>
      <details><summary>Acompanhamentos</summary><p>Batatas crocantes · Porção para compartilhar.</p></details>
      <p>O Mercado Pago está em homologação sandbox. A conexão oficial do WhatsApp e a roteirização estão em desenvolvimento.</p>
    </section>
    <section className="landing-section landing-demo"><h2>Encontre o plano para sua operação</h2><Link className="button" href="/planos">Conhecer os planos</Link></section>
    <section id="perguntas" className="landing-section landing-demo"><h2>Perguntas frequentes</h2>
      <details><summary>Preciso instalar um aplicativo para compartilhar o cardápio?</summary><p>O cliente pode abrir o link ou ler o QR Code no navegador.</p></details>
      <details><summary>Posso importar meu cardápio atual?</summary><p>Sim. O Smart Import permite revisar os dados de arquivos compatíveis antes de cadastrar os produtos.</p></details>
    </section>
    <footer className="landing-footer"><strong>FoodFlow Pro</strong><span>Seu restaurante vende. O FoodFlow cuida do resto.</span><Link href="/privacidade">Privacidade</Link><Link href="/termos">Termos de uso</Link><Link href="/entrar">Acessar minha conta</Link></footer>
  </div>;
}
