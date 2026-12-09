# Testes

Node.js 24 em ambiente Linux sem privilégios de root. Execute `npm run lint`, `npm run typecheck`, `npm test` e `npm run build`.

Instale Chromium com `npx playwright install chromium` e execute `npm run test:e2e`. Em um ambiente com Chromium instalado, defina `FOODFLOW_CHROMIUM_PATH` para usar o binário existente.

Vitest cobre validação de CNPJ, conversão monetária, transação de cadastro, credenciais, limite de login e isolamento. Playwright cobre cadastro, sessão, cardápio, carrinho, layout móvel e acesso cruzado ao painel. As suítes sobem PostgreSQL descartável com as migrações versionadas, mesmo quando há uma URL de banco configurada no ambiente.

A suíte de integração cobre isolamento de categorias e produtos, estoque, promoções, pedidos concorrentes, rejeição de evidência inconsistente, assinatura do webhook, baixa de estoque idempotente e liberação da cozinha. Use fixtures e banco descartável. A aprovação local não confirma credenciais, APIs comerciais, Cloudinary ou infraestrutura real.

Execute `npm run build:worker` e `npm run test:worker` para validar o pacote OpenNext e o binding local. O smoke test usa um ID fictício e cria o banco no próprio processo de teste.
