# FoodFlow Pro

Plataforma de pedidos e gestão de restaurantes. O desenvolvimento é versionado neste repositório.

A fundação inclui cadastro de restaurantes, sessões, acesso por estabelecimento, cadastro de produtos, cardápio público, carrinho temporário e conferência de preços no servidor, em português e BRL.

## Desenvolvimento

1. Instale Node.js 24 e rode `npm ci`.
2. Configure `DATABASE_URL` para um PostgreSQL exclusivo de desenvolvimento.
3. Rode `npm run db:migrate` e depois `npm run dev`. Abra a rota `/cadastro`.
4. Cadastre um produto no painel e use o link **Ver cardápio** para conferir a página pública.

O Next.js carrega `.env.local` no servidor. Para o comando de migração, disponibilize `DATABASE_URL` no ambiente do processo, por exemplo com `node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate`.

Consulte [Arquitetura](ARCHITECTURE.md), [Banco](DATABASE.md), [Segurança](SECURITY.md), [Testes](TESTING.md) e [Implantação](DEPLOYMENT.md).
