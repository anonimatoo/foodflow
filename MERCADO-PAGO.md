# Mercado Pago

O fluxo inicial conecta uma conta de teste por meio de OAuth, restrito ao proprietário do restaurante. O estado aleatório dura dez minutos, tem uso único e está vinculado à conta proprietária autenticada. O callback aceita somente credenciais de teste e grava tokens protegidos com AES-256-GCM. Remover a conexão apaga as credenciais locais. Desautorizar a aplicação na conta do Mercado Pago é uma operação separada.

## Configuração para validação

Use um ambiente exclusivo de homologação com HTTPS. Registre a URL exata de callback, no formato `https://SEU-AMBIENTE/api/mercado-pago/callback`, na aplicação Mercado Pago. Defina `APP_URL` com a origem HTTPS, `MP_REDIRECT_URI` com o callback, `MP_ENVIRONMENT=sandbox` e injete `MP_TEST_ACCESS_TOKEN`, `MP_CLIENT_ID`, `MP_CLIENT_SECRET` e `TOKEN_ENCRYPTION_KEY` pelo gerenciador de segredos. A chave de criptografia deve conter 32 bytes em hexadecimal, gerados por fonte criptográfica. Restrinja a coleta de URLs com parâmetros do callback nos logs do proxy e do provedor.

No painel do restaurante de teste, selecione **Conectar minha conta Mercado Pago**. Autorize com o vendedor de teste. Confirme o diagnóstico no painel. A compatibilidade da resposta de sandbox precisa ser validada com o provedor. A suíte automatizada testa o estado e a persistência usando dados locais, sem solicitar tokens ao Mercado Pago.

Ainda faltam renovação, cobrança Pix e cartão, confirmação por webhook, reconciliação, reembolsos, split e validação da elegibilidade. Checkout público permanece em revisão de valores. O exemplo oficial informa que usuários de teste podem obter Pix pendente e QR Code, com limitação para pagar e aprovar aquele Pix. A homologação deve confirmar as alternativas oficialmente suportadas sem cobrar dinheiro real.

- [SDK oficial para Node.js](https://github.com/mercadopago/sdk-nodejs)
- [Exemplo oficial de Pix](https://github.com/mercadopago/pix-payment-sample-node)
- [Painel de desenvolvedor](https://www.mercadopago.com.br/developers/panel)
