# Controle de gastos

O Modo Zero não usa APIs de envio. No painel, proprietários podem preparar um orçamento mensal em reais. O limite começa em zero e a permissão para reservar gastos começa desativada. Alterar o orçamento não ativa nenhum fornecedor.

A base de reservas registra estimativas em milionésimos de real, aplica o teto mensal por restaurante com transação e deduplica eventos. Reservas consomem a franquia até a confirmação ou liberação. O mês de referência usa o horário de Brasília. Os testes exercitam concorrência e bloqueio padrão.

A integração com Meta e Evolution permanece pendente. O motor de envio ainda precisa consultar tarifas e regras oficiais, verificar consentimento e usar a reserva antes de chamar a API. O painel atual exibe somente os valores registrados localmente. Mensagens, processamento financeiro e hospedagem devem manter seus custos separados.

- [Preços oficiais da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
- [Implantação e franquias](DEPLOYMENT.md)

O motor de resposta para a conta de teste da Meta usa uma reserva de zero para mensagens de serviço dentro da janela conservadora e isso somente depois de habilitação explícita e identificação dos destinatários de teste. Mensagens de custo incerto, templates e campanhas proativas são bloqueadas. O orçamento cadastrado não libera envios pagos.
