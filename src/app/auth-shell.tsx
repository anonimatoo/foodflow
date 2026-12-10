import Link from "next/link";
import { CheckCircle2 } from "lucide-react";

export function AuthShell({ signup = false, children }: { signup?: boolean; children: React.ReactNode }) {
  return <div className="ultimate-auth">
    <aside className="ultimate-auth-art">
      <strong>FoodFlow Pro <span>X</span></strong>
      <ul>{["Acesso seguro", "Cardápio digital", "Múltiplos restaurantes", "Equipe e permissões"].map((label) =>
        <li key={label}><CheckCircle2 size={20} aria-hidden />{label}</li>)}</ul>
    </aside>
    <section className="panel auth">
      <nav aria-label="Acesso" className="auth-tabs">
        <Link aria-current={!signup ? "page" : undefined} href="/entrar">Entrar</Link>
        <Link aria-current={signup ? "page" : undefined} href="/cadastro">Cadastrar</Link>
      </nav>
      {children}
    </section>
  </div>;
}
