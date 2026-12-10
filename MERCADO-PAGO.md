# Mercado Pago

O fluxo conecta uma conta de teste por OAuth, restrito ao proprietário do restaurante. O estado dura dez minutos, tem uso único e fica vinculado à conta autenticada. O callback aceita resposta de teste com `live_mode: false`. Os tokens ficam criptografados por tenant e são usados exclusivamente com o vendedor associado ao pedido. Remover a conexão apaga as credenciais locais. A revogação no provedor é separada.

## Homologação

A publicação em uso é o Worker `foodflow-pro-homologacao`. Use a aplicação e os segredos sandbox existentes. Os endpoints autorizados são o [callback OAuth](https://foodflow-pro-homologacao.csevolucao03.workers.dev/api/mercado-pago/callback) e o [webhook](https://foodflow-pro-homologacao.csevolucao03.workers.dev/api/mercado-pago/webhook).

| Ordem | Escopo | Evidência esperada |
| --- | --- | --- |
| 1 | Todas as flags desativadas | A consulta `npm run mp:verify` confirma a identidade da credencial da plataforma. O proprietário conecta um vendedor de teste pela interface, verifica a identidade retornada, desvincula e revoga no provedor. Repita com outro restaurante fictício para verificar isolamento. |
| 2 | Somente `MP_ENABLE_TEST_PIX` | Com autorização remota, publique a revisão testada de homologação com Pix habilitado. Acompanhe um pagamento fictício pendente e a confirmação no sandbox quando suportada. Verifique assinatura, conferência de valor, cozinha, consumo de ingredientes e reentrega do mesmo evento. Use um segundo pedido pendente para testar cancelamento. |
| 3 | Somente `MP_ENABLE_TEST_CARD` | Após concluir a etapa Pix e com autorização remota, desative Pix e habilite cartão. O vendedor precisa de chave pública de teste retornada no OAuth. Use cartões oficiais de teste para aprovação e recusa. Confira o reembolso no provedor e a conciliação pelo pedido. |
| 4 | Ao final da janela | Retorne as flags ao estado desativado. Split e assinaturas exigem janelas próprias e ficam desativados durante os testes de checkout. |

As flags controlam novas cobranças. Com a configuração sandbox válida, webhooks assinados e conciliação continuam tratando pagamentos já iniciados quando as flags voltam a ficar desativadas.

A confirmação deve vir de uma consulta autenticada ou de um webhook verificado seguido de consulta ao provedor. Registre estado financeiro, estado operacional, número de efeitos de estoque e versão implantada. Colete apenas dados fictícios e evidências sanitizadas. Quando o Pix de teste não puder ser liquidado pelo provedor, registre a limitação e deixe a confirmação pendente.

Criação no provedor usa o UUID do pedido como chave de idempotência. O webhook valida a assinatura pelo SDK e consulta a transação com a credencial daquele vendedor. Ambiente, pedido, vendedor, moeda, meio e valor precisam conferir. Estados antigos ou evidência divergente não liberam a cozinha. Cartão usa o Card Payment Brick e o servidor recebe apenas token e campos auxiliares. Nenhuma credencial universal é usada para receber pagamentos.

Os testes locais usam evidências simuladas e cobrem assinatura, divergência, eventos repetidos, baixa de estoque, reembolso parcial e total. O reembolso parcial informado pelo provedor impede nova liberação automática. O fluxo do painel continua oferecendo reembolso total para um pagamento elegível sem estorno anterior. OAuth real, Pix, cartão, cancelamento e reembolso ao vivo no sandbox aguardam configuração. A validação externa da renovação automática, da conciliação periódica e do split continua pendente.

- [SDK oficial Node](https://github.com/mercadopago/sdk-nodejs)
- [SDK oficial React](https://github.com/mercadopago/sdk-react)
- [Exemplo oficial de Pix](https://github.com/mercadopago/pix-payment-sample-node)

### Diagnóstico administrativo reutilizável

No checkout atualizado do Kali, execute `npm run homologacao:financeiro:verificar -- "$(git rev-parse HEAD)"`. O comando carrega `/root/.config/foodflow/homologacao.env` e consulta, de forma independente, a versão ativa na Cloudflare, as quatro flags, a presença dos cinco segredos, o diagnóstico HTTPS e Hyperdrive e a identidade de teste no Mercado Pago. A saída contém apenas o resultado de cada consulta e o ID da versão ativa. O comando sai com erro se faltar alguma evidência e não modifica a implantação.

Uma implantação sem tag não confirma o commit, mesmo que o HTTPS e o banco respondam. Para uma implantação expressamente autorizada, execute `npm run homologacao:financeiro:verificar -- --publicar "$(git rev-parse HEAD)"`. O procedimento valida o checkout limpo contra a ponta de `feature/fundacao`, exige sandbox com as quatro flags desativadas, publica com a opção oficial `wrangler deploy --tag` e consulta a versão ativa após o deploy. A consulta de identidade usa a credencial da plataforma. A conexão e a identidade de cada vendedor continuam a exigir o fluxo OAuth no painel do restaurante.

### Consulta de identidade no Kali sobre Android

Use `npm run homologacao:financeiro:verificar -- --identidade` quando a infraestrutura e o SHA publicado já estiverem confirmados. Esse modo carrega a configuração protegida existente e executa apenas a consulta de identidade. O Node.js tenta o endpoint oficial primeiro. Em caso de timeout ou falha de DNS, o CLI consulta o mesmo endpoint com `curl --ipv4`. HTTP 401 ou 403, falhas TLS e respostas inválidas são reportados pelo transporte que os observou. A saída registra o transporte que produziu a evidência e omite o identificador da conta, o corpo da resposta e as credenciais. Mudanças somente nesse diagnóstico dispensam deploy.

### Evidências da conexão de vendedor

Com as quatro flags desativadas, conecte um vendedor oficial de teste no painel **Mercado Pago** de um restaurante fictício. Confira a identidade pelo diagnóstico do painel e reabra a sessão para validar que o vínculo continua disponível. Verifique em outro restaurante fictício que o vínculo continua ausente. A leitura da identidade através da conexão persistida exercita a descriptografia. Os testes de integração verificam separadamente que os tokens gravados estão cifrados e vinculados ao restaurante. As próximas janelas autorizadas, Pix e depois cartão, devem registrar confirmação do provedor, webhook assinado com reentrega, liberação à cozinha, uma única baixa de estoque, estorno e conciliação.

## Renovação, conciliação e comissão de teste

O servidor tenta renovar tokens próximos de expirar com bloqueio por vendedor e preserva o vínculo da conta. A renovação compartilhada continua restrita ao sandbox. O Cron Trigger pode renovar conexões e reivindicar lotes de cobranças em atraso na conciliação. A conciliação automática permanece desativada até haver cron e segredos no ambiente remoto. O webhook mantém sua conferência independente.

A comissão de teste é opcional e usa `application_fee` com a autorização do vendedor. Habilite `MP_ENABLE_TEST_SPLIT=true` apenas após confirmar elegibilidade com o Mercado Pago, informe os vendedores de teste em `MP_TEST_SPLIT_SELLER_IDS` e o percentual em pontos-base em `MP_TEST_COMMISSION_BPS`, como 250 para 2,50%. O pedido guarda o valor calculado. Uma aprovação com comissão divergente fica para revisão no painel financeiro. O teste do cálculo não confirma a elegibilidade, a divisão efetiva ou a liquidação do provedor.

- [Split de pagamentos](https://www.mercadopago.com.br/developers/pt/docs/split-payments/landing)

## Credenciais, diagnóstico e rotação

Use a aplicação de teste existente do FoodFlow, com `MP_CLIENT_ID`, `MP_CLIENT_SECRET` e `MP_TEST_ACCESS_TOKEN` configurados no gerenciador do ambiente. O valor em `MP_TEST_PUBLIC_KEY` identifica a aplicação de teste, mas o checkout de cada restaurante usa a chave pública devolvida pelo próprio OAuth do vendedor. A chave pública da plataforma não serve como substituta. As variáveis de produção permanecem fora do fluxo de homologação.

Qualquer token ou segredo compartilhado em chat deve ser revogado e substituído antes de uso. Revise a aplicação e as permissões no painel oficial. Depois de registrar o callback na aplicação de teste, configure `MP_REDIRECT_URI` com a URL realmente cadastrada. `npm run mp:verify` faz uma consulta de identidade de teste sem imprimir identificadores, tokens ou segredos. Esse comando não confirma OAuth, webhook, pagamento nem liquidação. Em **Mercado Pago**, no painel do restaurante, teste a identidade da conta conectada. Para desconectar, remova o vínculo local e revogue a autorização na origem quando necessário.

Para trocar a chave usada para criptografar tokens OAuth, injete a chave antiga em `TOKEN_ENCRYPTION_PREVIOUS_KEY` e a nova em `TOKEN_ENCRYPTION_KEY`, ambas com 32 bytes em hexadecimal. A renovação reinscreve o envelope com a chave nova. Para cada conexão existente, também é possível executar **Atualizar criptografia da conexão** no painel. Confirme a leitura das conexões com a chave atual antes de remover a antiga. Conexões, desconexões, renovações, rotação e mudanças de estado do pagamento geram eventos sem copiar credenciais para a auditoria.

## Mensalidades de homologação

As assinaturas usam o recurso oficial **PreApproval**, em BRL e com um contrato pendente por vez. O proprietário confirma o preço exibido, o comprador de teste e abre a autorização hospedada no Mercado Pago. O servidor confirma o identificador, aplicação, vendedor, referência e recorrência por consulta autenticada. Se uma criação tiver resultado incerto, a mesma solicitação fica em revisão. Uma nova assinatura não é criada automaticamente. As mudanças verificadas alimentam o painel financeiro. A consulta periódica usa o mesmo cron de conciliação.

O recurso exige `MP_ENABLE_TEST_SUBSCRIPTIONS=true`, `MP_TEST_BILLING_ACCESS_TOKEN` de teste da conta faturadora da plataforma, `MP_TEST_BILLING_COLLECTOR_ID` e `MP_TEST_BILLING_PAYER_EMAILS` com compradores permitidos de teste. Esse token não recebe pedidos dos restaurantes. Campos, autorização hospedada, status de cobrança, cancelamento e recuperação de solicitações ambíguas ainda precisam ser exercitados no provedor. Use somente credenciais rotacionadas e contas de teste. Se o provedor exigir credencial de produção para um fluxo, deixe-o desativado durante esta homologação.

- [Checkout Bricks](https://www.mercadopago.com.br/developers/pt/docs/checkout-bricks/card-payment-brick/introduction)
- [Assinaturas Mercado Pago](https://www.mercadopago.com.br/developers/pt/docs/subscriptions/overview)

## Webhooks e callback na Vercel

Obtenha a origem verificada do [Worker de homologação](DEPLOYMENT.md) ou da [Vercel](VERCEL.md). No painel Mercado Pago, selecione a aplicação existente e a edição de **Webhooks em modo de teste**. Depois de validar a URL real, substitua o destino antigo pelo endereço HTTPS com a rota `/api/mercado-pago/webhook`. Registre no OAuth o endereço da mesma origem com `/api/mercado-pago/callback`. Configure `MP_WEBHOOK_SECRET` com a assinatura hexadecimal de 64 caracteres pelo gerenciador.

O checkout usa a API **Payments**, não a API Orders. Selecione **Pagamentos (legacy)**. Planos e assinaturas são conciliados por consulta PreApproval e não exigem habilitar seu tópico agora. Vinculação de aplicações, contestações, alertas de fraude, reclamações e autorização de split permanecem desabilitados como tópicos. A consulta autenticada de pagamentos pode reconhecer contestação quando o status é retornado pela API. Isso não equivale a tratar as notificações específicas de contestação.

A conta do restaurante continua sendo recebedora dos pedidos, via OAuth. A aplicação de mensalidades pode ser separada usando `MP_TEST_BILLING_APP_ID` e o token da conta faturadora de teste. Essa separação reduz o impacto de rotação de credenciais e separa as responsabilidades financeiras. Os fluxos não compartilham tokens de vendedor.
