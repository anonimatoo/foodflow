# Segurança

Senhas recebem salt aleatório e hash scrypt. Sessões usam tokens aleatórios de 256 bits e armazenam apenas o hash do token no banco. Cookies são HttpOnly, SameSite=Lax e Secure em produção. Uma nova autenticação troca o token no navegador, e sair revoga a sessão no banco.

O painel consulta a associação para cada acesso. Alterações no cardápio exigem o papel de proprietário ou gerente. O limite atual de login é de dez tentativas em quinze minutos por e-mail. As Server Actions mantêm a verificação de origem fornecida pelo Next.js.

Antes de operar com dados de clientes, falta validar limitação de tráfego por origem no perímetro, recuperação e verificação de conta, CSP para scripts, RLS, retenção, trilha de auditoria e procedimentos de backup, restauração e rotação.
