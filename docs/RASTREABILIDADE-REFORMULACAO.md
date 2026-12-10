# Rastreabilidade da reformulação oficial

A numeração acompanha as 40 seções da especificação oficial. A coluna de evidência indica a cobertura atual. CI e testes com dados descartáveis cobrem execução local. O fluxo comercial remoto permanece sujeito aos critérios da seção 37.

| Seção e requisito | Implementação e arquivos | Evidência e pendências |
| --- | --- | --- |
| 01. Produto de cardápio e automação | `src/app/page.tsx`, `cardapio`, `checkout`, `painel` | Compra, administração e operação em partes. Comercialização completa pendente |
| 02. Execução, preservação e segurança | `SECURITY.md`, `ENVIRONMENT.md`, PR #2 | CI em rascunho, sem operações de produção |
| 03. Auditoria inicial | `TEST_REPORT.md`, `INTEGRATIONS.md` | Inventário de integrações e baseline do PR |
| 04. Áreas comercial, consumidor, restaurante e superadmin | `src/app/{page,cardapio,painel,admin}`, `lib/access.ts` | Regressão de acesso e isolamento. Suporte administrativo completo pendente |
| 05. Tecnologias e hospedagem | `package.json`, `open-next.config.ts`, `wrangler.homologacao.jsonc` | Builds Next.js e OpenNext e Workerd local. Revisão comercial dos termos dos provedores pendente |
| 06. Jornada completa de compra | `cart.tsx`, `checkout/actions.ts`, `lib/orders.ts`, `api`, `painel/[slug]/cozinha` | Playwright cobre compra local até revisão e acompanhamento simulado. Pagamento, confirmação WhatsApp e impressão reais pendentes |
| 07. Cardápio mobile-first | `cardapio/[slug]/page.tsx`, `cart.tsx`, `ultimate.css` | Capturas mobile e desktop, busca, ofertas, favoritos e carrinho. Câmera em Android e auditoria visual ampla pendentes |
| 08. Identidade da loja | `menu-theme-editor.tsx`, `restaurant-brand.tsx`, `lib/menu-theme.ts` | Regressões de persistência, prévia e temas. Versões, segmentação comercial completa e publicação agendada pendentes |
| 09. Catálogo e mídia | `painel/[slug]/catalogo`, `forms.tsx`, `lib/catalog.ts` | Produtos, categorias, opções, estoque e fotos cobertos. Edição em lote e taxonomia complementar pendentes |
| 10. Importação | `catalog-csv-form.tsx`, `pdf-catalog-input.tsx`, `lib/smart-import.ts` | PDF, OCR de imagem, CSV, XLSX e correção em prévia seguidos de rascunhos. Extrair imagens incorporadas e adicionais não estruturados permanece parcial |
| 11. Inteligência comercial | `lib/menu-discovery.ts`, `lib/catalog-insights.ts`, `painel/[slug]/rentabilidade` | Sugestões de compras conjuntas e rentabilidade com dados reais. Smart Hours, promoção e descrição assistida pendentes |
| 12. Carrinho e preços | `cart.tsx`, `checkout/[slug]/review.tsx`, `lib/checkout.ts` | Preços, opções, estoque, cupons, entrega e recuperação na regressão. Separação de opções por unidade pendente |
| 13. Conta do consumidor | `cardapio/[slug]/conta`, `consumer-accounts.ts`, `consumer-data.ts`, `0026_contas_consumidor.sql` | Cadastro, sessão, recuperação por código, endereços, favoritos, histórico, repetição e exclusão testados. Fidelidade, exportação de dados e cupons na conta pendentes |
| 14. Checkout | `checkout/actions.ts`, `checkout/[slug]`, `pedido/[id]` | Integração com conta e endereço salvo. Sandbox real de Pix e cartão pendente |
| 15. Conexão Mercado Pago | `lib/mercado-pago`, `api/mercado-pago`, `mercado-pago-settings.tsx` | Testes locais de validação, webhook e erros. Autorização ao vivo de vendedor exige sessão autorizada |
| 16. Robô WhatsApp | `api/whatsapp/webhook`, `lib/whatsapp`, `whatsapp-guide.tsx` | Regras e simulador testados. Fluxo visual e entrega oficial pendentes |
| 17. Configuração WhatsApp | `whatsapp-guide.tsx`, `WHATSAPP_SETUP.md`, `budget-settings.tsx` | Contato e orçamento existentes. Embedded Signup, autorização e mensagens reais pendentes |
| 18. Central de pedidos | `painel/[slug]/pedidos`, `painel/[slug]/cozinha`, `lib/kitchen.ts` | Kanban, filtros e transições protegidas. Operação presencial completa e roteirização pendentes |
| 19. Impressão | `painel/[slug]/impressao`, `api/print-agent`, `agents` | Fila e credenciais por agente testadas com simulação. Hardware, impressão real e roteamento completo pendentes |
| 20. Promoções e cupons | `forms.tsx`, `lib/catalog.ts`, `lib/coupons.ts`, `painel/[slug]/planos` | Promoções agendadas e cupons validados no checkout. Segmentação de campanhas pendente |
| 21. Estúdio de marketing | `menu-theme-editor.tsx`, `painel/[slug]/imagens` | Ferramentas de mídia e personalização parciais. Criativos, editor de peças e exportação pendentes |
| 22. Entregas | `store-service.tsx`, `checkout/[slug]`, `lib/orders.ts` | Entrega e retirada, endereço salvo e taxa fixa. Zonas, mapa, roteirização e despacho aprimorado pendentes |
| 23. Fidelidade | Histórico persistente em `consumer_orders` | Pontuação, resgate e reversão de pontos pendentes |
| 24. QR Code | `menu-share.tsx` e cardápio público | QR e link existentes. Métricas por campanha pendentes |
| 25. Painel do restaurante | `painel/[slug]/workspace-nav.tsx` e centrais | Capturas premium e testes de permissões. Central de clientes, campanhas e relatórios completos pendentes |
| 26. Onboarding | `painel/[slug]/setup-guide.tsx`, `RESTAURANT_USER_GUIDE.md` | Progresso persistente e integrações opcionais. Seleção de segmento e pedido de teste guiado pendentes |
| 27. Página comercial | `src/app/page.tsx`, `planos` | Landing, acesso e comparação existentes. Contratação de ponta a ponta pendente |
| 28. Planos e assinaturas | `lib/billing.ts`, `planos`, `painel/[slug]/planos`, `admin` | Dados e cálculo existentes. Alinhar Start, Pro e Premium, limites no backend e contratação recorrente autorizada |
| 29. Superadmin | `src/app/admin`, `lib/platform-admin.ts` | Autorização e relatório testados. Suporte central, auditoria abrangente e monitoramento de integrações pendentes |
| 30. Persistência | `schema.ts`, `drizzle`, `DATABASE.md` | Migrações aditivas e chaves compostas verificadas em PostgreSQL descartável. Neon remoto não migrado nesta revisão |
| 31. Trabalho assíncrono | `print_jobs`, `message_reservations`, `api/internal/finance` | Fila de impressão, reconciliação e reserva existentes. Alertas e recuperação externa pendentes |
| 32. Segurança e LGPD | `session.ts`, `consumer-accounts.ts`, `password.ts`, `SECURITY.md`, `privacidade` | Escopo por loja, revogação, hash e exclusão da conta testados. Exportação e política operacional de retenção pendentes |
| 33. Variáveis e credenciais | `.env.example`, `ENVIRONMENT.md`, `INTEGRATIONS.md` | Sem alterações de credenciais e flags. Rotação das credenciais temporárias ou expostas depende do responsável |
| 34. Desempenho e visual | `ultimate.css`, `cart.tsx`, `catalog-ocr.worker.ts` | Capturas responsivas e uso de worker para OCR. Métricas no Worker remoto e auditoria WCAG amplas pendentes |
| 35. Testes obrigatórios | `tests`, `.github/workflows/ci.yml` | Vitest, Playwright, ESLint, TypeScript, builds, banco local, Workerd e npm audit. Equipamento e provedores fora do CI local |
| 36. Fases de execução | PR #2, `CHANGELOG.md`, esta matriz | Etapas de consumidor e importação. Outros blocos continuam com pendências |
| 37. Aceitação ponta a ponta | `PRODUCTION_CHECKLIST.md`, `TEST_REPORT.md` | Homologação integral pendente de demonstração com provedores e impressora |
| 38. Documentação e entrega | `README.md` e guias no repositório | Documentação versionada, evidências no PR |
| 39. Relatório | Esta matriz e `TEST_REPORT.md` | Estado por requisito e evidências. Sem percentual arbitrário da reformulação |
| 40. Continuidade | PR #2, commits da branch de reformulação | Incrementos funcionais. Produção e integrações reais fora da validação automatizada |
