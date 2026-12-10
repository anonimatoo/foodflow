# Integrações do FoodFlow Pro

| Integração | Uso atual | Evidência e limite |
| --- | --- | --- |
| Neon e Hyperdrive | PostgreSQL multiempresa, conexão de runtime restrita e conexão administrativa separada | Migrações e papel exercitados no PostgreSQL descartável e Workerd. A conexão deste executor com o Neon remoto depende de credenciais autorizadas. [Neon](NEON.md) |
| Cloudflare Workers | Aplicação e rotas de homologação | A página pública existente respondeu HTTP 200 durante a auditoria. Essa resposta não identifica a revisão em tráfego nem confirma as integrações autenticadas. [Publicação](PUBLICACAO-SMART-IMPORT.md) |
| Mercado Pago | OAuth por restaurante, credencial criptografada, checkout Pix e cartão de teste, webhook, conciliação e reembolso sandbox | A suíte usa casos e respostas controladas. Autorização de vendedor, Pix, cartão e webhook no provedor dependem de sessão e execução sandbox. [Mercado Pago](MERCADO-PAGO.md) |
| WhatsApp Cloud API | Webhook autenticado, controles de orçamento e modos de consulta | O contato público e o simulador são independentes da conexão oficial. A entrega de mensagens precisa de conta Meta elegível e destinatário autorizado. [WhatsApp](WHATSAPP.md) |
| Cloudinary | Upload opcional e transformação de fotos | Testes locais simulam armazenamento. A seleção e captura em Android e o upload real ficam sob homologação controlada. [Mídia](MIDIA.md) |
| Agente de impressão | Fila persistente e chaves por dispositivo | Suíte simula o agente. Comanda física precisa de impressora e teste local no estabelecimento. [Impressão](PRINT-CENTER.md) |
| Vercel | Alternativa de homologação documentada | A infraestrutura ativa desta auditoria é o Worker. [Vercel](VERCEL.md) |

Os adaptadores, webhooks, credenciais, segredos e flags financeiras existentes não foram alterados nesta revisão. Esta etapa não introduz assinatura de serviço, provedor de IA ou fila gerenciada.
