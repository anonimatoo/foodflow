import Link from "next/link";
import { ArrowRight, BookOpen, Store } from "lucide-react";

export default function Home() {
  return <div className="hero">
    <div className="hero-main">
      <span className="icon"><Store size={22} aria-hidden /></span>
      <h1>Seu WhatsApp vendendo.<br />Sua cozinha produzindo.</h1>
      <p className="intro">Cadastre seu restaurante, organize seus produtos e compartilhe seu cardápio digital com os clientes.</p>
      <div className="actions">
        <Link className="button" href="/cadastro">Cadastrar restaurante <ArrowRight size={18} aria-hidden /></Link>
        <Link className="button secondary" href="/entrar">Acessar minha conta</Link>
        <Link className="button secondary" href="/planos">Ver planos</Link>
      </div>
    </div>
    <div className="hero-side"><BookOpen size={36} aria-hidden /><h2>Cardápio digital</h2><p>Um link público para seus clientes consultarem produtos, fotos e preços.</p></div>
  </div>;
}
