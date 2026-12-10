# Relatório de verificação da experiência do consumidor

A auditoria partiu da revisão `007a3ee` com checkout limpo. Foram inventariados os módulos públicos, painel, administração, pagamentos, WhatsApp, armazenamento, fila de impressão e o procedimento de publicação. A base passou em lint, TypeScript, 114 testes Vitest, builds Next.js e OpenNext, Workerd e auditoria npm. A inspeção das credenciais verificou presença sem ler valores. A URL existente respondeu HTTP 200.

| Funcionalidade | Situação nesta revisão |
| --- | --- |
| Pesquisa por produto, categoria, ingrediente e opções | Implementada e testada com Chromium e PostgreSQL de teste |
| Subtotal estimado e edição de opções sem adicionar unidade | Implementados e testados. A revisão do carrinho reconsulta preço, disponibilidade e promoções no servidor |
| Complementos conforme compras conjuntas | Implementados e testados. Seleção limitada a pedidos confirmados do próprio restaurante e itens disponíveis |
| Visualização de retirada ou entrega e total | Implementada e testada. A seleção mostra a taxa configurada pelo restaurante mesmo com pagamento indisponível |
| Guia de configuração | Implementado e testado com progresso a partir dos dados persistentes. Contato, sandbox e impressão são opcionais |
| Cadastro do cliente, endereços, favoritos e histórico | Conta, endereços, favoritos e histórico implementados no incremento seguinte. Visitantes continuam disponíveis no checkout |
| Pix, cartão, WhatsApp e impressão | Adaptadores existentes com testes locais. Homologação ponta a ponta depende dos provedores e de impressora física |
| Fidelidade, campanhas e recorrência comercial | Parcial ou pendente. Consulte o inventário e o PR desta revisão |

Para repetir o cenário novo, execute `npm run test:e2e -- --grep 'recomenda compras'` em um executor compatível com Chromium. Os fixtures são criados em PostgreSQL descartável. As validações completas e suas capturas fazem parte do GitHub Actions do PR.

Não houve alteração de schema, implantação, contratação ou custo fixo adicional. O custo variável de tráfego e consulta de recomendações precisa ser medido em homologação.

## Incremento de conta e importação

O cenário de conta cobre cadastro, recuperação por código de uso único, revogação de sessões, favoritos, endereço salvo, repetição, exclusão e isolamento. O teste de integração usa PostgreSQL descartável para provar o vínculo do pedido no estabelecimento correto e a preservação da marca de privacidade após a exclusão. A regressão XLSX cobre a reconfirmação de valores corrigidos antes de gravar rascunhos. As capturas de cardápio, conta e checkout, em 390 px e 1440 px, usam dados fictícios e excluem telas com códigos de recuperação.

A [matriz de rastreabilidade](docs/RASTREABILIDADE-REFORMULACAO.md) relaciona as 40 seções da especificação. A migração 0026 foi exercitada localmente. Aplicação no Neon remoto, pagamentos, WhatsApp oficial e hardware continuam pendentes de homologação autorizada.
