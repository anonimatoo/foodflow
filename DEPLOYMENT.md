# Implantação

O GitHub usa `main` para produção, `homologacao` para validação e `feature/*` para desenvolvimento. O CI executa verificações sem provisionar serviços. A implantação depende de homologação, segredos e autorização.

O preflight verificou Node.js 24, npm 11, Git e o acesso ao GitHub. As licenças declaradas pelos pacotes centrais são MIT para Next.js, React, pg e Vitest e Apache-2.0 para Drizzle ORM. O driver PostgreSQL e o build Next.js foram escolhidos para validar localmente primeiro. O adaptador Cloudflare/OpenNext e a conexão Neon remota ainda precisam de validação.

Na consulta inicial, Neon oferecia franquia gratuita de computação, e Workers Free indicava 100 mil requisições diárias. GitHub Actions em runners padrão de repositório público tem uso gratuito. Revise armazenamento, recuperação e egress do Neon e CPU, filas e objetos da Cloudflare antes de escolher o ambiente. Processamento financeiro do Mercado Pago e mensagens da Meta seguem tarifação própria. Nenhum serviço pago foi contratado.

- [Preços do Neon](https://neon.com/pricing)
- [Preços de Workers](https://developers.cloudflare.com/workers/platform/pricing/)
- [OpenNext para Cloudflare](https://opennext.js.org/cloudflare)
- [Cobrança do GitHub Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions)
- [Preços de WhatsApp Business](https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing)
