# Diagnóstico

- Se uma página dinâmica falhar, verifique a URL do banco e se as migrações foram aplicadas no ambiente correto.
- Se o painel retornar 404, confirme que a conta está associada ao restaurante.
- Se o produto não aparecer, abra o painel do restaurante que corresponde ao endereço do cardápio.
- Se o botão Mercado Pago estiver indisponível, confira a configuração de sandbox e a URL HTTPS exata do callback.
- Se o OAuth expirar, abra o painel novamente e inicie outra conexão na mesma conta.
- Se o teste de navegador não iniciar, instale Chromium pelo Playwright ou configure `FOODFLOW_CHROMIUM_PATH`.
- Se a migração mencionar pooling, selecione o endpoint Neon direto para `DATABASE_MIGRATION_URL`.
- Se o checkout não mostrar pagamento, confira tempo de preparo, flags de teste, URL HTTPS, webhook e estado da conexão do vendedor.
- Se o pagamento apareceu como aprovado sem pedido no KDS, consulte a seção **Pagamentos de teste**. Aprovações tardias e inconsistências com o estoque exigem revisão.
- Se a galeria só aceitar URLs, revise [Armazenamento](STORAGE.md).
