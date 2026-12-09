# Homologação funcional do FoodFlow Pro X

A infraestrutura do Worker, Hyperdrive e Neon foi aprovada pelo proprietário no terminal Kali. Esta etapa verifica o comportamento do aplicativo publicado. A suíte remota aponta exclusivamente para o Worker de homologação, roda com um navegador por vez e cria registros identificados por `hml-` com dados fictícios. Os registros persistem no banco de homologação. O teste imprime somente os identificadores necessários para localizar os dados. Nenhum trace, vídeo ou captura automática é gravado.

## Suíte automatizada sem pagamento

No checkout do PR no Kali:

```sh
git fetch origin
git switch feature/fundacao
git pull --ff-only origin feature/fundacao
npm ci
npx playwright install chromium
npm run test:homologacao
```

O teste cobre cadastro de dois restaurantes, login, logout, revogação da sessão pelo fluxo de saída, categoria, produto, isolamento de painel e exportação, cardápio em 375 px, carrinho, cotação do checkout, equipe de cozinha, remoção de acesso, compra de insumo, estoque, CSV, ficha e preenchimento do simulador. A suíte não envia pedidos ou aciona Pix, cartão, OAuth, dispositivos de impressão ou webhooks. Registre o commit em teste e a versão publicada do Worker ao coletar evidências.

## Sandbox financeiro, administração e impressão

Realize estas etapas no Worker de homologação com contas de teste autorizadas. Use apenas a aplicação sandbox e os segredos já configurados. Na versão publicada em que as flags Pix e cartão estiverem desativadas, mantenha o fluxo financeiro pendente até existir configuração de teste autorizada. O relatório administrativo positivo requer uma conta fictícia explicitamente autorizada como superadministradora.

| Etapa | Evidência necessária |
| --- | --- |
| OAuth | Conectar um vendedor de teste ao restaurante e conferir o vínculo na tela de pagamentos. Confirmar que outra conta do restaurante não consegue reutilizar o callback e que o retorno fica limitado ao ambiente sandbox. |
| Pix e cartão | Usar os recursos de teste oficiais do Mercado Pago e confirmar pedido, forma de pagamento e credenciais de sandbox antes de prosseguir. Conferir pedido inicialmente fora da cozinha. Conferir que a liberação ocorre uma única vez após aprovação autenticada. |
| Webhook e idempotência | Usar uma notificação de teste assinada pelo provedor. Reentregar a mesma notificação via mecanismo oficial e conferir que status, baixa de ingredientes e fila de impressão não duplicam. Verificar o histórico no painel e repetir apenas com pedidos fictícios. |
| Estoque e custos | Cadastrar ficha e saldo antes do pedido de teste. Comparar saldo e histórico antes e depois da aprovação. Conferir o custo calculado e o efeito de um insumo faltante usando outro pedido fictício. |
| Comanda e impressão | Abrir a comanda do pedido aprovado e salvar PDF nas opções de 58 e 80 mm. Parear um agente local de teste e conferir envio ESC/POS, saída física, histórico e reimpressão. Registrar impressora, largura e interface efetivamente testadas. |
| Administração | Usar a conta fictícia autorizada para verificar painel, CSV e PDF. Confirmar que contas de restaurante e cozinha continuam sem acesso. A suíte remota cobre essa negação. |
| Sessões | Verificar novo login, cookie revogado no logout e novo login em contexto limpo. Recuperação de senha é um fluxo distinto e deve ser registrada separadamente. |
| Consumo | Antes e depois da execução, registrar o intervalo no painel do Worker, verificar tempo de CPU, erros e limites por rota e consultar métricas Hyperdrive. Reportar memória somente se houver métrica efetivamente disponível. |

Separe resultados locais, remotos, sandbox do provedor e hardware físico. Os limites publicados do Workers Free incluem 100 mil requisições diárias, 10 ms de CPU por requisição HTTP e 128 MB por isolate. Use os indicadores da conta para confirmar o consumo.

- [Limites Workers](https://developers.cloudflare.com/workers/platform/limits/)
- [Métricas Hyperdrive](https://developers.cloudflare.com/hyperdrive/observability/metrics/)
- [Configuração Mercado Pago de homologação](MERCADO-PAGO.md)
- [Agente local ESC/POS](PRINT-CENTER.md)

## Diagnosticar falhas em ações do painel

Se uma escrita falhar, a suíte informa apenas o status HTTP da ação e o caso em execução. Para correlacionar falhas com limites do Worker, abra o Tail no Kali durante a execução e retenha somente status e resultado do runtime:

```sh
npx --no-install wrangler tail --config wrangler.homologacao.jsonc --format json |
  jq -c --unbuffered 'select(.event.request.method == "POST") | {outcome, status: .event.response.status}'
```

Guarde somente a saída filtrada. O comando omite cabeçalhos, cookies, parâmetros e mensagens brutas.

## Primeira execução remota

Na revisão publicada após a correção do Hyperdrive, cadastro, login, logout, acesso protegido e isolamento entre restaurantes passaram. A equipe de cozinha recebeu o acesso esperado e teve o CSV de estoque bloqueado. A ação de remoção apresentou erro no painel e o acesso de cozinha ainda respondeu 200 naquela rodada. A ficha técnica apresentou erro antes da confirmação de gravação, após compra e leitura do CSV bem-sucedidas. O catálogo também apresentou erro intermitente no painel durante o fluxo de publicação. Checkout remoto, responsividade completa, validação financeira, impressão e administração positiva seguem em aberto. Nenhuma medida de CPU ou memória foi inferida dos sintomas.
