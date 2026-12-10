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
exec node scripts/verify-financial-homologation.mjs "$@"
