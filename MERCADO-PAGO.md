# Mercado Pago

O fluxo conecta uma conta de teste por OAuth, restrito ao proprietário do restaurante. O estado dura dez minutos, tem uso único e fica vinculado à conta autenticada. O callback aceita resposta de teste com `live_mode: false`. Os tokens ficam criptografados por tenant e são usados exclusivamente com o vendedor associado ao pedido. Remover a conexão apaga as credenciais locais. A revogação no provedor é separada.

## Homologação

1. Confira as políticas e registre `https://SEU-AMBIENTE/api/mercado-pago/callback` na aplicação de teste. Configure `APP_URL` com a origem HTTPS, `MP_REDIRECT_URI` com o callback e `MP_ENVIRONMENT=sandbox`.
2. Configure `MP_TEST_ACCESS_TOKEN`, `MP_CLIENT_ID`, `MP_CLIENT_SECRET` e `TOKEN_ENCRYPTION_KEY` no gerenciador de segredos. A chave local tem 32 bytes em hexadecimal. Use credenciais de teste válidas e rotacionadas.
3. Configure o segredo da assinatura `MP_WEBHOOK_SECRET` e a URL pública `/api/mercado-pago/webhook` para notificações de pagamento. Cada cobrança registra o callback com seu pedido como parâmetro.
4. Conecte o vendedor de teste pelo painel. Configure o tempo de preparo. Habilite `MP_ENABLE_TEST_PIX=true` e, se a conexão retornar chave pública de teste compatível, `MP_ENABLE_TEST_CARD=true`. Ambas vêm desativadas no exemplo.
5. Use dados de comprador de teste. Confira a geração do Pix, o webhook, os eventos repetidos, o KDS e as ações de conciliação, cancelamento e reembolso no painel. O SDK oficial contém uma limitação conhecida de pagamento Pix entre usuários de teste.
6. Configure o proxy/host para omitir parâmetros OAuth, links privados de acompanhamento e dados de pagamento dos logs.

Criação no provedor usa o UUID do pedido como chave de idempotência. O webhook valida a assinatura pelo SDK e consulta a transação com a credencial daquele vendedor. Ambiente, pedido, vendedor, moeda, meio e valor precisam conferir. Estados antigos ou evidência divergente não liberam a cozinha. Cartão usa o Card Payment Brick e o servidor recebe apenas token e campos auxiliares. Nenhuma credencial universal é usada para receber pagamentos.

Os testes locais cobrem assinatura, divergência, eventos repetidos e baixa de estoque. OAuth real, Pix, cartão, cancelamento e reembolso ao vivo no sandbox aguardam configuração. Renovação automática de tokens, conciliação periódica e split/comissão aguardam implementação ou validação de elegibilidade.

- [SDK oficial Node](https://github.com/mercadopago/sdk-nodejs)
- [SDK oficial React](https://github.com/mercadopago/sdk-react)
- [Exemplo oficial de Pix](https://github.com/mercadopago/pix-payment-sample-node)
