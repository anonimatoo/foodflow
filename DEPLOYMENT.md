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
