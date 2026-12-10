#!/usr/bin/env bash
set -euo pipefail
set +x
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
trap 'printf "Publicação interrompida na etapa: %s (linha %s).\n" "$stage" "$LINENO" >&2' ERR

stage="checkout"
sha=${1:-}
official=https://github.com/anonimatoo/foodflow.git
if [[ $# != 1 || ! "$sha" =~ ^[0-9a-f]{40}$ || -n "$(git status --porcelain)" ]]; then
  printf '%s\n' 'Informe o SHA completo e use um checkout limpo.' >&2
  exit 1
fi
remote=$(git ls-remote --exit-code "$official" refs/heads/feature/fundacao)
if [[ ${remote%%$'\t'*} != "$sha" ]]; then
  printf '%s\n' 'O SHA informado não é a ponta oficial de feature/fundacao.' >&2
  exit 1
fi
git switch feature/fundacao
if [[ "$(git rev-parse HEAD)" != "$sha" ]]; then
  git fetch --no-tags "$official" refs/heads/feature/fundacao
  [[ "$(git rev-parse FETCH_HEAD)" == "$sha" ]]
  git merge --ff-only "$sha"
fi
[[ "$(git rev-parse HEAD)" == "$sha" ]]
git merge-base --is-ancestor d6f141a9bc20ef57c25bf6e48628594d03965127 "$sha"

stage="dependências"
node -e 'if (process.versions.node.split(".")[0] !== "24") { console.error("Use o Node.js 24."); process.exit(1); }'
if ! node --input-type=module >/dev/null 2>&1 <<'NODE' || ! npm ls --depth=0 --omit=optional >/dev/null 2>&1; then
import { readFileSync } from "node:fs";
const expected = JSON.parse(readFileSync("package-lock.json", "utf8")).packages;
const installed = JSON.parse(readFileSync("node_modules/.package-lock.json", "utf8")).packages;
if (Object.entries(expected).some(([name, wanted]) => {
  if (!name) return false;
  const actual = installed[name];
  return actual ? actual.version !== wanted.version || actual.integrity !== wanted.integrity :
    !wanted.optional && !wanted.devOptional && !wanted.peer;
})) process.exit(1);
NODE
  npm ci
fi

stage="configuração protegida"
config=/root/.config/foodflow/homologacao.env
if [[ ! -r "$config" ]]; then
  printf '%s\n' 'O arquivo de configuração protegido está indisponível.' >&2
  exit 1
fi
set -a
source "$config"
set +a
export WRANGLER_SEND_METRICS=false
stage="verificação e publicação de homologação"
node --import tsx scripts/publish-smart-import.ts "$sha"
