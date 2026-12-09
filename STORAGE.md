# Armazenamento de imagens

O Neon guarda referências, URLs e metadados. Os binários permanecem no provedor de objetos. URLs HTTPS existentes continuam funcionando.

Cloudflare R2 Standard tem franquia publicada de 10 GB-mês, 1 milhão de operações Classe A e 10 milhões de operações Classe B. A ativação requer adicionar a assinatura R2 e concluir o checkout da conta. Excedentes são tarifados. Por causa da exigência de investimento inicial zero, nenhum bucket ou assinatura foi criado.

Cloudinary Free é uma alternativa com 25 créditos mensais e cadastro sem cartão segundo a página oficial. O uso real depende da conta, dos termos, das regras de atualização e do volume combinado de transformação, armazenamento e entrega. A galeria tem adaptador opcional Cloudinary, desativado até configurar segredos. Nenhum ambiente ou upload externo foi criado durante esta entrega.

A galeria valida MIME declarado, tipo de arquivo, dimensões e tamanho, assina as operações no servidor e solicita WebP limitado a 1600 pixels mais miniatura. As referências são de um estabelecimento. Arquivos em uso no cardápio ou em pedidos preservados não podem ser excluídos pelo painel.

Use `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET` no ambiente de homologação para validar upload, conversão, miniaturas e exclusão. Confira a retenção e as métricas de créditos antes de ativar em produção.

- [Preços de R2](https://developers.cloudflare.com/r2/pricing/)
- [Ativação de R2](https://developers.cloudflare.com/r2/get-started/)
- [Planos Cloudinary](https://cloudinary.com/pricing)

## Opção Neon em homologação

O Neon Object Storage publica 5 GB por projeto no Free. Os objetos acompanham a branch, mas o armazenamento é regional e não oferece CDN própria. O R2 Standard anuncia 10 GB-mês e franquias de operações, com ativação via assinatura. Cloudinary continua disponível para transformação WebP e miniatura. O adaptador Neon preserva o formato original validado e usa a mesma imagem em tamanho reduzido na galeria. Nenhum dos provedores foi provisionado nesta entrega.

Para validar Neon, abra o armazenamento da branch **homologacao**, crie um bucket dedicado com acesso `public_read` e gere uma credencial de escrita restrita a essa branch. Use o endpoint S3 da própria branch. Configure `MEDIA_PROVIDER=neon`, `FOODFLOW_ENVIRONMENT=homologacao`, `NEON_HOMOLOGATION_BRANCH_ID`, `NEON_STORAGE_ENDPOINT`, `NEON_STORAGE_BUCKET`, `NEON_STORAGE_ACCESS_KEY_ID` e `NEON_STORAGE_SECRET_ACCESS_KEY` no gerenciador. A galeria assina o upload no servidor e confirma acesso público sem credenciais antes de guardar a referência. O bucket deve conter exclusivamente fotos públicas do cardápio.

- [Neon Object Storage](https://neon.com/docs/storage/overview)
- [Configuração do S3 no Neon](https://neon.com/docs/storage/get-started)
