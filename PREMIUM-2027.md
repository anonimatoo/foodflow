# FoodFlow Pro X Premium 2027

A referência orientou a paleta violeta e laranja, a navegação em grupos, a abertura em banner, os atalhos e a área de indicadores. A interface mantém a identidade de cada estabelecimento e prioriza o banner cadastrado. A foto de fundo genérica é decorativa. O painel usa valores reais e indica quando faltam vendas. O gráfico cobre sete dias no fuso de São Paulo.

- A navegação anterior era uma lista única. A nova estrutura separa operação, catálogo, comercial e administração. Os atalhos respeitam as permissões existentes.
- Smart Import e Theme Studio têm telas dedicadas. Os formulários nos endereços anteriores continuam acessíveis. A prévia do Theme Studio continua usando as configurações persistidas por restaurante.
- O monitor de pedidos é somente leitura e usa até 50 pedidos do restaurante autenticado. São exibidos os estados operacional e financeiro. A execução da cozinha e as operações financeiras continuam nos módulos específicos.
- A Central WhatsApp inclui um simulador sem envio que executa as regras de resposta existentes. A conexão real, os templates e o editor de automação persistente com versões não fazem parte desta etapa. A central de pagamentos segue no sandbox.
- Os modos claro, escuro e automático afetam a administração. A aparência pública continua sob controle do tema do estabelecimento.

A etapa não acrescenta migrações, segredos, provedores ou assinaturas. Acrescenta uma consulta agregada ao painel e uma imagem WebP decorativa de cerca de 50 KiB. O custo incremental fixo é zero com os recursos existentes. CPU, tráfego de ativos e consumo de consultas precisam ser medidos na homologação antes de estimar excedentes.

Para uma publicação posterior com autorização, use o procedimento `scripts/publish-smart-import.sh` com o SHA completo da revisão aprovada. A auditoria de integração ao vivo, inclusive OAuth, WhatsApp, câmera Android e pagamentos, permanece separada da validação local. Consulte [Publicação do Smart Import](PUBLICACAO-SMART-IMPORT.md).
