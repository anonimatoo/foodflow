# Arquitetura

O App Router renderiza o site público e o painel. As Server Actions validam entradas com Zod. Drizzle envia consultas parametrizadas a PostgreSQL via node-postgres. O runtime validado é Node.js 24.

Restaurantes e contas são criados em uma transação com a associação de proprietário. O painel resolve o estabelecimento pela associação do usuário autenticado e usa o identificador resultante para consultar ou gravar produtos. O cardápio resolve o estabelecimento pela URL pública.

Preços são inteiros em centavos. Imagens são URLs HTTPS fornecidas pelo restaurante e carregadas pelo navegador. A interface usa Tailwind e Lucide.

O carrinho usa armazenamento por sessão do navegador e por endereço do cardápio. A revisão envia apenas IDs e quantidades. O servidor rejeita itens fora do restaurante, aplica os limites de quantidade e recalcula subtotais com os preços do banco.

O módulo de pedidos grava snapshots e aloca a numeração em transação. A solicitação repetida com a mesma chave recupera o registro anterior. Uma alteração do valor conferido pede nova revisão. A operação está coberta no banco e ainda não está exposta para finalizar compras no checkout.

O módulo OAuth processa somente o sandbox e vincula o vendedor ao estabelecimento. A conexão é um passo de configuração e a conciliação financeira continua pendente.

O catálogo pode ter opções com preço calculado no servidor. O checkout recota os itens em transação e mantém o pedido separado do pagamento. A camada Mercado Pago registra a evidência de sandbox e faz o KDS avançar somente após verificar valor, vendedor, método e prazo. O cliente acompanha pelo site e a cozinha atualiza os dados periodicamente sem consultar o provedor a cada atualização.

Consulte [Armazenamento](STORAGE.md) para a integração de mídia e [Mercado Pago](MERCADO-PAGO.md) para o fluxo financeiro.

O checkout continua próprio. O cartão usa o Card Payment Brick oficial para tokenização e o backend cria o pagamento com a credencial OAuth do vendedor. O Pix usa a API de pagamentos com valor calculado no servidor. A adoção de um Payment Brick unificado depende de homologar as interações entre métodos, OAuth, split e limites de parcelamento no ambiente existente. Os webhooks e a conciliação aplicam a mesma evidência financeira antes de liberar o pedido.

As cobranças de assinatura são separadas dos pagamentos do cardápio. A assinatura usa a autorização hospedada PreApproval da plataforma em sandbox, e os pedidos dos restaurantes continuam vinculados a seus próprios vendedores. A confirmação do provedor exige correspondência de referência, conta recebedora e preço. A estimativa exibida pelo Smart Pricing não grava alterações no contrato.

## Descoberta no cardápio público

A consulta de sugestões considera até 200 pedidos confirmados dos últimos 90 dias por estabelecimento e retorna até 48 pares repetidos em pelo menos dois pedidos. A leitura usa relações e filtros pelo mesmo restaurante e expõe apenas IDs do catálogo e contagens agregadas. Uma falha nessa consulta mantém o cardápio navegável. O cliente aplica os pares aos itens do carrinho e limita a interface a três sugestões disponíveis.

O subtotal imediato é uma estimativa a partir do catálogo recebido. A revisão consulta o catálogo no servidor e a criação do pedido verifica novamente preços, opções, estoque, cupom, taxa e idempotência. O guia de configuração usa dados persistentes do estabelecimento. A conexão de teste, o telefone cadastrado e o agente de impressão são indicadores distintos.
