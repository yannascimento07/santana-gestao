# Santana Gestão • Perfis e recebimentos

Sistema de teste para uma distribuidora de laticínios. A página de entrada é pública. As consultas e alterações de dados exigem login e senha do Santana Gestão. Não é preciso ter conta ChatGPT. Use dados fictícios no estoque durante os testes.

## Como liberar o acesso de uma pessoa

1. Entre com seu login de proprietário. O login e a senha da versão 0.4 permanecem válidos. As sessões antigas foram encerradas.
2. Abra **Funcionários → Novo funcionário**, preencha nome e e-mail e escolha o perfil. O e-mail identifica o cadastro. Não há envio automático nem validação de caixa postal.
3. Clique em **Cadastrar funcionário → Copiar convite**. Envie em particular a quem deve acessar. Qualquer pessoa que receber o convite poderá ativar a conta enquanto ele estiver válido.
4. O funcionário abre o convite em seu próprio aparelho, escolhe o login e uma senha de 9 a 128 caracteres e guarda o código de recuperação. O convite é individual, vale 24 horas e permite uma única ativação. Depois disso basta usar o endereço comum do sistema.
5. Em **Funcionários → Gerenciar**, bloqueie acessos, altere perfis ou gere outro convite. Gerar um novo convite invalida o login, a senha, o código de recuperação e as sessões anteriores dessa pessoa. Uma conta bloqueada precisa ser reativada antes da emissão de outro convite.

| Perfil | Acesso |
| --- | --- |
| Administrador | Custos, catálogo, fornecedores, equipe, auditoria e movimentações |
| Vendedor / Estoque | Pesagem, entradas, saídas, saldos, consulta de produtos, cadastro de fornecedores, venda fiada e recebimento por nome e valor |

Há duas vagas de administrador, incluindo o proprietário. Apenas o proprietário concede a segunda. Contas antigas de Estoque ou Vendedor passam a usar o perfil único, sem mudança de senha ou desbloqueio. O perfil Financeiro foi desativado. Histórico de movimentações, custos, preços cadastrados, dívidas e pagamentos anteriores são exclusivos da administração.

Em **Esqueci minha senha**, use o login e o código de recuperação. Guarde o novo código. O anterior perde a validade. Sem senha e sem código, solicite outro convite ao administrador. Para o proprietário, a recuperação sem código requer assistência.

## Operação

Cadastre produto e fornecedor fictícios, registre uma entrada de 120 kg e retire 80 kg no mesmo lote. Confira os 40 kg restantes após atualizar a página. Se a conexão falhar, confira o histórico antes de repetir uma operação. A consulta automática ocorre a cada 15 segundos com a página visível. Onde os cookies forem bloqueados, a sessão fica apenas na memória da página e recarregar pode exigir novo login. Use Sair da conta ao terminar.

## Desenvolvimento

Node 24. Testes com `node --test test.js access.test.mjs` em SQLite isolado com contas fictícias. Não são executados contra os dados do site. A interface está em public, a rota em app/api/gestao e as regras no servidor em lib/service.mjs e lib/core.mjs. As permissões são verificadas novamente a cada operação. A aplicação guarda hashes dos convites, das credenciais de sessão e dos códigos de recuperação. As senhas usam PBKDF2-SHA256 com sal aleatório e 100 mil iterações. Há limite de cinco tentativas em uma janela de 15 minutos por conta e sessões de até oito horas.

O projeto hospedado usa Cloudflare D1. Para compilar uma cópia, configure localmente .openai/hosting.json com {"d1":"DB","r2":null}, execute `npm ci` e `npm run build`. db/schema.ts e drizzle definem as migrações. A publicação usa a variável de servidor SANTANA_OWNER e requer uma conta proprietária previamente provisionada. Não há criação pública do administrador nem senha padrão. A migração 0002 só acrescenta campos para convites e índice único. Não importe dados reais nos testes. Antes de produção valide recuperação, backups, limites de uso, privacidade e proteção de credenciais.

## Histórico

As versões 0.1 a 0.4 trouxeram estoque, pesagem virtual e manual, banco central, controle de perfis, recuperação e identidade visual. A versão 0.5 substitui a exigência de conta ChatGPT pelo acesso individual do sistema e convites de uso único. Aplicativo instalável, operação offline, integração física e financeiro completo permanecem pendentes.

## Pesagem simplificada

Digite o peso bruto em kg. A tara é sempre zero. Use múltiplos de 100 g até 300 kg por pesagem. Para juntar várias leituras, clique em **Somar outra pesagem** entre elas. O último peso digitado já entra na confirmação.

Na **Entrada**, selecione o produto, digite parte do nome do fornecedor e clique no resultado. Ao cadastrar um novo fornecedor durante uma entrada, o sistema já o seleciona.

Na **Saída**, escolha o produto e informe o preço de venda por kg. O sistema multiplica o peso pelo preço e arredonda o total em centavos. A saída usa o saldo do produto entre todos os fornecedores, por validade mais próxima e depois por ordem de entrada. Lotes sem validade ficam por último. Administradores consultam o preço, o total e a origem em **Movimentações → Detalhes**. Vendas antigas sem preço ficam com um traço.

Apenas administradores consultam e informam custos. Quando o perfil Vendedor / Estoque registra uma entrada, o administrador completa o valor em **Estoque → Informar custo**. O painel indica a pendência enquanto houver saldo sem custo. Só o proprietário pode convidar outro administrador ou mudar o acesso dele.

## Vendas fiadas

Em **Estação de pesagem → Saída**, marque **Fiado**. Digite o nome do cliente e a data da venda. O valor vem preenchido com o total da venda e pode ser reduzido se o cliente já pagou parte. O vencimento é opcional. A confirmação registra a dívida e desconta o estoque juntos. Para uma compra com vários produtos, informe em cada saída apenas o valor correspondente àquele produto.

Quem registra a saída pode informar o fiado. Somente administradores consultam a lista de dívidas e o histórico de pagamentos. Como administrador, em **Fiados**, procure pelo nome, clique em **Receber** e informe quanto recebeu agora. O sistema mantém o saldo restante e guarda a data, a hora e o responsável pelo recebimento. Quando o saldo chegar a zero, consulte o histórico no filtro **Quitadas**. O recebimento não altera o estoque.

## Excluir um funcionário

Em **Funcionários → Gerenciar**, escolha **Bloquear acesso**. Abra **Gerenciar** novamente e selecione **Excluir funcionário**. Confira o nome e o e-mail antes de confirmar. Se o afastamento for temporário, mantenha a conta bloqueada para poder reativá-la.

A exclusão remove a conta e as sessões. O histórico de operações, os nomes nos lançamentos e o registro de auditoria permanecem. Um novo cadastro com o mesmo e-mail exige outro convite. Só o proprietário pode excluir outro administrador. A conta proprietária é protegida.

## Recebimento pelo funcionário

Em **Registrar recebimento**, preencha quem pagou e quanto pagou. Toque em **Registrar recebimento** uma vez. A confirmação é igual para todos, mesmo quando não existe dívida. O sistema registra a data, a hora e o funcionário. O funcionário não vê saldos, quitações nem pagamentos anteriores.

Em **Fiados → Recebimentos da equipe**, o administrador escolhe **Conferir** e vincula o valor à venda correta ou seleciona **Sem vínculo com fiado**. Se o dinheiro cobrir várias vendas, confira uma parte por vez. Somente o valor vinculado reduz a dívida. Para o dinheiro já registrado pela equipe, evite usar o botão **Receber** da venda, que registra um pagamento novo.

## Busca de fornecedores

O funcionário pode cadastrar fornecedores em **Novo fornecedor** e pesquisar nomes para a entrada. Somente administradores consultam a lista completa, a cidade, o telefone e os saldos por fornecedor.

## Tela inicial e finanças

O perfil Vendedor / Estoque inicia na Estação de pesagem e volta para ela após concluir uma operação. É possível abrir o estoque e os produtos pelo menu. Ao registrar um recebimento ou cadastrar um fornecedor com uma pesagem em andamento, o peso digitado é preservado.

Só administradores veem **Visão geral → Finanças**. O período inicial é o mês atual. Também há filtros para hoje, mês anterior e todo o período. Em **Ver cálculo e extrato do período**, confira as entradas e saídas.

- O dinheiro recebido soma o valor pago na venda e os recebimentos posteriores. A parte fiada entra no caixa apenas quando recebida. O dinheiro registrado por um funcionário é contado no dia em que ele registrou. A conferência pelo administrador não soma esse dinheiro novamente.
- Em **Registrar saída de dinheiro**, anote cada pagamento efetivo uma vez. Escolha **Pagamento de mercadoria**, **Outras despesas** ou **Pagamento de funcionário** e informe apenas o valor e a data do pagamento. Informar o custo por kg no estoque não registra um pagamento.
- O saldo do período é o dinheiro recebido menos o dinheiro pago. Não inclui o saldo inicial da conta.
- O lucro estimado considera as vendas, incluindo fiados, menos o custo dos lotes vendidos e as despesas operacionais pagas no período. Compras de mercadorias e outras retiradas afetam apenas o caixa. A estimativa depende dos gastos registrados. Se faltar preço ou custo em vendas, o painel indica pendência.
