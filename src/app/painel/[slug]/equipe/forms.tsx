"use client";

import { useActionState } from "react";
import { saveTeam } from "./actions";
import { teamRoleLabels, teamRoles } from "@/lib/team-roles";

export function TeamForm({ slug, member }: { slug: string; member?: { userId: string; role: typeof teamRoles[number] } }) {
  const [state, action, pending] = useActionState(saveTeam.bind(null, slug), {});
  return <form action={action}>
    {member ? <input type="hidden" name="userId" value={member.userId} />
      : <label>Código da conta<input name="userId" required maxLength={36} autoComplete="off" /></label>}
    <label>Função<select name="role" defaultValue={member?.role ?? "attendant"}>
      {teamRoles.map((role) => <option key={role} value={role}>{teamRoleLabels[role]}</option>)}
    </select></label>
    <div className="actions">
      <button className="button" name="operation" value="save" disabled={pending}>{member ? "Salvar função" : "Adicionar à equipe"}</button>
      {member && <button className="button secondary" name="operation" value="remove" disabled={pending}>Remover acesso</button>}
    </div>
    {state.error && <p role="alert">{state.error}</p>}
    {state.message && <p role="status">{state.message}</p>}
  </form>;
}
