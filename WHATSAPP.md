# WhatsApp

O Modo Zero usa o link público do cardápio e atendimento manual. No painel, copie a sugestão de saudação para o WhatsApp Business. Confirme o endereço público com um celular e, se o número estiver ligado ao Anota AI, identifique o responsável pela configuração antes de alterar a saudação. Nenhuma mensagem é enviada pelo FoodFlow nesse modo.

O cliente pode montar o carrinho no site. Em homologação com pagamento habilitado, recebe uma página de acompanhamento própria após registrar o pedido. Checkout e KDS não dependem de disponibilidade do WhatsApp.

A validação do número de teste da Meta, a operação comercial, a automação de lembretes e o Evolution ainda precisam de homologação ou implementação.

- [Preços oficiais da Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)

## Respostas no número de teste

O webhook `/api/whatsapp/webhook` valida o token de verificação e o HMAC da Meta. As respostas ficam desligadas por padrão. Para homologar, use o número de teste do aplicativo da Meta e somente destinatários aceitos no painel. Injete `META_WEBHOOK_VERIFY_TOKEN`, `META_APP_SECRET`, `META_TEST_ACCESS_TOKEN`, `META_GRAPH_VERSION`, `META_TEST_PHONE_NUMBER_ID`, `META_TEST_RECIPIENTS` e `META_TEST_RESTAURANT_SLUG`. Confira a origem pública em `APP_URL`. Ative `META_ENABLE_TEST_REPLIES=true` exclusivamente nesse ambiente.

O motor responde a textos novos e deduplica o evento antes de tentar envio. A integração bloqueia templates, mensagens proativas e mensagens fora da janela conservadora de atendimento. O preço aplicável a cada modalidade da Meta deve ser confirmado na conta antes de qualquer expansão. Quando há autorização explícita do comprador, o painel financeiro permite abrir um lembrete manual de pagamento pendente. O disparo automático de recuperação pelo número comercial continua pendente.

- [Política de preços do WhatsApp Cloud API](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)

O proprietário pode definir um teto diário de 0 a 5000 tentativas, em horário de Brasília. O envio de teste reserva a tentativa antes da chamada à Meta, inclusive quando a estimativa é zero. O limite mensal continua sendo aplicado ao orçamento previsto. Mensagens com custo incerto ou potencialmente pagas permanecem bloqueadas. A cobrança real da Meta e a conciliação com a conta não foram exercitadas nesta fase.

### Lembretes automáticos de teste

`META_ENABLE_TEST_REMINDERS=true` permite ao cron financeiro disparar um lembrete para um pedido pendente de teste. A configuração vem desativada. O envio depende de consentimento no checkout, número permitido, conversa recente iniciada pelo comprador e pagamento ainda dentro do prazo. O FoodFlow guarda somente uma identificação derivada do número para provar a janela e respeitar pedidos de parada. O orçamento diário e a deduplicação também se aplicam. Mensagens iniciadas fora da janela, templates e campanhas continuam bloqueados. O lembrete não recupera carrinhos antes da criação de um pedido.

A recuperação do carrinho antes do pedido usa um link que o próprio cliente gera no checkout. Configure `CART_RECOVERY_KEY` (32 bytes em hexadecimal, no gerenciador) para habilitar. O link expira em 24 horas e guarda somente itens, quantidades e opções autenticados para o restaurante. O checkout refaz a cotação. O link não usa os canais de WhatsApp e não guarda dados de contato ou observações livres.
