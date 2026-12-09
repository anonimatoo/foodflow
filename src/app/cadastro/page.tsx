import Link from "next/link";
import { AccountForm } from "../forms";

export default function RegistrationPage() {
  return <section className="panel auth"><h1>Cadastre seu restaurante</h1><p>Crie a conta do proprietário e o endereço público do cardápio.</p><AccountForm signup /><p>Já tem conta? <Link href="/entrar">Entrar</Link>.</p></section>;
}
