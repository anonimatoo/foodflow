# Homologação na Vercel

O alvo inicial é um projeto Vercel **foodflow-pro**, com o GitHub **anonimatoo/foodflow** como origem. O endereço desejado é `https://foodflow-pro.vercel.app`. Uma resposta `DEPLOYMENT_NOT_FOUND` confirma ausência de implantação pública naquele momento. A disponibilidade para atribuição só pode ser confirmada na conta ou equipe autenticada.

## Plano e limites

O Hobby é gratuito para uso pessoal e não comercial. Uma homologação ligada a atividade comercial deve usar uma conta cujo plano permita a finalidade. Confirme o enquadramento e a cota antes de criar recursos. O código não inicia contratação. O Hobby limita cada cron a uma execução diária, com precisão de até uma hora. Esse cron não atende a lembretes de pedidos que expiram em 30 minutos. Webhooks assinados e consulta manual continuam disponíveis quando configurados. O arquivo `vercel.json` não ativa agendamentos.

No runtime Node.js, a Vercel executa Next.js e o aplicativo usa Neon pooled, com TLS e SCRAM-SHA-256-PLUS. A migração continua usando a conexão direta em um executor separado. O driver serverless HTTP da Neon é apropriado para consultas avulsas; a base usa transações interativas com locks e decisões em várias consultas. Por isso a homologação mantém node-postgres em Vercel Functions. A Vercel publica limite de 4,5 MB para o corpo de uma função, acima do limite interno de 768 KiB para imagens. Cloudinary e Neon Object Storage continuam opcionais e desativados até configuração.

- [Vercel Hobby](https://vercel.com/docs/plans/hobby)
- [Fair use Vercel](https://vercel.com/docs/limits/fair-use-guidelines)
- [Cron e limites](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing)
- [Limites das Functions](https://vercel.com/docs/functions/limitations)

A Vercel publica taxa-base do plano Pro de US$ 20 por mês, com custos adicionais conforme assentos e uso fora dos créditos. Confirme o preço aplicável à conta e os custos cambiais antes de qualquer contratação. [Plano Pro](https://vercel.com/docs/plans/pro)

## Preparar o projeto autorizado

1. Autentique-se no escopo autorizado com `npx vercel@latest login` ou com uma identidade de automação armazenada no gerenciador. Em **Add New → Project**, importe `anonimatoo/foodflow` ou vincule o projeto já existente. Use Next.js e Node.js 24. Verifique a disponibilidade do nome e do alias no painel.
2. Preserve `main` como branch de produção da integração, com o deploy automático de `main` bloqueado no arquivo de configuração. Crie uma implantação **Preview** de `homologacao` quando essa branch receber o código aprovado, ou homologue o próprio PR em Preview. Confirme a URL pública efetiva no painel de deployments. Atribua um alias estável de homologação somente se a conta permitir. Uma ação de promoção muda o escopo operacional e exige autorização separada.
3. Configure os valores em **Settings → Environment Variables** no escopo Preview ou em um ambiente de homologação equivalente. Defina `FOODFLOW_ENVIRONMENT=homologacao`, habilite a exposição das variáveis de sistema da Vercel e configure `DATABASE_URL` pooled e `NEON_HOMOLOGATION_HOST` direto da mesma branch. A Vercel bloqueia a conexão a qualquer outro endpoint na configuração de homologação. Mantenha `DATABASE_MIGRATION_URL` e `NEON_API_KEY` somente no executor autorizado de migração.
4. Configure `APP_URL` e `NEXT_PUBLIC_APP_URL` com a origem HTTPS efetiva e idêntica. Configure `MP_REDIRECT_URI` com essa origem mais `/api/mercado-pago/callback` e `MP_WEBHOOK_URL` com essa origem mais `/api/mercado-pago/webhook`. Grave as credenciais rotacionadas só no gerenciador. Atualize primeiro o cadastro da aplicação Mercado Pago de teste e confirme que a proteção da Vercel permite acesso do provedor ao webhook e ao callback. As rotas sensíveis da aplicação mantêm suas próprias verificações. Evite enviar parâmetros de callback ou segredos em logs.
5. Com `FOODFLOW_HOMOLOGATION_CHECK_SECRET` protegido nos dois lados, execute `npm run vercel:verify`. O comando testa a página inicial e verifica schema, runtime e pooler no diagnóstico autenticado. Ele imprime as URLs somente após confirmar a implantação. Faça os testes de cardápio, checkout, sessão, painel, cozinha e pagamento com dados de teste antes de encaminhar a URL a usuários.

## Agendamento e plano futuro

O GET `/api/internal/finance` atende ao Cron nativo da Vercel com autorização `Bearer` a partir de `CRON_SECRET`. Ele só funciona com `VERCEL=1`, configuração sandbox e segredo válido. O POST preserva a integração Cloudflare e automações manuais já autorizadas, com `FOODFLOW_FINANCE_JOB_SECRET`. Cron nativo da Vercel executa na implantação de produção da plataforma, portanto fica desativado nesta fase de Preview. Em homologação use o webhook e as ações manuais. Um agendador autorizado pode chamar o POST; escolha-o somente após verificar cadência e custos.

Ao adotar domínio próprio, atualize DNS, domínio no painel, as duas origens, callback, webhook, origens autorizadas e cookies de sessão. A mudança pede nova implantação com variáveis atualizadas, sem mudar as rotas da aplicação.

- [Vercel e GitHub](https://vercel.com/docs/git/vercel-for-github)
- [Proteção de deployments](https://vercel.com/docs/deployment-protection)
- [Gerenciar Cron](https://vercel.com/docs/schedules/cron-jobs/manage-cron-jobs)
