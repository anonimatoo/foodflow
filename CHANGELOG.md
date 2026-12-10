# Histórico

## 0.1.0

- Cadastro de restaurante e conta do proprietário.
- Sessões com revogação, limite de tentativas e associação por restaurante.
- Cadastro de produtos e cardápio público.
- Migração inicial e verificações automatizadas.
- Carrinho temporário por restaurante e revisão de preços no servidor, sem abertura de cobranças.
- Identidade visual por restaurante e link de contato pelo WhatsApp.
- Base transacional de pedidos com snapshot e numeração por restaurante.
- Conexão inicial de OAuth Mercado Pago com credenciais criptografadas, pendente de homologação externa.

## 0.2.0 — continuidade em homologação

- Conexão PostgreSQL com política de endpoints Neon, TLS e URL direta separada para migrações.
- Gerenciador de cardápio com categorias, opções, combos, promoções, estoque, edição rápida, duplicação, CSV e prévia.
- Cardápio com busca sem acentos, destaques, horários de Brasília, link e QR Code.
- Checkout de teste para retirada ou entrega, pedido como visitante, cálculo no servidor e registro imutável de valores e itens.
- Adaptadores de Pix e cartão no sandbox, webhook assinado, conciliação, cancelamento e reembolso integral de teste.
- Acompanhamento público e KDS com transições autorizadas.
- Galeria opcional de imagens com WebP e miniaturas.
- Base concorrente de orçamento e deduplicação de eventos para integração futura de mensagens.
- Build OpenNext, configuração Hyperdrive e teste local de leitura do PostgreSQL em Workerd.

## 0.3.0 — preparação da homologação remota

- Comandos Neon com proteção da branch de produção, validação TLS e SCRAM-PLUS e verificação de schema.
- Diagnóstico autenticado do Worker, cron financeiro e renovação de OAuth sandbox.
- Comissão sandbox restrita a vendedores elegíveis, integração opcional ao Object Storage e teste local do webhook da Meta.
- Base de atendimento em número de teste e lembrete manual dependente de autorização do comprador.

## 0.4.0 — checkout e monetização de homologação

- Identidade comercial e política de cancelamento no checkout, cupons por restaurante e limite de parcelas.
- Planos iniciais, administração, períodos de avaliação, recomendação e assinaturas PreApproval restritas ao sandbox.
- Diagnóstico Mercado Pago, rotação de chave, trilha financeira e expiração automática dos pagamentos de teste.
- Limite diário do orçamento de mensagens.

## 0.5.0 — retomada da homologação na Vercel

- Configuração Next.js para Vercel, runtime com Neon pooled isolado e diagnóstico HTTPS.
- Origem única configurável para cardápio, callback OAuth e webhook.
- Teste do total do checkout usa rótulo acessível do valor.
- Preço anual opcional, calculadora, histórico de estimativas e demonstrativo do superadministrador com exportação CSV.
- Recuperação voluntária de carrinho por link autenticado de 24 horas, sem disparo pelo WhatsApp.

## Continuidade FoodFlow Pro X

- Gestão de equipe por restaurante com vinculação de contas existentes, alteração de função, revogação de acesso e auditoria.
- Auditoria inicial de dez projetos open source com licenças, avisos públicos e condições de integração.
- Verificação HTTPS do Worker com página inicial e diagnóstico autenticado de banco antes de divulgar os endereços de integração.

## Comandas, documentos e Menu Scanner

- Comanda de cozinha em 58 e 80 mm e relatório financeiro administrativo com impressão e opção de salvar PDF pelo navegador.
- Extração local de texto de cardápios PDF, correção manual e importação como rascunho, com verificação de duplicidade por restaurante.
- Preflight de token e permissões de leitura Cloudflare para o executor de homologação.
- Primeira visão do Financial Guard no painel de pagamentos, com evidências de confirmação incompleta ou pedido bloqueado para a cozinha.
- Indicador de atraso na cozinha e ordenação opcional pela maior demora em relação à meta de preparo registrada.

- Simulador de margem de contribuição com custo por porção, embalagem, desconto, taxas, impostos e comissão informados.
- Central de impressão com agente ESC/POS local, registro por setor, fila persistente, retentativas, controle de duplicidade, histórico e reimpressão pelo proprietário.
- Diagnóstico de homologação com estados redigidos, verificação remota de leitura opcional e bloqueio explícito do endpoint Neon conhecido de produção.
- Estoque de ingredientes com mínimo, compras, saídas por consumo ou desperdício e histórico. Fichas por produto e cálculo por porção pelo último custo informado.
- Baixa automática de ingredientes da ficha ao liberar pedidos pagos. A composição é registrada no pedido, e a falta de saldo bloqueia a cozinha sem baixa parcial. Reembolsos não estornam ingredientes já consumidos.
- Inspeção explícita da identidade Neon e validação de timestamps e hashes das migrações remotas antes de aplicar mudanças.
- Configuração explícita do Worker de homologação, com binding Hyperdrive existente, verificação de papel PostgreSQL restrito e envio protegido de segredos sandbox.
- Exportação de saldos e último custo de compra de ingredientes em CSV por restaurante.

## Reformulação do consumidor

- Busca por categorias, ingredientes e opções do produto no cardápio público.
- Sugestões de complementos baseadas em compras confirmadas do restaurante.
- Edição de adicionais sem acrescentar unidades e subtotal estimado no carrinho.
- Revisão da taxa de entrega com os meios de pagamento desativados.
- Guia de configuração baseado em dados persistentes com progresso separado das integrações opcionais.

## Conta do consumidor e revisão de importações

- Cadastro e recuperação por código de uso único, perfil, endereços, preferências e favoritos por estabelecimento.
- Vínculo de pedidos à sessão autenticada, acompanhamento privado, repetição com preço atual e exclusão da conta.
- Filtro de ofertas no cardápio e correções confirmadas no Smart Import antes de gravar rascunhos.
