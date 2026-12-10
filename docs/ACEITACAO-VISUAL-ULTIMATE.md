# Aceitação visual do FoodFlow Pro X Ultimate

A numeração segue o anexo escrito. A central WhatsApp e o robô compõem a interface 09. Mercado Pago e assinaturas ocupam a 10, pedidos e cozinha a 11 e o cardápio público a 12. A ilustração geral apresenta alguns desses módulos separadamente.

O Chromium do GitHub Actions gera as 24 capturas numeradas com dados fictícios identificados como demonstração. Os tamanhos são 1440 × 1000 e 390 × 844. A matriz distingue evidência de interface, regressão funcional e homologação em ambiente remoto. Consulte o artefato `foodflow-interface` na execução da revisão correspondente.

| Referência | Interface | Rota real | Implementação | Desktop | Mobile | Funcionalidade verificada | Homologação |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Landing page | `/` | Hero com fotografia, demonstração expansível, módulos, navegação e rodapé. Planos em rota própria | Captura 01 | Captura 01 | Abre a demonstração e revela a descrição | Pendente |
| 02 | Cadastro e acesso | `/entrar`, `/cadastro`, `/cadastro/equipe` | Cartão em fundo gastronômico, alternância e revelar senha. Recuperação e login social pendentes | Captura 02 e cadastro complementar | Captura 02 e cadastro complementar | Cadastro, sessão, logout e controle de senha | Pendente |
| 03 | Business Hub | `/painel` | Cards por restaurante, busca, cadastro de unidade autenticado e progresso calculado. Faltam os demais indicadores comerciais | Captura 03 | Captura 03 | Cria segunda unidade na mesma conta e filtra estabelecimentos | Pendente |
| 04 | Dashboard | `/painel/[slug]` | Navegação agrupada, banner, atalhos e gráfico real de sete dias. Notificações e filtros do gráfico pendentes | Captura 04 | Captura 04 | Valores e lista de sete dias verificados com registros no banco de testes | Pendente |
| 05 | Catálogo | `/painel/[slug]/catalogo` | Grade com fotos, filtros, ordenação, paginação e edição independente. Edição em lote pendente | Captura 05 | Captura 05 | Busca e entrada no editor. Exportação coberta pela regressão do catálogo | Pendente |
| 06 | Editor de produtos | `/painel/[slug]/catalogo/novo` e `/painel/[slug]/catalogo/[produto]` | Seções para campos existentes, foto e estado salvo. Dados alimentares dedicados e histórico de edição pendentes | Captura 06 | Captura 06 | Persiste produto, preserva campos ao alternar seções e sinaliza campo inválido | Cloudinary real e Android físico pendentes |
| 07 | Smart Import | `/painel/[slug]?secao=importar` | Cartões de origem, revisão e rascunhos. Importação remota por link autorizada pendente | Captura 07 | Captura 07 | Seletor por origem, planilha, OCR e reversão cobertos pelo CI | Pendente |
| 08 | Theme Studio | `/painel/[slug]?secao=tema` | Biblioteca, prévia com produtos publicados e controles com alternância no celular. Versões, agendamento e temas comemorativos pendentes | Captura 08 | Captura 08 | Prévia com produto real do banco de teste e persistência de temas na regressão | Pendente |
| 09 | WhatsApp e robô | `/painel/[slug]?secao=whatsapp` | Modo manual e simulador com conversa. Embedded Signup e editor de fluxo versionado pendentes | Captura 09 | Captura 09 | Simula uma resposta com as regras existentes | Conexão oficial pendente |
| 10 | Mercado Pago e assinaturas | `/painel/[slug]/pagamentos`, `/painel/[slug]/planos` e `/planos` | Central sandbox separada de plano e uso. Recorrência comercial pendente | Captura 10 do sandbox | Captura 10 do sandbox | Exibe ausência de conta no teste. Callback encaminha para a central após autorização | OAuth real, Pix, cartão e webhook pendentes |
| 11 | Pedidos e cozinha | `/painel/[slug]/pedidos` e `/painel/[slug]/cozinha` | Kanban de leitura, filtros e itens. Ações protegidas continuam na cozinha. Roteirização pendente | Captura 11 do Kanban | Captura 11 do Kanban | Pesquisa por etapa e exibe itens do pedido de teste | Pendente |
| 12 | Cardápio público | `/cardapio/[slug]`, `/checkout/[slug]` | Tema, fotografias, carrinho e checkout existentes com acabamento visual nesta revisão. Temas sazonais pendentes | Captura 12 | Captura 12 | Produto visível e envio ao carrinho. Regressão cobre totais e cupons | Checkout sandbox ao vivo pendente |

## Comparação

A composição da landing e autenticação usa fundos escuros, violeta e laranja, fotografia gastronômica e um foco por tela. O Hub e o catálogo passam a usar cartões com imagem, a prévia do tema fica entre a biblioteca e os controles em telas largas, e as etapas do Kanban usam cores acompanhadas de rótulos. O cardápio continua a usar a identidade configurada pelo restaurante. A comparação visual indica aderência parcial. O editor apresenta menos seções que a referência, o fluxo do robô não tem editor gráfico e a central financeira mostra apenas o estado verificado do sandbox.

As capturas extras cobrem cadastro de estabelecimento, checkout, estoque, configurações e mídia. Roteirização, aplicativo do entregador, editor visual do robô e temas comemorativos dependem dos respectivos módulos. As capturas nunca usam dados remotos de restaurantes, tokens ou contas reais do Mercado Pago.

## Integrações e operação

O código passa o resultado do OAuth já validado para a rota de pagamentos, preservando estado de uso único, proprietário autenticado e verificações do sandbox. A etapa exata que falhou no provedor continua sem evidência remota nesta revisão. Compra, assinatura, publicação e alterações de infraestrutura estão fora da execução do CI. A revisão não requer nova migração.
