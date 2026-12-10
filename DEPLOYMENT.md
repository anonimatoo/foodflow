# Implantação

O GitHub usa `main` para código de produção, `homologacao` para validação e branches `feature/*` para desenvolvimento. O CI roda sem publicar serviços.

Cloudflare Workers Free é a primeira opção para homologação. Consulte [Homologação na Vercel](VERCEL.md) para a alternativa futura.

## Preflight de custo zero

A documentação consultada apresenta Neon Free com até 100 projetos, até 10 branches por projeto, 100 CU-horas por mês por projeto e 5 GB de transferência pública conforme as condições da oferta. O Hyperdrive no Workers Free publica 100 mil consultas diárias. Consulte os limites de armazenamento do Neon, as regras de recuperação, CPU e tamanho do Worker antes de disponibilizar a aplicação. O GitHub Actions em runners padrão para repositórios públicos tem uso gratuito. Verifique métricas reais e possíveis mudanças de franquia. Nenhum plano foi contratado.

- [Planos Neon](https://neon.com/docs/introduction/plans)
- [Preços de Hyperdrive](https://developers.cloudflare.com/hyperdrive/platform/pricing/)
- [Limites de Workers](https://developers.cloudflare.com/workers/platform/limits/)
- [Cobrança do GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)

## Build e Workers

`npm run build` gera o build Next.js. `npm run build:worker` usa OpenNext com o `wrangler.jsonc` versionado. `npm run test:worker` usa Workerd local, PostgreSQL descartável e Hyperdrive local. Esse procedimento valida o adaptador e a leitura de banco sem criar recursos remotos.

Para homologação remota autorizada:

1. Abra o projeto Neon gratuito e confirme a capacidade disponível. Em **Branches**, selecione ou crie uma branch exclusiva de homologação. Em **Connect**, selecione essa branch e o papel com as permissões adequadas. Configure a URL direta protegida para migrações e a URL pooled para o aplicativo Node, caso esse runtime seja usado.
2. Aplique as migrações somente na branch de homologação. Confira o guia de [Banco de dados](DATABASE.md) e faça uma leitura de prova.
3. No Cloudflare, associe Hyperdrive à conexão **direta** da branch Neon e configure seu identificador como binding `NEON_HYPERDRIVE` nesse Worker. Use `nodejs_compat` e o runtime OpenNext. Cada requisição encerra seus sockets PostgreSQL ao terminar. A configuração versionada vem sem ID e com endereços públicos desativados.
4. Configure os segredos remotamente e o endereço HTTPS de homologação. Mantenha logs de URLs sensíveis e parâmetros de OAuth desativados. Confira termos do provedor e custo antes de habilitar um endereço público. Configure o sandbox conforme [Mercado Pago](MERCADO-PAGO.md) se autorizado.
5. Valide a aplicação usando dados de teste e, depois, decida a publicação separadamente.

- [Node-postgres no Hyperdrive](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/)
- [OpenNext para Cloudflare](https://opennext.js.org/cloudflare)

A verificação local do pacote Worker mede o tamanho com `wrangler deploy --dry-run`, sem envio de código. O limite publicado é de 64 MiB sem compressão. O Workers Free publica 100 mil requisições diárias e 10 ms de CPU por requisição HTTP. Meça também cadastro, login, montagem de checkout e webhook no ambiente remoto antes de escolher a infraestrutura. Build e execução local não medem a CPU faturada pela conta remota.

## Autenticação Cloudflare e GitHub

Disponibilize `CLOUDFLARE_ACCOUNT_ID` e `CLOUDFLARE_API_TOKEN` no executor. Use o token limitado à conta autorizada, com leitura da conta e acesso a Workers Scripts e Hyperdrive. Execute `npm run cloudflare:preflight` e `npx wrangler whoami`. O preflight consulta a validade do token e a leitura dos recursos. Confirme o plano e os escopos de escrita no painel antes de publicar. Nunca grave o token no Worker.

Um HTTP 403 com “Resource not accessible by integration” ao criar o ambiente GitHub indica que a credencial da integração não pode executar a operação. A implantação manual autorizada com o gerenciador de segredos continua disponível. As permissões e a visibilidade do GitHub não precisam ser modificadas para esse caminho.

## Verificação remota e cron

O procedimento do projeto foodflow e os comandos do Codex estão em [Homologação Neon](NEON.md). Para Hyperdrive, use **Workers & Pages → Hyperdrive → Create configuration** e as credenciais **diretas** de homologação. Em seguida, configure `NEON_HYPERDRIVE` no Worker. O pooling remoto é do Hyperdrive. Cada requisição usa somente um pool local curto de sockets e o encerra ao terminar. Para estados financeiros, deixe o cache de consultas do Hyperdrive desabilitado.

O painel de TLS do Hyperdrive pode usar `verify-full` com a cadeia de confiança correspondente ao Neon. A verificação de channel binding do driver aplica-se às conexões PostgreSQL diretas e pooled. O Worker não consegue atestar do lado do aplicativo como o Hyperdrive negociou SCRAM com a origem. Se a política da conta exigir essa atestação, obtenha confirmação do provedor antes de liberar o endpoint.

Depois de recuperar a configuração remota, use o shell do Codex com `CLOUDFLARE_HOMOLOGATION_URL` (origem HTTPS) e `FOODFLOW_HOMOLOGATION_CHECK_SECRET`, e rode `npm run cloudflare:verify`. No Worker configure `FOODFLOW_ENVIRONMENT=homologacao` e o mesmo segredo. O verificador só apresenta os endereços públicos após validar a página inicial e o diagnóstico autenticado. Forneça também APP_URL, NEXT_PUBLIC_APP_URL, MP_REDIRECT_URI e, se já definido, MP_WEBHOOK_URL com a mesma origem de homologação para obter as URLs do Mercado Pago. Nenhum segredo ou metadado do banco é impresso.

Em uma implantação autorizada, configure um Cron Trigger de homologação, por exemplo `*/10 * * * *`, e `FOODFLOW_FINANCE_JOB_SECRET`. O wrapper repassa a execução ao endpoint interno autenticado em lotes. Essa etapa é independente do build e não ativa integrações financeiras sem os segredos e flags de sandbox.

- [Conectar Hyperdrive ao Neon](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-database-providers/neon/)
- [TLS no Hyperdrive](https://developers.cloudflare.com/hyperdrive/configuration/tls-ssl-certificates-for-hyperdrive/)

## Diagnóstico central e execução autorizada

No Codex Cloud, os segredos ficam no Vault e precisam estar vinculados ao executor da tarefa como variáveis de runtime. Vínculos a outro ambiente ou segredos do GitHub Actions não são automaticamente fornecidos ao shell atual. O CI padrão executa testes com PostgreSQL local e fixtures. Somente o job opcional de homologação consulta as referências protegidas de seu próprio ambiente GitHub.

- **Formato e disponibilidade:** `npm run homologacao:diagnostico`.
- **Provas de leitura:** `npm run homologacao:diagnostico -- --remote`. A saída lista somente nomes e estados. Consulte `npm run cloudflare:preflight` e `npx wrangler whoami` para complementar a verificação de leitura. Confirme o plano e os escopos de escrita antes de criar o Worker ou Hyperdrive.
- **Neon:** o endpoint solicitado recentemente corresponde ao identificador conhecido de produção. Não use esse endpoint na homologação. Obtenha as URLs direta e pooled somente depois de confirmar a branch `homologacao` pela API Neon. Os comandos remotos de migração exigem TLS e channel binding. A configuração Hyperdrive associa a origem direta da mesma branch.
- **Execução alternativa:** em um terminal autorizado, injete as variáveis pelo gerenciador local do proprietário e use a mesma sequência de diagnóstico, validação de branch, migração e implantação. Com Node.js 24, variáveis podem ser carregadas por `node --env-file=/caminho/privado --import tsx scripts/homologation-diagnostics.ts --remote`. Mantenha o arquivo fora do repositório e com acesso restrito. Os comandos npm e Wrangler precisam receber as mesmas variáveis no ambiente do processo. O HTTP 403 do GitHub para administração do ambiente não impede a implantação manual autorizada.
- **Separação:** token Cloudflare, API Key do Neon e URL direta de migração são do executor. O Worker recebe o binding Hyperdrive e os segredos do próprio runtime. As credenciais Mercado Pago de produção ficam fora de homologação. As origens e URLs de callback só são preenchidas após confirmação da implantação HTTPS. O código usa `FOODFLOW_ENVIRONMENT`. As sessões atuais são persistidas no PostgreSQL e não usam `AUTH_SECRET`.

### Rotação de credenciais

1. Gere e teste uma nova credencial Cloudflare no diagnóstico de leitura e confirme escopos no painel. Atualize o Vault antes de planejar a revogação da anterior. Use a mesma sequência para a API Key Neon.
2. Ao rotacionar a senha Neon, atualize em conjunto as conexões direta e pooled e a origem do Hyperdrive. Valide com TLS, channel binding e metadados da branch. Use as credenciais de produção somente no ambiente autorizado para elas.
3. No Mercado Pago sandbox, atualize token, Client Secret e segredo do webhook de forma coordenada com a configuração da aplicação. Confirme OAuth, atualização de tokens e webhook assinado após a troca.
4. Para a chave de criptografia, siga o procedimento com `TOKEN_ENCRYPTION_PREVIOUS_KEY` no [guia Mercado Pago](MERCADO-PAGO.md). Conserve leitura com a chave anterior até que a atualização das conexões seja verificada. As sessões no banco não dependem dessa chave.

### Conferência do histórico Neon

O Project ID informado é `tiny-paper-73490748`. O endpoint direto novo é candidato até `npm run neon:inspect` confirmar sua associação à branch `homologacao`. O comando consulta metadados públicos da estrutura da conta sem imprimir a chave. Depois da confirmação, vincule as conexões direta e pooled da branch e execute `npm run db:connect`.

O verificador compara a ordem, os timestamps e os hashes das migrações aplicadas com o journal local. Uma branch com tabelas e sem histórico válido bloqueia a aplicação de migrações. A correção exige inspecionar a estrutura real e comparar o schema com a revisão esperada antes de qualquer registro de baseline. O diagnóstico jamais cria um baseline nem sobrescreve dados.

## Publicar no Worker de homologação existente

Use o terminal Kali já autenticado, com acesso ao projeto Neon `tiny-paper-73490748` e à conta Cloudflare autorizada. O Worker `foodflow-pro-homologacao` e o Hyperdrive `foodflow-homologacao-db` já existem. Preserve o ID do binding, cache desativado, limite de 20 conexões e TLS. A configuração explícita está em `wrangler.homologacao.jsonc`. A URL atual do Worker é `https://foodflow-pro-homologacao.csevolucao03.workers.dev`.

1. Injete `NEON_API_KEY`, `DATABASE_URL`, `DATABASE_MIGRATION_URL` e uma senha hex nova de 64 caracteres em `FOODFLOW_RUNTIME_DB_PASSWORD` no terminal autorizado. Execute `npm run db:runtime-role`. O comando valida a branch `br-shiny-thunder-bd95q170` e o endpoint oficial antes de criar `foodflow_homolog_runtime`, aplica apenas as permissões necessárias e testa TLS e channel binding. Se o papel já existir, valide o acesso e preserve a senha.
2. No painel Cloudflare, abra o Hyperdrive existente `bf4392be130b4262beee90bb5dd3aabd`. Atualize somente usuário e senha da origem para o papel restrito. Preserve host direto, porta, banco, configuração TLS, cache e limite. Confira a configuração antes de publicar. O Worker recusa uma conexão Hyperdrive com outro usuário quando executado com a configuração explícita de homologação.
3. Em **Mercado Pago Developers → Webhooks → Modo de teste**, obtenha a assinatura oficial associada ao webhook da aplicação e substitua o valor protegido de `MP_WEBHOOK_SECRET`. Não derive o segredo localmente. O webhook exige 64 caracteres hexadecimais. A confirmação de formato não comprova a assinatura de um evento entregue.
4. No terminal autorizado, disponibilize os cinco segredos abaixo e execute `npm run worker:homologacao:segredos` para validar e `npm run worker:homologacao:segredos -- --apply` para gravar. O comando atualiza somente esses nomes na API Cloudflare e mostra o estado de cada atualização. Preserve `TOKEN_ENCRYPTION_KEY` se já houver dados criptografados.

   | Local | Variáveis |
   | --- | --- |
   | Executor | `CLOUDFLARE_API_TOKEN`, `NEON_API_KEY`, `DATABASE_URL`, `DATABASE_MIGRATION_URL`, `FOODFLOW_RUNTIME_DB_PASSWORD` |
   | Worker | `FOODFLOW_HOMOLOGATION_CHECK_SECRET`, `MP_TEST_ACCESS_TOKEN`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`, `TOKEN_ENCRYPTION_KEY` |

5. Gere o build e verifique o pacote antes de publicar. Em homologação, use o mesmo valor de origem pública no build e no Worker. A configuração declara sandbox e inicia com Pix, cartão, split e assinaturas desativados. Nenhuma configuração de produção é usada.

   ```sh
   export NEXT_PUBLIC_APP_URL=https://foodflow-pro-homologacao.csevolucao03.workers.dev
   npm run build:worker
   npm run worker:homologacao:dry-run
   npx --no-install wrangler deploy --config wrangler.homologacao.jsonc
   ```

6. No terminal autorizado, execute `npm run cloudflare:verify` com `CLOUDFLARE_HOMOLOGATION_URL` e o segredo de diagnóstico. O verificador exige a página FoodFlow, o binding funcional, o schema e o papel restrito. Valide cadastro, sessão e isolamento com dois restaurantes de teste. Configure o callback e o webhook no sandbox e habilite Pix/cartão de teste somente após confirmar o OAuth, o segredo e os dados do sandbox. Envie um evento de teste assinado para verificar a entrega. As rotas constam na configuração versionada. Não ative eventos ou contas de produção.

O Workers Free publica 100 mil requisições diárias, 10 ms de CPU por requisição HTTP e 128 MB de memória por isolate. Verifique métricas da conta após o deploy. O tamanho do pacote em dry-run não verifica CPU ou memória reais.

### Diagnosticar o papel sem alterar o Neon

No Kali, mantenha as variáveis protegidas já configuradas e, no checkout atualizado, execute:

```sh
git pull --ff-only origin feature/fundacao
npm run db:runtime-role:check
```

O diagnóstico usa a branch confirmada, consulta atributos efetivos do executor e do papel em uma transação somente leitura, compara os privilégios com o arquivo de concessões e tenta autenticar separadamente com `FOODFLOW_RUNTIME_DB_PASSWORD`. Ele apresenta a etapa e o SQLSTATE, quando disponível, sem imprimir a senha ou strings de conexão. Uma falha após o COMMIT pode deixar o papel criado. Se ele já existir, o provisionamento apenas verifica seu estado e tenta autenticar. Nenhum dos comandos redefine senhas ou altera os privilégios de um papel existente.

Se o diagnóstico informar que o papel está ausente e que o executor pode criar papéis e conceder todos os privilégios, execute:

```sh
npm run db:runtime-role
npm run db:runtime-role:check
```

Se a etapa `CREATE ROLE` devolver `42501`, confira as permissões do executor no Neon. Se a etapa `GRANT` falhar, confira a lista de privilégios sem autoridade de concessão e o schema existente. Se o papel já existir e a autenticação devolver `28P01`, confirme no gerenciador se a senha usada é a do papel existente. Em caso de dúvida, mantenha o Hyperdrive atual e compartilhe apenas o relatório redigido.

#### XX000 após CREATE ROLE no Neon

O PostgreSQL local aceita um verificador SCRAM pré-calculado. Para criar papéis no Neon via SQL, forneça a senha original. A documentação do Neon informa que o serviço rejeita verificadores SCRAM ou MD5 fornecidos pelo cliente. No código público, a extensão encaminha alterações de papéis ao plano de controle durante o evento anterior ao COMMIT. Isso explica por que uma incompatibilidade pode aparecer somente ao confirmar a transação. O SQLSTATE `XX000` isolado também pode representar outras falhas, inclusive no serviço de controle.

O provisionamento atualizado usa a mesma senha protegida já configurada, solicita que o PostgreSQL armazene um verificador SCRAM e preserva TLS e SCRAM-SHA-256-PLUS na autenticação. Execute o comando com o arquivo e o terminal de segredos protegidos, sem depuração que registre o texto das consultas. Se o COMMIT falhar, o script abre uma nova sessão somente leitura para inspecionar a existência e o estado do papel. O diagnóstico imprime mensagens reconhecidas e sanitizadas, sem imprimir o texto bruto do servidor, seus detalhes ou as consultas SQL. O estado observado após a falha não deve ser tratado como prova de rollback.

A API e o Console do Neon concedem `neon_superuser` aos papéis criados por esses canais. O comando SQL é o caminho escolhido para criar o papel com os privilégios mínimos. A CLI anuncia perfis predefinidos de leitura/escrita, mas não usamos esses perfis porque o runtime exige a matriz específica do arquivo de concessões.

- [Gerenciamento de papéis e formato de senha no Neon](https://neon.com/docs/manage/roles#manage-roles-with-sql)
- [Encaminhamento de DDL no código público do Neon](https://github.com/neondatabase/neon/blob/main/pgxn/neon/neon_ddl_handler.c)
- [Issue Neon #12986 sobre XX000 no COMMIT após envio de verificador](https://github.com/neondatabase/neon/issues/12986)

### Investigar HTTP 503 do Worker publicado

O diagnóstico autenticado verifica contexto OpenNext, binding, driver, conexão, identidade do papel, consulta Drizzle, schema, permissões e encerramento do pool. Um resultado 503 mantém a primeira falha e, se ocorrer, também a falha de limpeza. A página inicial estática pode funcionar mesmo quando o cardápio dinâmico ou o banco falham. O teste Workerd local usa PostgreSQL local e simula o binding. Ele não passa pelo serviço Hyperdrive remoto nem mede CPU ou memória da conta.

A conexão por Hyperdrive usa a URL do binding no driver `pg`, seguindo a configuração oficial. TLS e SCRAM-SHA-256-PLUS da conexão direta Neon continuam sendo verificados separadamente. Não altere a configuração TLS da origem nem os privilégios para tentar resolver um 503 genérico.

No Kali, com os segredos já configurados e o checkout do PR:

```sh
git fetch origin
git switch feature/fundacao
git pull --ff-only origin feature/fundacao
export NEXT_PUBLIC_APP_URL=https://foodflow-pro-homologacao.csevolucao03.workers.dev
export CLOUDFLARE_HOMOLOGATION_URL="$NEXT_PUBLIC_APP_URL"
npm run build:worker
npm run worker:homologacao:dry-run
npx --no-install wrangler deploy --config wrangler.homologacao.jsonc
```

Abra um segundo terminal para os eventos sanitizados e mantenha o fluxo ativo durante a verificação. A expressão abaixo descarta os metadados da requisição e as mensagens que não pertencem à sonda.

```sh
npx --no-install wrangler tail --config wrangler.homologacao.jsonc --format json |
  jq -c --unbuffered '.logs[]?.message[]? | strings | fromjson? | select(.event == "foodflow.homologacao") | {event, failure, cleanupFailure}'
```

No primeiro terminal, execute:

```sh
npm run cloudflare:verify
```

Em caso de 503, preserve apenas o JSON por etapas. Um erro em `binding` ocorre antes de negociar uma conexão. `28P01` aponta para autenticação recusada. `HYPERDRIVE_POOL_ACQUIRE` identifica uma falha do Hyperdrive ao obter uma conexão de origem. Falhas nas etapas `schema` e `permissões` pressupõem que a consulta de prova funcionou. Um 503 sem JSON pode indicar uma versão anterior ou uma falha fora da sonda. Use a telemetria do Worker e do Hyperdrive para distinguir encerramento por limite de CPU, erro de rede e falha da origem.

- [Driver pg com Hyperdrive](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/postgres-drivers-and-libraries/node-postgres/)
- [Diagnóstico oficial de erros Hyperdrive](https://developers.cloudflare.com/hyperdrive/observability/troubleshooting/)
- [Limites dos Workers](https://developers.cloudflare.com/workers/platform/limits/)
- [Issue OpenNext #1322 sobre falha de proxy com pg](https://github.com/opennextjs/opennextjs-cloudflare/issues/1322). O relato utilizou uma versão anterior. O mantenedor indica correção a partir de 1.20.15 e a versão do projeto é 1.20.20. A sonda reconhece a mensagem como `WORKER_PROXY_CONNECTION_FAILED`, sem assumir a mesma causa.

### ROLE_MISMATCH antes e depois da conexão

Na versão `703b032`, `ROLE_MISMATCH` em `binding` era causado pela comparação do usuário da URL intermediária com o papel da origem. A validação agora aceita as credenciais intermediárias do binding oficial, mantendo o protocolo e o formato exigidos. O pool de cada requisição verifica `current_user`, `session_user`, atributos do papel e permissões na própria conexão PostgreSQL antes de entregá-la ao aplicativo. `FOODFLOW_REQUIRE_RESTRICTED_DB_ROLE=true` continua no Worker de homologação.

Na versão corrigida, um `ROLE_MISMATCH` em `usuário` indica que a identidade efetiva ou de sessão diverge na origem. `ROLE_PRIVILEGES_EXCESSIVE` indica atributos, associação a outros papéis ou permissão de DDL incompatíveis. `PERMISSIONS_MISSING` indica que as concessões operacionais verificadas ou a proteção da auditoria não correspondem ao esperado.

O teste unitário modela uma URL com usuário intermediário distinto e um cliente que retorna a identidade efetiva da origem. No Workerd local, o PostgreSQL confirma o papel real e a regressão verifica que elevar esse papel bloqueia também o cardápio. O resultado com o proxy gerenciado será confirmado ao executar `npm run cloudflare:verify` após publicar a atualização pelo procedimento acima.

## Prévia da reformulação do consumidor

As verificações do PR executam Chromium, PostgreSQL descartável e Workerd local no runner. A branch de reformulação tem revisão própria contra `feature/fundacao`. A publicação no Worker continua pelo procedimento oficial depois da aprovação do SHA na branch autorizada. Confira [a validação da experiência do consumidor](TEST_REPORT.md).
