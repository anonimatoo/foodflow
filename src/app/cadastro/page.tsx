import Link from "next/link";
import { AuthShell } from "../auth-shell";
import { AccountForm } from "../forms";

export default function RegistrationPage() {
  return <AuthShell signup><h1>Cadastre seu restaurante</h1><p>Crie a conta do proprietário e o endereço público do cardápio.</p><AccountForm mode="restaurant" /><p>Vai trabalhar em um restaurante cadastrado? <Link href="/cadastro/equipe">Crie uma conta de equipe</Link>.</p><p>Já tem conta? <Link href="/entrar">Entrar</Link>.</p></AuthShell>;
}
