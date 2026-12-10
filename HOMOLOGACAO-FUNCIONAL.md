# Homologação funcional do FoodFlow Pro X

A infraestrutura do Worker, Hyperdrive e Neon foi aprovada pelo proprietário no terminal Kali. Esta etapa verifica o comportamento do aplicativo publicado. A suíte remota aponta exclusivamente para o Worker de homologação, roda com um navegador por vez e cria registros identificados por `hml-` com dados fictícios. Os registros persistem no banco de homologação. O teste imprime somente os identificadores necessários para localizar os dados. Nenhum trace, vídeo ou captura automática é gravado.

## Suíte automatizada sem pagamento

O workflow **Homologação funcional remota** roda em Ubuntu 24.04 com Node.js 24 e Chromium instalado pelo Playwright. Cada execução realiza duas rodadas sequenciais dos quatro cenários, com zero retentativas. A aba Actions registra o status e a duração de cada cenário. O artefato JSON sanitizado fica disponível por sete dias. Uma rodada incompleta ou com falha reprova o job.

O disparo manual usa `gh workflow run homologacao-remota.yml --ref feature/fundacao` quando o arquivo estiver registrado na branch padrão do GitHub. Para validar o PR em rascunho antes desse registro, um push explícito com `[homologacao-remota]` no commit de ponta aciona a mesma execução na branch do PR. O workflow usa somente o Worker já publicado.

A suíte cobre cadastro, login, logout, isolamento, categoria, cadastro e edição de produto, cardápio em 375 px, carrinho, cotação de checkout, acesso e revogação de equipe, compra de insumo, estoque, CSV, ficha e simulador. Associe a evidência à revisão da suíte e à versão efetivamente publicada do Worker.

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

## Primeira execução remota

Na revisão publicada após a correção do Hyperdrive, cadastro, login, logout, acesso protegido e isolamento entre restaurantes passaram. A equipe de cozinha recebeu o acesso esperado e teve o CSV de estoque bloqueado. A ação de remoção apresentou erro no painel e o acesso de cozinha ainda respondeu 200 naquela rodada. A ficha técnica apresentou erro antes da confirmação de gravação, após compra e leitura do CSV bem-sucedidas. O catálogo também apresentou erro intermitente no painel durante o fluxo de publicação. Checkout remoto, responsividade completa, validação financeira, impressão e administração positiva seguem em aberto. Nenhuma medida de CPU ou memória foi inferida dos sintomas.

### Auditoria das operações críticas

A configuração de homologação habilita a auditoria por `FOODFLOW_RUNTIME_AUDIT`. O Worker gera um identificador aleatório para cada POST no painel. As ações de produto, categoria, equipe e estoque registram apenas operação, etapa, duração, estado, confirmação de persistência e código sanitizado quando houver falha. Um erro de revalidação após persistência informa que o registro já foi gravado. A operação nunca é repetida pelo servidor. As durações são de relógio e incluem espera de rede e banco; CPU e memória precisam das métricas da Cloudflare.

Após publicar o commit de auditoria no Worker existente, abra este Tail no primeiro terminal Kali:

```sh
npx --no-install wrangler tail --config wrangler.homologacao.jsonc --format json |
  jq -c --unbuffered '
    . as $tail |
    {event:"cloudflare.outcome", outcome:$tail.outcome, status:$tail.event.response.status}
      , ($tail.logs[]?.message[]? | strings | fromjson?
         | select(.event == "foodflow.request" or .event == "foodflow.mutation" or .event == "foodflow.pool_cleanup")
         | {event, requestId, operation, phase, persisted, durationMs, status, failure})'
```

Dispare o workflow pelo GitHub e compare os identificadores de correlação do artefato com a saída filtrada do Tail. O tempo do navegador e a duração das ações são tempos decorridos. Consulte o painel Cloudflare para CPU, memória e limites efetivamente observados.
