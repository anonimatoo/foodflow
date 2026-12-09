# Banco de dados

O schema está em `src/lib/schema.ts`. As migrações SQL, snapshots e journal estão em `drizzle/`. Use `npm run db:generate` para gerar alterações. Revise o SQL e valide primeiro em um banco descartável ou de homologação.

As tabelas iniciais cobrem estabelecimentos, usuários, associações, sessões, limites de login e produtos. O isolamento usa filtros de tenant na aplicação. RLS, retenção automatizada e restauração operacional ainda precisam de implementação e validação.

Use um banco por ambiente e uma URL TLS fornecida pelo Neon quando o serviço for provisionado. Revise separadamente permissões de migração, credenciais da aplicação e política de backup antes da homologação.
