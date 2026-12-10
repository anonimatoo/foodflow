"use client";

import Link from "next/link";
import { useActionState } from "react";
import { loginConsumer, registerConsumer, resetConsumer } from "../actions";

export function ConsumerAccessForm({ slug, mode }: { slug: string; mode: "login" | "register" | "recover" }) {
  const action = { login: loginConsumer, register: registerConsumer, recover: resetConsumer }[mode];
  const [state, submit, pending] = useActionState(action.bind(null, slug), {});
  const base = `/cardapio/${slug}/conta`;
  if (state.recoveryCode) return <section className="panel auth consumer-access">
    <h1>Guarde seu código de recuperação</h1>
    <p>Salve este código em um gerenciador de senhas. Ele é mostrado somente nesta etapa e permite trocar sua senha uma vez.</p>
    <label>Código de recuperação<input readOnly value={state.recoveryCode} /></label>
    <Link className="button" href={base}>Abrir minha conta</Link>
  </section>;
  return <section className="panel auth consumer-access">
    <h1>{mode === "register" ? "Criar conta de cliente" : mode === "recover" ? "Recuperar minha conta" : "Entrar na minha conta"}</h1>
    <form action={submit} className="form">
      {mode === "register" && <>
        <label>Nome<input name="name" autoComplete="name" maxLength={100} required /></label>
        <label>Telefone opcional<input name="phone" autoComplete="tel" maxLength={24} type="tel" /></label>
      </>}
      <label>E-mail<input name="email" autoComplete="email" type="email" required maxLength={254} /></label>
      {mode === "recover" && <label>Código de recuperação<input name="recoveryCode" autoComplete="off" spellCheck={false} maxLength={64} required /></label>}
      <label>{mode === "recover" ? "Nova senha" : "Senha"}
        <input name="password" autoComplete={mode === "login" ? "current-password" : "new-password"}
          type="password" minLength={12} maxLength={128} required /></label>
      {mode === "register" && <p>Escolha uma senha com pelo menos 12 caracteres e consulte a <Link href="/privacidade">política de privacidade</Link>.</p>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <button className="button" disabled={pending}>{pending ? "Aguarde…" : mode === "register" ? "Cadastrar" : mode === "recover" ? "Redefinir senha" : "Entrar"}</button>
    </form>
    <div className="actions">
      {mode !== "login" && <Link href={base + "/acesso"}>Já tenho conta</Link>}
      {mode !== "register" && <Link href={base + "/acesso?modo=cadastro"}>Criar conta</Link>}
      {mode !== "recover" && <Link href={base + "/acesso?modo=recuperar"}>Recuperar senha</Link>}
      <Link href={`/cardapio/${slug}`}>Voltar ao cardápio</Link>
    </div>
  </section>;
}
