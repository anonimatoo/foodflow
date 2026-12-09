# FoodFlow Pro

Plataforma de pedidos e gestão de restaurantes. O desenvolvimento é versionado neste repositório.

A fundação inclui cadastro de restaurantes, sessões, acesso por estabelecimento, cadastro de produtos, cardápio público, carrinho temporário e conferência de preços no servidor, em português e BRL.

## Desenvolvimento

1. Instale Node.js 24 e rode `npm ci`.
2. Configure `DATABASE_URL` para um PostgreSQL exclusivo de desenvolvimento.
3. Rode `npm run db:migrate` e depois `npm run dev`. Abra a rota `/cadastro`.
4. Cadastre um produto no painel e use o link **Ver cardápio** para conferir a página pública.

O Next.js carrega `.env.local` no servidor. Para migrar, injete `DATABASE_MIGRATION_URL` direta no ambiente do comando ou use `npm run db:migrate` com os segredos no ambiente. Veja as instruções de destinos e segredos em Banco.

Consulte [Arquitetura](ARCHITECTURE.md), [Banco](DATABASE.md), [Segurança](SECURITY.md), [Testes](TESTING.md) e [Implantação](DEPLOYMENT.md).

A continuidade inclui catálogo administrável, checkout de visitante em sandbox, acompanhamento e KDS. Os provedores opcionais permanecem desabilitados enquanto faltarem credenciais de homologação.

- [Configurar restaurante](RESTAURANT-SETUP.md)
- [Configurar Mercado Pago](MERCADO-PAGO.md)
- [Configurar imagens](STORAGE.md)

- [Planos, assinaturas e Smart Pricing](PRICING.md)
- [Checkout e guias do restaurante](RESTAURANT-SETUP.md)

## Equipe do restaurante

Em `/cadastro/equipe`, colaboradores criam uma conta sem cadastrar um restaurante. Depois compartilham o código exibido em **Meus restaurantes** com o proprietário. Em **Equipe**, o proprietário vincula o código, escolhe a função e pode revogar o vínculo. A revogação afeta somente o restaurante selecionado. Alterações ficam registradas na trilha de auditoria.

A avaliação de bibliotecas e sistemas externos está em [OPEN-SOURCE-AUDIT.md](OPEN-SOURCE-AUDIT.md).
