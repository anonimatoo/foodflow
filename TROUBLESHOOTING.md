# Diagnóstico

- Se uma página dinâmica falhar, verifique a URL do banco e se as migrações foram aplicadas no ambiente correto.
- Se o painel retornar 404, confirme que a conta está associada ao restaurante.
- Se o produto não aparecer, abra o painel do restaurante que corresponde ao endereço do cardápio.
- Se o botão Mercado Pago estiver indisponível, confira a configuração de sandbox e a URL HTTPS exata do callback.
- Se o OAuth expirar, abra o painel novamente e inicie outra conexão na mesma conta.
- Se o teste de navegador não iniciar, instale Chromium pelo Playwright ou configure `FOODFLOW_CHROMIUM_PATH`.
