# Planos e precificação

| Plano | Mensalidade | Taxa sobre pedido pago |
|---|---:|---:|
| Start | R$ 19,90 | R$ 2,00 |
| Growth | R$ 59,90 | R$ 0,50 |
| Pro | R$ 149,90 | R$ 0,15 |
| Unlimited | R$ 249,90 | R$ 0,00 |

Os valores são a configuração inicial dos planos. O administrador da plataforma edita nome, mensalidade, taxa por pedido e dias de avaliação em `/admin`. Defina `FOODFLOW_PLATFORM_ADMIN_IDS` com os UUIDs das contas verificadas do operador. Contas criadas no checkout e papéis de restaurante não dão acesso a essa página. Alterar o catálogo não reajusta contratos existentes.

O proprietário consulta projeção e economia disponível em **Planos e configurações**. O FoodFlow Smart Pricing estima o volume final do mês a partir dos pedidos pagos e aplica a mensalidade mais a tarifa por pedido. A projeção não altera o plano. O relatório de comissões mostra o valor previsto para pedidos pagos e o painel financeiro exibe taxa e líquido quando o provedor os retorna.

Em sandbox, o administrador pode testar uma comissão fixa, percentual, zero ou vinculada à taxa do contrato. A autorização de split do vendedor permanece obrigatória. Alterações futuras não afetam a comissão já reservada no pedido. O valor real de taxas e liquidação precisa ser validado junto ao provedor.

O período experimental pode ser iniciado pelo proprietário quando o plano o oferece. Ele não se converte automaticamente em uma cobrança. Para assinatura recorrente de teste, selecione o plano, confirme os valores e autorize no Mercado Pago. Uma troca de plano com assinatura ativa requer cancelamento confirmado e nova autorização. Cupons de cardápio são separados de mensalidades. Cupons comerciais de assinatura e ajuste automático de faturas continuam pendentes.

- [Configuração Mercado Pago](MERCADO-PAGO.md)

O preço anual é opcional e deve ser definido pelo administrador. Se for oferecido, o checkout da assinatura registra a periodicidade de 12 meses e o valor mostrado ao cliente. Os quatro planos mantêm os valores mensais iniciais. A calculadora pública compara o custo total no volume informado, incluindo taxas por pedido. O proprietário pode registrar a estimativa atual para comparação posterior. A previsão nunca altera uma assinatura.

O painel do superadministrador mostra receitas de assinatura registradas, MRR estimada, comissões previstas, custos operacionais lançados e saldo estimado. A exportação CSV tem acesso restrito ao operador e trabalha em BRL. Custos lançados são registros internos e não iniciam contratação ou pagamento. A receita reconhecida e a liquidação devem ser verificadas no provedor.
