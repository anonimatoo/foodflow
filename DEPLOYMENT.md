# Implantação

O GitHub usa `main` para código de produção, `homologacao` para validação e branches `feature/*` para desenvolvimento. O CI roda sem publicar serviços.

## Preflight de custo zero

A documentação consultada apresenta Neon Free com até 100 projetos, até 10 branches por projeto, 100 CU-horas por mês por projeto e 5 GB de transferência pública conforme as condições da oferta. O Hyperdrive no Workers Free publica 100 mil consultas diárias. Consulte os limites de armazenamento do Neon, as regras de recuperação, CPU e tamanho comprimido do Worker antes de disponibilizar a aplicação. O GitHub Actions em runners padrão para repositórios públicos tem uso gratuito. Verifique métricas reais e possíveis mudanças de franquia. Nenhum plano foi contratado.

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

A verificação local do pacote Worker mede o tamanho com `wrangler deploy --dry-run`, sem envio de código. Use o tamanho comprimido e o consumo medido em homologação para avaliar a franquia. Build e execução local não medem a CPU faturada pela conta remota.
