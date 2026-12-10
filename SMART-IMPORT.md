# Smart Import

O fluxo aceita CSV do modelo FoodFlow, JSON estruturado, a primeira aba de XLSX e PDF com texto selecionável ou texto colado. O PDF e a planilha são processados no navegador. A importação exige revisão e confirma apenas novos rascunhos. Duplicidades por nome normalizado são exibidas antes da confirmação e podem ser ignoradas com autorização explícita. Um mesmo conteúdo normalizado não cria um segundo lote no mesmo restaurante.

Para XLSX e JSON use os campos `nome` e `preco`. Os campos opcionais são `categoria`, `descricao`, `ingredientes`, `imagem`, `estoque`, `posicao`, `destaque`, `opcoes`, `combo`, `preco_promocional`, `inicio_promocao` e `fim_promocao`. O JSON usa uma lista de objetos. A planilha usa uma linha de cabeçalhos. Os preços podem ser números ou textos como `R$ 1.234,56`. As datas de promoção devem incluir fuso. Use apenas endereços HTTPS de fotografias cuja utilização foi autorizada pelo titular. A importação guarda a URL e não busca arquivos de imagem.

O XLSX é processado em um worker separado, com limite de 2 MiB de arquivo, 120 entradas, 8 MiB expandidos e 10 segundos. O PDF tem teto de 10 MiB, 15 páginas e 15 segundos de leitura. O lote validado aceita até 200 itens e 128 KiB depois da extração. Registros inválidos precisam de correção antes da confirmação.

O histórico guarda o formato, o autor, a data e o conteúdo de referência da operação. Ao desfazer, apenas rascunhos intactos, sem fichas e sem pedidos vinculados, são retirados da listagem comercial. O histórico, as categorias e os itens alterados são preservados. A publicação continua explícita.

Importação de URLs, integrações com APIs de terceiros e OCR de fotografias ou páginas digitalizadas seguem pendentes. Tesseract.js é uma alternativa para OCR local em worker. Antes de ativá-lo, é preciso medir memória e tempo em Android com modelos versionados e limitar resolução, páginas e duração. A coleta por URL exige fontes autorizadas e revisão de DNS, IP, redirecionamentos e limites antes de habilitar qualquer acesso remoto.

A implantação de homologação desta revisão requer as migrações `0024_smart_import` e `0025_temas_cardapio` e a atualização da matriz de permissões do papel restrito por meio do procedimento de homologação existente. As migrações acrescentam histórico de lotes, retirada lógica de rascunhos e tema por estabelecimento. O CI aplica as migrações em banco descartável.

O seletor no cadastro e na edição utiliza os bindings do Worker e a configuração local como alternativa no desenvolvimento. O envio pelo formulário adiciona as fotos à galeria e as seleciona no produto. Clique em salvar para persistir o vínculo. A validação do provedor remoto deve usar o Cloudinary Free já configurado e testar ao menos um telefone Android real.
