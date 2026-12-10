# Central de impressão

O proprietário registra uma impressora por setor e seleciona bobina de 58 ou 80 mm. A chave é exibida uma vez e deve ficar no gerenciador local. O agente usa exclusivamente HTTPS com o FoodFlow. Cada chave alcança apenas a fila da impressora associada.

No computador do restaurante com Node.js, configure `FOODFLOW_PRINT_ORIGIN` e `FOODFLOW_PRINT_TOKEN`. Escolha **uma** saída:

| Saída | Configuração |
| --- | --- |
| Rede local ESC/POS | `FOODFLOW_PRINT_TCP_HOST` com IPv4 privado e `FOODFLOW_PRINT_TCP_PORT` opcional, padrão 9100 |
| USB com CUPS | Instale a impressora e configure uma fila que aceite dados ESC/POS sem conversão, depois use `FOODFLOW_PRINT_CUPS_QUEUE` |

Execute `node agents/escpos.mjs --test=58` ou `node agents/escpos.mjs --test=80` com as variáveis de saída configuradas para testar o envio local. Para consumir a fila, execute `node agents/escpos.mjs`. Habilite `FOODFLOW_PRINT_CUT=true` somente em modelos com guilhotina compatível. O agente usa texto ASCII para evitar depender da tabela de caracteres do dispositivo.

A opção automática enfileira uma cópia completa para cada impressora automática ativa quando o pedido é aprovado e liberado à cozinha. O setor identifica o destino. O roteamento por item para setores diferentes ainda depende de configuração de setores no catálogo.

O histórico distingue envio ao dispositivo, falha e resultado incerto. Quando a conexão não chega a abrir, são feitas até três tentativas no total. Depois que há possibilidade de envio, a fila aguarda revisão para evitar duplicar papel. “Enviado à impressora” significa que o sistema aceitou os bytes ou a fila CUPS aceitou o trabalho. Confira o papel antes de reimprimir. A revogação encerra novas consultas do agente, e a impressão manual pelo navegador segue disponível.

A base avaliada foi [node-thermal-printer](https://github.com/Klemen1337/node-thermal-printer), licença MIT. Esta primeira implementação usa Node.js, TCP e CUPS, sem dependência adicional. Windows com USB direto exige um adaptador futuro. Faça o teste no hardware antes de liberar automação para o estabelecimento.

Cada agente consulta a fila a cada 30 segundos, cerca de 2.880 requisições por dia se ligado continuamente. Meça o consumo real de Workers e consultas Hyperdrive antes de registrar vários agentes na conta gratuita.
