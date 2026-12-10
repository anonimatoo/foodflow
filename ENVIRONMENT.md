# Configuração por ambiente

Use [.env.example](.env.example) para consultar os nomes e descrições. Esse arquivo é um modelo público. Os segredos operacionais de homologação ficam no gerenciador e, no terminal autorizado, no arquivo protegido `/root/.config/foodflow/homologacao.env`.

| Grupo | Local de configuração |
| --- | --- |
| Conexões Neon, token da Cloudflare e credencial de migração | Executor autorizado de publicação |
| Credencial de runtime do PostgreSQL | Hyperdrive, com papel restrito na branch de homologação |
| OAuth, gateway de teste, assinatura de webhooks, criptografia, Cloudinary e sonda | Segredos do Worker ou gerenciador indicado em cada guia |
| URLs públicas e flags | Arquivo Wrangler de homologação |
| Sessão da aplicação | Cookie seguro e sessão no banco. A configuração não depende de um token público de sessão |
| E-mail transacional, IA e fila externa | Nenhum serviço novo ativado nesta revisão |

A auditoria no executor teve acesso ao GitHub e à página pública da homologação. As credenciais administrativas e de integração verificadas por presença estavam indisponíveis nesse executor. O resultado se refere a esta sessão e não ao terminal Kali ou aos bindings do Worker. Antes de comercializar, revise o histórico de exposição das credenciais e siga a política de rotação em [Segurança](SECURITY.md).
