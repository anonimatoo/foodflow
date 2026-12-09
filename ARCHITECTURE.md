# Arquitetura

O App Router renderiza o site público e o painel. As Server Actions validam entradas com Zod. Drizzle envia consultas parametrizadas a PostgreSQL via node-postgres. O runtime validado é Node.js 24.

Restaurantes e contas são criados em uma transação com a associação de proprietário. O painel resolve o estabelecimento pela associação do usuário autenticado e usa o identificador resultante para consultar ou gravar produtos. O cardápio resolve o estabelecimento pela URL pública.

Preços são inteiros em centavos. Imagens são URLs HTTPS fornecidas pelo restaurante e carregadas pelo navegador. A interface usa Tailwind e Lucide.
