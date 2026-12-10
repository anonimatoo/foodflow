import Link from "next/link";
import { AuthShell } from "../auth-shell";
import { AccountForm } from "../forms";

export default function LoginPage() {
  return <AuthShell><h1>Entrar</h1><AccountForm /><p>Primeiro acesso? <Link href="/cadastro">Cadastre seu restaurante</Link> ou <Link href="/cadastro/equipe">crie uma conta de equipe</Link>.</p></AuthShell>;
}
