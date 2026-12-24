# Santana Gestão

Aplicação em português brasileiro para testar o controle de estoque de uma distribuidora de laticínios. A versão 0.1 inclui um painel, cadastros de produtos e fornecedores, uma estação de pesagem virtual e manual, saldos por lote e histórico de movimentações.

**Demonstração com dados fictícios.** Não insira dados pessoais ou comerciais reais. Esta versão não possui autenticação interna, sincronização entre dispositivos nem integração física com a balança.

## Como executar

Com Python 3 instalado, abra o terminal na pasta do projeto e execute

```sh
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Acesse [localhost:8080](http://localhost:8080) no navegador. Para encerrar o servidor, pressione Ctrl+C.

Para rodar os testes com Node.js 24, execute

```sh
node --test test.js
```

## Primeira versão

Cadastre um fornecedor e um produto, abra Nova pesagem, informe o bruto e a tara, capture, indique fornecedor e custo, confirme e anote o lote. Para acumular, volte a zero entre as capturas. Na saída escolha o mesmo produto e lote. Em Movimentações abra Detalhes. Venda aqui é só uma finalidade de retirada, sem geração de receita ou documento fiscal.

## Decisões

Aplicação estática sem dependências externas em execução. Ícones Lucide com licença em dist. ui.js contém navegação e indicadores. scale.js transforma os campos em leitura com modo, ciclo, horário, estado e gramas. No futuro injetar leituras autenticadas de serviço local com protocolo documentado e ciclos de zero físicos. Hoje o zero é simulado. core.js valida e calcula pelo histórico, custo em centavos por kg, estoque valorizado por lote arredondado ao centavo. storage.js usa IndexedDB versão 1, uma transação de leitura e gravação por operação e avisos entre abas da mesma origem. Todos os dados de teste estão no registro demo. Cada navegador gera sua própria base. Limpar o armazenamento remove os dados. Não há garantia de abertura offline nem de recuperação de capturas sem confirmação.

## Validação e continuidade

Fluxo de navegador em prévia com entrada 120 kg, saída 80 kg, recarga, bloqueio de 41 kg e conferência do histórico. Testes unitários cobrem também duas tentativas serializadas no domínio. Validar concorrência real entre dispositivos, celular, falhas, segurança e restauração antes de produção. Preservar os testes e fazer backup antes de migrações.

Fase 2 em base separada sem importar dados demonstrativos. Introduzir servidor e banco central com transações, identificadores únicos, permissões por perfil no servidor e banco, auditoria, inventário, estornos, backups e restauração. Depois vendas e logística, financeiro, integração industrial e implantação com fila offline. Não usar em produção nem como controle fiscal ou sanitário.
