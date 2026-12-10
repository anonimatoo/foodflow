import Link from "next/link";
import { AuthShell } from "../../auth-shell";
import { AccountForm } from "../../forms";

export default function TeamRegistrationPage() {
  return <AuthShell signup>
    <h1>Crie sua conta de equipe</h1>
    <p>Depois do cadastro, compartilhe o código da sua conta com o proprietário do restaurante.</p>
    <AccountForm mode="team" />
    <p>Já tem conta? <Link href="/entrar">Entrar</Link>.</p>
  </AuthShell>;
}
