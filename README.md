# Santana Gestão 0.3

Sistema de testes para uma distribuidora de laticínios. O estoque é compartilhado pelos aparelhos autorizados. O site usa a conta ChatGPT para verificar a identidade e pede uma senha adicional do Santana Gestão. O repositório público contém somente o código, testes e definições das tabelas.

## Guia para o proprietário

1. Abra o site privado com a conta proprietária. Em Crie seu acesso, escolha um login de 3 a 32 caracteres com letras sem acentos, números, ponto, traço ou sublinhado. Crie e repita uma senha exclusiva de 9 a 128 caracteres. Guarde o código de recuperação que aparece uma única vez, em local seguro separado da senha.
2. Em Produtos e Fornecedores, cadastre exemplos fictícios. A versão 0.2 inicia uma base vazia. Ela mantém os testes antigos no armazenamento dos navegadores, sem importá-los nem exibi-los.
3. Em Funcionários, selecione Novo funcionário. Informe nome, e-mail usado no ChatGPT e perfil. A pessoa também precisa de acesso como visitante do site privado. O cadastro interno não envia convites. Evite conceder edição do site.
4. Cada pessoa entra com a própria conta ChatGPT e cria a senha do sistema. Para alterar a sua, clique nas iniciais no topo. Em um aparelho compartilhado use Sair da conta ao terminar.
5. Em Funcionários, clique em Gerenciar para trocar perfil, bloquear, reativar ou reiniciar login e senha. Essas ações invalidam as sessões antigas. Os últimos 50 eventos de acesso e gestão aparecem abaixo da equipe.

| Perfil | Acesso nesta versão |
| --- | --- |
| Administrador | Proprietário, catálogo, fornecedores, equipe, auditoria e toda a movimentação |
| Estoque | Consulta operacional, entrada com custo informado e saída por venda. Sem consulta de custos, preços ou telefone |
| Vendedor | Saldos por lote sem origem, custos e histórico. Ainda não há separação por veículo |
| Financeiro | Consulta de painel, custos, catálogo e movimentações, sem edição |

## Esqueci minha senha

Com a conta ChatGPT autorizada, escolha Esqueci minha senha, informe o login e o código de recuperação e defina a nova senha. Salve o código substituto e entre novamente. A troca invalida as sessões antigas e o código anterior. Não há envio por e-mail. Se perdeu o código, um funcionário pode pedir ao proprietário para reiniciar seu login. Sem senha e sem código, o proprietário precisará de recuperação assistida.

No primeiro acesso à versão 0.3, o proprietário identificado pela hospedagem que ainda não criou um nome de usuário reinicia suas credenciais antigas. Os registros de estoque e os demais usuários permanecem. Uma conta já migrada não pode repetir esse procedimento.

## Teste prático

Abra o mesmo site em dois aparelhos autorizados. Em Nova pesagem, use 120 kg de muçarela com tara zero, capture, informe o custo e confirme. Confira o lote no segundo aparelho. A atualização automática consulta o servidor a cada 15 segundos com a página visível. Registre uma saída de 80 kg. Recarregue e confira 40 kg. Uma saída de 41 kg deve ser bloqueada. Se a conexão falhar, confira o histórico antes de repetir a operação. Não há fila offline nesta versão.

## Desenvolvimento e operação

- Node 24. Testes sem instalar dependências com `node --test test.js access.test.mjs`. O teste da API usa SQLite em memória com as migrações reais e identidades fictícias. Não substitui validação com contas reais em aparelhos distintos.
- A interface em public chama a rota app/api/gestao. A hospedagem injeta a identidade verificada. A variável secreta SANTANA_OWNER identifica o e-mail autorizado para a primeira conta. Sem o provedor confiável, nunca exponha a aplicação aceitando cabeçalhos de identidade de origem arbitrária.
- Para construir uma cópia configure localmente .openai/hosting.json com {"d1":"DB","r2":null} e use `npm ci` e `npm run build`. A publicação privada requer configuração própria da hospedagem, integração de identidade e banco D1. A execução estática da versão antiga não serve para esta versão.
- db/schema.ts e drizzle definem a primeira migração. Gere mudanças futuras com `npm run db:generate` e preserve o histórico. O servidor em lib/service.mjs lê as movimentações em sequência e grava somente se a versão e a permissão continuarem válidas. O banco rejeita identificadores duplicados. As regras de pesagem e saldo ficam em lib/core.mjs.
- A senha complementar usa PBKDF2-SHA256 com sal aleatório e 100 mil iterações, além da identidade exigida pela plataforma. As sessões duram até oito horas. Cinco erros em uma janela de 15 minutos impedem novas tentativas até o fim da janela.
- Antes de dados reais, validar acesso e recuperação do proprietário, reforço da proteção de senhas, backups e restauração, limites de leitura do histórico, privacidade, auditoria e funcionamento simultâneo na hospedagem. O modo virtual aceita entradas simuladas. Não usar em produção, como comprovante fiscal ou como balança integrada.

## Histórico

0.1 trouxe painel, catálogo, pesagens e histórico local. A versão 0.2 acrescenta o banco central, gestão de acessos e testes de concorrência. A versão 0.3 inclui login pessoal e recuperação por código de uso único. A próxima etapa prevista é o aplicativo instalável no celular.

## Correção de sessão 0.3.1

Antes de entrar, o site testa se o navegador devolve um cookie de verificação. Quando isso funciona, o servidor mantém a sessão em cookie HttpOnly. Se a hospedagem ou o navegador bloquear o cookie, a sessão complementar fica em sessionStorage da aba e, se esse recurso também estiver bloqueado, só na memória da página. Neste último caso, recarregar pede novo login. Em todos os modos, o servidor exige a identidade do ChatGPT, vínculo, perfil ativo, versão e validade da sessão. A credencial da aba é acessível ao JavaScript da própria origem. Não inclua scripts de terceiros nem registre corpos de requisições ou respostas. Use Sair da conta em aparelhos compartilhados.

Testes adicionais simulam transporte sem cookies, bloqueio de armazenamento, perda seletiva do cookie, recarga, saída e revogação após recuperação. Nenhuma mudança nas tabelas ou nas senhas é necessária.

## Identidade visual 0.4

A tela de acesso usa a arte do campo em telas grandes e a arte com leite em telas pequenas. O menu lateral exibe a marca Laticínios Santana. A paleta usa azul-marinho, azul, branco, verde e amarelo. Na estação de pesagem, a captura e a movimentação ficam em uma coluna em telas estreitas. As imagens são os arquivos originais fornecidos para o projeto. Este ajuste preserva a autenticação e o banco da versão anterior.

## Envio automático desta cópia de trabalho

O gancho local `.git/hooks/post-commit` chama `sh scripts/enviar-github.sh` após cada commit. A rotina só envia a branch main ao repositório oficial com a pasta de trabalho limpa e os testes aprovados. Não força a substituição do histórico. O envio precisa de acesso Git de escrita válido e não solicita código interativo. Uma falha mantém os commits locais para a próxima tentativa. O gancho local não é instalado automaticamente em outras cópias.
