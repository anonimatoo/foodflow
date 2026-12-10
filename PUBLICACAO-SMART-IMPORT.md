# Publicação do Smart Import em homologação

Use `scripts/publish-smart-import.sh` com o SHA completo informado no PR. A automação carrega `/root/.config/foodflow/homologacao.env` depois de conferir a revisão e as dependências. Ela só instala dependências se a árvore local estiver ausente ou incompatível com o lockfile.

A identificação do Neon exige o projeto, a branch `homologacao`, o endpoint direto e o banco registrados. As conexões existentes são reaproveitadas quando compatíveis. Se a administrativa estiver ausente, o script consulta a API Neon. A conexão pooled usa o papel restrito e a senha já configurada, quando disponível. Se a senha e a URL restrita estiverem ausentes, a recuperação depende de a API fornecer a URI do papel SQL. O script interrompe a execução se a API recusar essa consulta. As duas conexões exigem verificação TLS e SCRAM-SHA-256-PLUS. O papel administrativo fica restrito à leitura do histórico e à migração.

A migração exige correspondência por hash com o histórico e aceita os estados de 24 a 26 migrações. A trava de publicação PostgreSQL impede duas execuções simultâneas deste procedimento. A automação compila OpenNext uma vez, executa o dry-run, aplica apenas as migrações pendentes e verifica a matriz de privilégios pelo papel restrito. Confere a configuração do Hyperdrive existente e exige cache desativado. O Wrangler empacota os resultados do mesmo build ao validar e publicar.

A publicação grava o SHA com a tag oficial do Wrangler. Ao final são conferidos 100% do tráfego na versão esperada, cabeçalhos dos três arquivos essenciais de OCR, oito nomes de segredos, quatro flags de pagamento desligadas e a sonda autenticada do Worker com verificação da mídia. A revisão já ativa pula compilação, migração e publicação se o banco estiver íntegro. Se houver dúvida após um erro de rede ou de publicação, consulte novamente com o mesmo SHA para reconciliar o estado. Nenhum rollback automático de banco é executado.

## Aceitação funcional no Android

Use somente o Worker de homologação e dois restaurantes fictícios exclusivos com prefixo `qa-smart-`. Registre navegador, versão do Android, versão ativa do Worker, horários e resultados. Use uma foto criada para o teste, sem pessoas ou dados reais. Guarde capturas sem login, códigos de sessão ou credenciais.

| Teste | Evidência |
| --- | --- |
| Galeria e câmera | Abra o cadastro de um produto fictício. Selecione uma foto da galeria e capture outra pela câmera. Confira a prévia, o progresso, a miniatura na galeria, a ordem gravada e a imagem principal no cardápio público. Confirme o registro dos objetos no painel Cloudinary com o prefixo desse restaurante. |
| Exclusão controlada | Tente excluir uma foto ainda vinculada ao produto fictício e confirme a recusa. Desvincule a foto, salve o produto e exclua a mídia. Confira que a galeria e o painel Cloudinary registram a exclusão. Uma cópia em cache da CDN pode levar tempo para expirar. |
| Arquivo e lote | Use um XLSX ou JSON fictício com dois itens válidos e um repetido. Confira a marcação de duplicidade. Confirme a opção de ignorá-la, revise o histórico e envie o mesmo conteúdo novamente para confirmar que não cria outro lote. |
| OCR | Use uma foto e um PDF digitalizado com preço legível. Confira a revisão do texto antes de confirmar o rascunho. Ajuste o texto reconhecido se necessário. |
| Tema | Salve um tema no primeiro restaurante e abra o cardápio público em sessão separada. Confira a apresentação mobile e o estado do segundo restaurante. |
| Desfazer e isolamento | Edite um dos produtos fictícios após a importação. Retire o lote e confira que só rascunhos intactos desaparecem do catálogo. No segundo restaurante, confirme que o histórico, as fotos e o tema do primeiro não aparecem. |
| Limites e recursos | Durante os testes, confira CPU e ocorrências de limite no painel Workers, conexões no Hyperdrive e utilização do Cloudinary Free. O dry-run mede apenas o tamanho do pacote. |

As migrações são aditivas. A coluna de retirada inicia desativada para produtos anteriores, e o tema vazio conserva a apresentação anterior. A validação em PostgreSQL descartável exercita a migração a partir da versão 0023 com um produto legado e o papel restrito já existente. Os testes automatizados usam Chromium no runner e armazenamento simulado. As operações de câmera, Cloudinary real e telemetria precisam das evidências acima.
