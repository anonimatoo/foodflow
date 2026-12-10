#!/usr/bin/env bash
set -euo pipefail
set +x
cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."

config=/root/.config/foodflow/homologacao.env
if [[ ! -r "$config" ]]; then
  printf '%s\n' 'Arquivo de configuração de homologação indisponível.' >&2
  exit 1
fi
set -a
source "$config"
set +a

export WRANGLER_SEND_METRICS=false
if [[ $# == 1 && $1 == --identidade ]]; then
  exec node --import tsx scripts/mercado-pago-verify.ts
fi

if [[ ${1:-} == --publicar ]]; then
  shift
  sha=${1:-}
  if [[ $# != 1 || ! "$sha" =~ ^[0-9a-f]{40}$ ||
        "$(git branch --show-current)" != feature/fundacao ||
        "$(git rev-parse HEAD)" != "$sha" ||
        -n "$(git status --porcelain)" ]]; then
    printf '%s\n' 'Publicação exige checkout limpo de feature/fundacao no SHA completo informado.' >&2
    exit 1
  fi
  remote=$(git ls-remote --exit-code https://github.com/anonimatoo/foodflow.git refs/heads/feature/fundacao)
  if [[ ${remote%%$'\t'*} != "$sha" ]]; then
    printf '%s\n' 'O SHA local diverge da ponta da branch oficial.' >&2
    exit 1
  fi
  export NEXT_PUBLIC_APP_URL=https://foodflow-pro-homologacao.csevolucao03.workers.dev
  node --input-type=module <<'NODE'
import { readFileSync } from "node:fs";
const config = JSON.parse(readFileSync("wrangler.homologacao.jsonc", "utf8"));
const flags = ["PIX", "CARD", "SPLIT", "SUBSCRIPTIONS"];
if (config.name !== "foodflow-pro-homologacao" || config.account_id !== "a51c79c36c1c24fcad2ec5ab3036bd3d" ||
    config.vars?.FOODFLOW_ENVIRONMENT !== "homologacao" || config.vars?.MP_ENVIRONMENT !== "sandbox" ||
    config.vars?.APP_URL !== process.env.NEXT_PUBLIC_APP_URL ||
    config.vars?.NEXT_PUBLIC_APP_URL !== process.env.NEXT_PUBLIC_APP_URL ||
    !flags.every((flag) => config.vars["MP_ENABLE_TEST_" + flag] === "false")) {
  console.error("Configuração de publicação diverge da homologação sandbox com flags desativadas.");
  process.exit(1);
}
NODE
  npm run build:worker
  if ! npx --no-install wrangler deploy --config wrangler.homologacao.jsonc --tag "$sha" >/dev/null 2>&1; then
    printf '%s\n' 'Wrangler não confirmou a publicação. Verifique a versão ativa antes de repetir.' >&2
    exit 1
  fi
fi
exec node scripts/verify-financial-homologation.mjs "$@"
