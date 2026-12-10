# Armazenamento de fotos

| Provedor | Franquia e compromisso financeiro | Integração e operação |
| --- | --- | --- |
| Cloudinary Free | 25 créditos mensais compartilhados por armazenamento, distribuição e transformações. A página oferece cadastro gratuito sem cartão. Revise os limites de consumo no painel antes de publicar. | Adaptador já existente, upload assinado pelo Worker, distribuição por CDN, WebP e miniatura transformada. É a primeira opção para um piloto sem plano pago. |
| Cloudflare R2 Standard | 10 GB-mês, um milhão de operações Classe A e dez milhões Classe B por mês na franquia. A ativação exige checkout da assinatura e excedentes são faturáveis. | Binding nativo dos Workers. O R2 armazena objetos e a transformação exige um processo separado. Adequado se houver autorização para a assinatura. |
| ImageKit Free | 3 GB de armazenamento DAM e 20 GB de banda no plano anunciado. Confirme as condições do cadastro e do excedente na conta escolhida. | CDN com redimensionamento de imagens e API de gestão. Exige novo adaptador e credenciais. |
| Supabase Free | A página anuncia 1 GB de armazenamento e 5 GB de egress, além de franquia separada de egress em cache. Verifique as condições para projetos gratuitos e upgrades. | API HTTP de Storage, políticas por bucket e distribuição pública. Exige projeto e adaptação adicionais. |
| Neon Object Storage | Os termos de disponibilidade e franquia dependem da conta, do projeto e da oferta aplicável. Verifique se o armazenamento da branch de homologação já está disponível antes de criar recursos. | O adaptador atual faz upload assinado e exige que o objeto se torne legível pelo endereço HTTPS. O navegador gera WebP antes do envio. |

- [Cloudinary](https://cloudinary.com/pricing)
- [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/)
- [Ativação do R2](https://developers.cloudflare.com/r2/get-started/)
- [ImageKit](https://imagekit.io/plans/)
- [Supabase](https://supabase.com/pricing)
- [Neon Object Storage](https://neon.com/docs/guides/neon-object-storage)

O limite da aplicação é de 40 imagens por restaurante. Cada objeto enviado tem até 768 KiB e passa por validação de tipo, dimensões e tamanho no servidor. Um produto pode exibir até seis fotos ordenadas da própria galeria. O upload é serializado por restaurante para aplicar a quota em requisições concorrentes. A quota local limita o armazenamento de arquivos do aplicativo. Leituras de CDN, cópias derivadas e consumo compartilhado são medidos pelo provedor.

A única preparação externa para testar o caminho Cloudinary ao vivo é disponibilizar uma conta **Free** autorizada e adicionar seus três valores no gerenciador do Worker de homologação, em `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` e `CLOUDINARY_API_SECRET`. A configuração padrão usa Cloudinary. Se houver outro `MEDIA_PROVIDER` ativo na homologação, confira se o serviço correspondente já está provisionado antes de alterar a variável. Preserve os segredos financeiros e recuse a ativação paga. A migração `0023` acompanha a implantação desta versão e deve ser aplicada somente ao ambiente expressamente autorizado.

Na homologação, envie dois arquivos de teste, recorte um, confira as miniaturas, escolha a ordem em um produto e abra o cardápio público. Desassocie uma foto e exclua o objeto de teste. Confira o consumo no painel do provedor. O CI usa PostgreSQL descartável e respostas simuladas do serviço. Nenhuma conta ou objeto remoto foi criado pelo trabalho de desenvolvimento.
