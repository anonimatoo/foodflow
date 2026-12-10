# Homologação Neon

Projeto informado pelo proprietário: **foodflow**, AWS US East 2, banco **neondb**. A branch padrão informada é **production**. Os hosts informados inicialmente pertencem a ela e suas credenciais não devem ser usadas nesta homologação.

## Credenciais e branch

1. No [Console Neon](https://console.neon.tech), abra **foodflow**, copie o ID em **Settings → General** e confirme o plano e as cotas em faturamento. Crie uma chave com acesso ao projeto em **API Keys** e configure `NEON_API_KEY` no gerenciador de segredos do Codex. Opcionalmente, configure `NEON_PROJECT_ID` para selecionar esse projeto de forma explícita. Use o CLI oficial `npx neon@latest login --keyring` caso prefira autenticação interativa com chaveiro disponível. O comando de inspeção do repositório usa a variável `NEON_API_KEY`.
2. Execute `npm run neon:inspect`. A rotina localiza o projeto e confirma que o endpoint originalmente informado pertence à branch padrão. Ela imprime IDs e hosts diretos sem imprimir URLs de conexão. Caso `homologacao` ainda não exista, confirme no painel o plano **Free**, a cota e a opção **Schema only**. A partir de um ambiente com essa opção disponível, configure `NEON_FREE_PLAN_CONFIRMED=true` e execute `npm run neon:inspect -- --create-branch`. Esse comando solicita uma branch sem copiar os registros da produção. Se o painel exigir upgrade, interrompa a criação e confirme as alternativas disponíveis no plano atual.
3. Em **Branches → homologacao → Connect**, selecione **neondb**. Copie a URL com **Connection pooling** habilitado para `DATABASE_URL`, e a URL direta com pooling desativado para `DATABASE_MIGRATION_URL`. Configure as duas apenas no gerenciador de segredos. Configure também `NEON_HOMOLOGATION_HOST` com o host direto dessa branch. Quando o acesso administrativo não estiver disponível, esse host deve ser conferido diretamente no painel, fora das URLs copiadas. Host e credenciais podem ser atualizados separadamente.
4. Execute `npm run db:connect`. O comando exige URLs do mesmo endpoint e banco, autenticação SCRAM-SHA-256-PLUS e TLS com verificação de hostname. Em seguida, execute `npm run db:migrate` e `npm run db:verify`. Se a branch herdou tabelas do aplicativo sem o journal Drizzle, use um banco vazio dentro da própria homologação ou prepare um baseline revisado. A ferramenta bloqueia o endpoint de produção informado, identifica o destino de homologação e não faz limpeza destrutiva.
5. Separe os papéis ao passar da validação inicial para a homologação contínua. Use o proprietário do banco apenas para migrações. Crie um papel de aplicativo com direitos de leitura e operações necessárias nas tabelas do FoodFlow e use suas credenciais na conexão pooled e no Hyperdrive. Teste o acesso do aplicativo antes de rotacionar a credencial anterior. Para rotação, injete as URLs novas no Codex e atualize a origem Hyperdrive, reinicie os processos e repita as verificações. Mantenha os valores fora de arquivos, comandos com argumentos de senha e logs.

A tentativa inicial do Codex na porta 5432 dos dois hosts fornecidos foi recusada antes do TLS. Sem conexão TCP e segredos, a validação remota precisa de um executor com acesso autorizado ao PostgreSQL. O teste local exercita TLS e SCRAM-PLUS com um banco descartável. A verificação do Worker testa separadamente o acesso via Hyperdrive.

## Serviços Neon

| Serviço | Avaliação para o FoodFlow |
|---|---|
| PostgreSQL | Base oficial. O Free publica 1 GB por projeto, 20 GB na conta, 100 CU-horas por projeto, 5 GB de transferência pública e janela de restauração de até 6 horas. Confirme os limites aplicáveis à conta no painel. |
| Object Storage | S3 compatível, 5 GB por projeto no Free, objetos por branch e sem CDN própria. Há adaptador opcional de homologação para fotos públicas, validado localmente sem conexão real. |
| Managed Better Auth | Usa o schema `neon_auth` e anuncia até 60 mil MAU por projeto Free. O aplicativo mantém as sessões e os vínculos de usuários existentes. |
| Functions | Tem franquia Free própria, de 10 Capacity-Hours ativas, 400 em espera e 1 milhão de invocações por projeto. O Worker e o cron financeiro atendem ao desenho atual. |
| Data API | Compatível com PostgREST e sem cobrança separada. A exposição direta dependeria de JWT, GRANTs e RLS devidamente homologados. As consultas de clientes e pedidos continuam no backend. |
| AI Gateway | Exige créditos pré-pagos a partir de US$ 5. O atendimento do FoodFlow funciona de forma determinística. |
| Realtime | Gratuito durante o beta, sem RLS nessa fase. Ativar habilita replicação lógica no projeto e reinicia os computes de todas as branches. O KDS mantém atualização periódica que pausa em abas ocultas. |

- [Planos e preços Neon](https://neon.com/docs/introduction/plans)
- [Autenticação do CLI](https://neon.com/docs/cli/login)
- [Branches schema-only](https://neon.com/docs/guides/branching-schema-only)
- [Object Storage](https://neon.com/docs/storage/overview)
- [Realtime](https://neon.com/docs/realtime/overview)
- [Data API](https://neon.com/docs/data-api/overview)

## Conectividade quando o Codex não alcançar a porta 5432

O workflow possui um diagnóstico remoto somente de conexão. No GitHub, configure o ambiente protegido `homologacao` com `DATABASE_URL`, `DATABASE_MIGRATION_URL` e, quando aplicável, `NEON_API_KEY`. Use `NEON_HOMOLOGATION_HOST` independente, conferido no painel. A variável de repositório `FOODFLOW_VERIFY_NEON=true` habilita o job para PRs do mesmo repositório destinados a `homologacao`. O job não executa migrações. Só habilite após confirmar o escopo dos segredos e os controles do ambiente. No runtime Vercel, basta a conexão pooled de aplicativo e o host direto de referência para o bloqueio de destino.

A biblioteca HTTP oficial do Neon pode atender consultas avulsas sem conexão TCP do executor. O fluxo atual exige transações interativas e locks; por isso a Vercel usa o driver Node com channel binding e o diagnóstico remoto mantém TLS. A compatibilidade local não confirma conectividade efetiva com o projeto Neon.
