# Banco de dados

O banco oficial é Neon PostgreSQL. Drizzle usa node-postgres e migrações SQL versionadas. O PostgreSQL local é usado para desenvolvimento e testes descartáveis. Cada implantação deve apontar para a branch Neon correspondente e usar credenciais próprias.

## Conexões

Obtenha no painel Neon a conexão PostgreSQL da branch, do banco e do papel corretos. Ative **Connection pooling** ao obter `DATABASE_URL` para o aplicativo Node. Para `DATABASE_MIGRATION_URL`, desative o pooling e use a conexão direta com um papel de migração. O aplicativo exige host Neon remoto e valida o certificado TLS. No ambiente Worker, use Hyperdrive ligado ao endpoint direto do Neon.

Confira o destino no painel Neon antes de executar a migração. Passe a variável de migração ao processo ou defina em `.env.local` e rode `npm run db:migrate` com os segredos no ambiente. Use `npm run db:generate` para gerar alterações e revise o SQL antes de aplicar. CI aplica todo o histórico em PostgreSQL descartável.

## Consistência

Associações de usuários e consultas com tenant limitam o acesso a dados privados. Chaves compostas preservam os vínculos de categoria, produtos, pedidos e pagamentos no mesmo tenant. O pedido guarda número, hash de idempotência, preços, descontos, frete, total e itens com opções. A numeração e as reservas são serializadas por restaurante com advisory lock de transação. Gatilhos protegem alterações nos valores e itens registrados. RLS e uma política de retenção de dados ainda precisam de validação antes da produção.

O estoque disponível desconta os pedidos pendentes dentro do prazo. A confirmação válida baixa estoque na mesma transação da liberação. Pagamento tardio ou com estoque insuficiente fica em revisão no painel financeiro.

## Ambientes, consumo e recuperação

- Use branches isoladas para desenvolvimento e homologação. Reservar branch ou projeto separado para produção evita misturar credenciais e dados de teste.
- Revise o painel de uso do Neon para computação, armazenamento, branches e transferência. Compare as métricas com a franquia atual e registre a decisão antes de conectar infraestrutura remota.
- Antes de migrar homologação, confirme o histórico de restauração disponível e crie uma branch temporária no ponto pré-migração quando a franquia permitir. Teste a restauração criando uma branch em paralelo e verifique as migrações e os pedidos antes de trocar a URL.
- Para cópia lógica, use ferramentas PostgreSQL compatíveis, conexão direta e armazenamento com controle de acesso. Teste a recuperação em uma branch isolada. A restauração e a política de cópias ainda não foram exercitadas em Neon remoto.

- [Pooling no Neon](https://neon.com/docs/connect/connection-pooling)
- [Planos do Neon](https://neon.com/docs/introduction/plans)
- [Recuperação no Neon](https://neon.com/docs/introduction/branching)

## Recomendações no cardápio

A consulta usa somente as tabelas existentes de pedidos, pagamentos, itens e produtos. O histórico de compras é filtrado por estabelecimento, aprovação de pagamento e estado operacional elegível. O resultado público contém IDs de produtos e suporte agregado. A reformulação do consumidor não introduz migrações.

## Conta do consumidor

A migração aditiva `0026_contas_consumidor` cria conta, sessão, endereço, favorito e vínculo com pedidos. As referências compostas exigem o mesmo estabelecimento. A coluna `orders.consumer_private` preserva acesso restrito mesmo após a exclusão do perfil. Pedidos anteriores conservam o comportamento de visitante e não são associados por e-mail. A migração concede privilégios mínimos nas cinco tabelas quando o papel de homologação já existe. Em um banco recém-criado, aplique a matriz de permissões atual ao provisionar o papel.
