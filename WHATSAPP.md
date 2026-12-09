# WhatsApp

O Modo Zero usa o link público do cardápio e atendimento manual. No painel, copie a sugestão de saudação para o WhatsApp Business. Confirme o endereço público com um celular e, se o número estiver ligado ao Anota AI, identifique o responsável pela configuração antes de alterar a saudação. Nenhuma mensagem é enviada pelo FoodFlow nesse modo.

O cliente pode montar o carrinho no site. Em homologação com pagamento habilitado, recebe uma página de acompanhamento própria após registrar o pedido. Checkout e KDS não dependem de disponibilidade do WhatsApp.

A validação do número de teste da Meta, a operação comercial, a automação de lembretes e o Evolution ainda precisam de homologação ou implementação.

- [Preços oficiais da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)

## Respostas no número de teste

O webhook `/api/whatsapp/webhook` valida o token de verificação e o HMAC da Meta. As respostas ficam desligadas por padrão. Para homologar, use o número de teste do aplicativo da Meta e somente destinatários aceitos no painel. Injete `META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`, `META_TEST_ACCESS_TOKEN`, `META_GRAPH_VERSION`, `META_TEST_PHONE_NUMBER_ID`, `META_TEST_RECIPIENTS` e `META_TEST_RESTAURANT_SLUG`. Confira a origem pública em `APP_URL`. Ative `META_ENABLE_TEST_REPLIES=true` exclusivamente nesse ambiente.

O motor responde a textos novos e deduplica o evento antes de tentar envio. A integração bloqueia templates, mensagens proativas e mensagens fora da janela conservadora de atendimento. O preço aplicável a cada modalidade da Meta deve ser confirmado na conta antes de qualquer expansão. Quando há autorização explícita do comprador, o painel financeiro permite abrir um lembrete manual de pagamento pendente. A automação de lembretes, a recuperação do carrinho abandonado e a integração com número comercial continuam pendentes.

- [Política de preços do WhatsApp Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
