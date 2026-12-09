# Testes

Node.js 24 em ambiente Linux sem privilégios de root. Execute `npm run lint`, `npm run typecheck`, `npm test` e `npm run build`.

Instale Chromium com `npx playwright install chromium` e execute `npm run test:e2e`. Em um ambiente com Chromium instalado, defina `FOODFLOW_CHROMIUM_PATH` para usar o binário existente.

Vitest cobre validação de CNPJ, conversão monetária, transação de cadastro, credenciais, limite de login e isolamento. Playwright cobre cadastro, sessão, cardápio, carrinho, layout móvel e acesso cruzado ao painel. As suítes sobem PostgreSQL descartável com as migrações versionadas, mesmo quando há uma URL de banco configurada no ambiente.
