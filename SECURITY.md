# Segurança

Senhas recebem salt aleatório e hash scrypt. Sessões usam tokens aleatórios de 256 bits e armazenam apenas o hash do token no banco. Cookies são HttpOnly, SameSite=Lax e Secure em produção. Uma nova autenticação troca o token no navegador, e sair revoga a sessão no banco.

O painel consulta a associação para cada acesso. Alterações no cardápio exigem o papel de proprietário ou gerente. O limite atual de login é de dez tentativas em quinze minutos por e-mail. As Server Actions mantêm a verificação de origem fornecida pelo Next.js.

Antes de operar com dados de clientes, falta validar limitação de tráfego por origem no perímetro, recuperação e verificação de conta, CSP para scripts, RLS, retenção, trilha de auditoria e procedimentos de backup, restauração e rotação.

O checkout valida item, opção, disponibilidade e valor no banco. O webhook exige assinatura e verificação pelo vendedor associado. O KDS consulta somente pedidos financeiramente confirmados e valida a transição no servidor. O link de acompanhamento usa UUID de alta entropia e pode ser lido por quem tiver o endereço. Evite registrá-lo nos logs de infraestrutura.

A integração financeira rejeita credenciais de produção. Os dados completos de cartão ficam no Brick. O servidor não guarda o token do cartão nem a identificação auxiliar. A homologação deve usar dados pessoais fictícios. Políticas de retenção e procedimentos para atendimento dos titulares precisam de revisão antes de usar dados reais.

A verificação local de credenciais usa exclusivamente segredos do ambiente. Nunca transfira tokens recebidos por chat para o ambiente. Revogue e substitua credenciais expostas, inclusive de teste. O painel do superadministrador autoriza apenas UUIDs de usuários autenticados e explicitamente selecionados, evitando elevação de privilégio por cadastro com e-mail de terceiros.

## Dados públicos e estimativas

A pesquisa usa os dados públicos do catálogo. O cardápio recebe somente pares agregados entre produtos elegíveis do próprio estabelecimento. O subtotal estimado exibido pelo navegador não autoriza cobranças. O backend continua validando valores, quantidades, disponibilidade, desconto, taxa e idempotência antes de criar um pedido.

## Conta do consumidor

O cookie da conta do consumidor tem nome separado da sessão administrativa, é HttpOnly e tem escopo por estabelecimento na consulta ao banco. Senhas usam scrypt e tokens de sessão e recuperação são gravados somente como hashes. O código de recuperação tem alta entropia, é mostrado na criação e após a troca, e funciona uma vez. A troca revoga as sessões anteriores. Esse fluxo não envia e-mail nem confirma domínio de um endereço de e-mail. Sem o código, a recuperação automatizada fica indisponível.

O histórico vincula apenas pedidos criados durante uma sessão autenticada e fica privado mesmo que alguém obtenha o UUID do pedido. A exclusão confirma a senha e remove conta, endereços, favoritos, sessões e vínculos. O pedido operacional pode ser retido por obrigações legais e não volta a ser público após a exclusão.
