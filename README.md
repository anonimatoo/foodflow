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

## Comandas e PDF

Na cozinha, use **Imprimir comanda** no pedido confirmado e selecione a largura de 58 ou 80 mm. Na janela do navegador, escolha uma impressora instalada no computador ou **Salvar como PDF**. Configure papel e margens no driver, que podem variar entre modelos. No superadministrador, **Imprimir ou salvar PDF** abre o relatório financeiro operacional. Comandas e relatórios são documentos não fiscais.

No painel do restaurante, abra **Extrair cardápio de PDF** na seção de importação. O navegador lê PDFs com texto selecionável de até 10 MiB e 15 páginas. Revise as linhas, prepare os itens, valide a prévia e importe os rascunhos. Linhas sem preço reconhecido ou com nome repetido são sinalizadas. Categorias, descrições, adicionais e outros campos podem ser preenchidos no editor do catálogo. O recurso está limitado a PDF textual e ao fluxo CSV existente.

## Baixa de ingredientes por pedido

A ficha técnica em vigor no checkout determina as quantidades de ingredientes básicos do pedido. O FoodFlow registra essas quantidades e só baixa o saldo quando a evidência financeira válida permite liberar o pedido. A baixa é integral: se um ingrediente estiver em falta, o pedido pago fica em revisão e nenhum ingrediente da ficha é baixado. Em **Pagamentos de teste**, confira a quantidade necessária, registre a reposição e consulte o provedor novamente enquanto o pedido estiver no prazo. Pedidos cancelados ou expirados sem liberação não baixam ingredientes. Um cancelamento ou reembolso após a preparação não recompõe saldo automaticamente; registre qualquer devolução física separadamente.

A composição gravada no pedido é independente de alterações posteriores na ficha. Pedidos antigos sem composição não são recalculados. Adicionais e combos que exigem insumos próprios ainda precisam de fichas específicas. A composição prevista não constitui uma reserva de saldo.

## Operação e homologação

Consulte os [guias do restaurante](RESTAURANT_USER_GUIDE.md), [integrações](INTEGRATIONS.md), [ambientes](ENVIRONMENT.md), [testes](TEST_REPORT.md) e [verificações de produção](PRODUCTION_CHECKLIST.md).
