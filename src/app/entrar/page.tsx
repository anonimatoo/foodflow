import Link from "next/link";
import { AccountForm } from "../forms";

export default function LoginPage() {
  return <section className="panel auth"><h1>Entrar</h1><AccountForm /><p>Primeiro acesso? <Link href="/cadastro">Cadastre seu restaurante</Link> ou <Link href="/cadastro/equipe">crie uma conta de equipe</Link>.</p></section>;
}
