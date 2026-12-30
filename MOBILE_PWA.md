> A documentação atual da nova experiência está em [ECOSSISTEMA_FINANCEIRO.md](ECOSSISTEMA_FINANCEIRO.md). Este arquivo descreve a primeira etapa anterior à reformulação financeira.

# Financeiro Plus: melhorias para celular e PWA

Esta versão mantém a API e o app Expo existentes e melhora a aplicação web em `Frontend/`.

## Uso no dia a dia

- Os botões **Recebi** e **Gastei** abrem um formulário rápido em qualquer seção.
- A data começa no dia local de hoje e o status começa como concluído.
- Valor aceita vírgula ou ponto, com até duas casas decimais, e precisa ser maior que zero.
- Conta e categoria ficam selecionadas conforme o último lançamento bem-sucedido, por usuário, dashboard e tipo. Uma conta ou categoria única é selecionada automaticamente.
- Data, pagamento e status pendente ficam em **Mais opções**. O formulário completo existente continua disponível nas páginas de transações, inclusive para parcelamento.
- A navegação inferior no celular dá acesso a Início, Receitas, Registrar gasto, Gastos e Mais. As demais seções continuam no menu.
- Para começar é preciso ter uma conta/cartão cadastrado e, para despesas, uma categoria em Orçamentos. O formulário orienta essa configuração.
- Receitas usam o método `Salário` para manter a convenção já utilizada pelo formulário existente; sua categoria continua sendo enviada separadamente.

## PWA

O build gera `sw.js` com uma versão do cache derivada dos arquivos da aplicação. Há manifesto, ícones de 192 e 512 pixels, ícone Apple, suporte a área segura e modo standalone.

- Chromium/Android: o convite de instalação aparece quando o navegador considera o aplicativo elegível. Também é possível usar o menu do navegador.
- Safari/iPhone: Compartilhar → Adicionar à Tela de Início.
- A instalação exige **HTTPS** em produção. `localhost` é uma exceção para desenvolvimento; abrir um endereço HTTP da rede local pelo celular não equivale a HTTPS.
- O service worker só é registrado no build de produção. `npm run dev` não é um teste de instalação.
- Atualizações aguardam ação no aviso **Atualizar**, evitando recarregar um formulário sem aviso.
- O cache contém apenas arquivos públicos da interface. Requisições de API, respostas autenticadas e gravações não entram nele.
- Sem internet, a interface pode abrir após uma primeira visita online. Os dados financeiros exigem a API. **Não há lançamentos offline nem sincronização em segundo plano nesta versão.** O formulário bloqueia a gravação offline e mantém os campos durante a sessão. Fechar ou recarregar a página descarta campos não salvos.
- Uma falha de conexão ao verificar a autenticação não apaga mais o token local. Tokens rejeitados com HTTP 401 continuam encerrando a sessão.

## API e publicação

`VITE_API_BASE_URL` é a configuração preferida; `VITE_API_BASE_LOCAL_URL` continua compatível. Sem nenhuma delas, desenvolvimento usa `http://localhost:3002` e produção usa a mesma origem do frontend. Convites e notificações seguem essa configuração central.

Se frontend e backend forem publicados separadamente, configure `VITE_API_BASE_URL` com a URL HTTPS da API **antes do build** e permita a origem do frontend no CORS do backend. Nenhum segredo deve ser colocado em variáveis `VITE_*`.

Os dois arquivos `vercel.json` foram ajustados para servir o manifesto e o service worker diretamente, com revalidação e sem cair na rota HTML da SPA. O backend e o banco não foram alterados.

```sh
cd Frontend
npm ci
npm test
npm run build
npm run preview
```

Publique a pasta `Frontend/dist` conforme o modelo de implantação do projeto, preservando as rotas da API e da SPA. Não foi feito push nem deploy durante esta implementação.

## Gráficos, datas e desempenho

- Categorias além das primeiras posições são somadas em **Demais categorias**, preservando o total e os percentuais.
- Eixos monetários compactos exibem valores pequenos sem arredondá-los para zero mil.
- O componente histórico separa os meses por ano e preenche meses intermediários sem movimento, sem converter datas ISO para outro mês por causa de UTC.
- Datas financeiras são exibidas como dias de calendário, corrigindo o deslocamento para o dia anterior em fusos brasileiros.
- As animações dos gráficos principais foram desativadas para manter a leitura estável no celular.
- O painel é carregado sob demanda depois da autenticação; não é incluído no JavaScript inicial da tela de entrada.

## Verificação

Build TypeScript/Vite aprovado e quatro testes de regressão aprovados: separação de anos, preservação dos totais das categorias, valores pequenos nos eixos e datas no fuso brasileiro.

Testes de navegador usam API local simulada e dados fictícios: larguras de 320, 390, 768 e 1280 pixels, lançamento de receita e despesa, seleção automática, reaproveitamento de preferências, vírgula decimal, bloqueio de valor zero, proteção contra toque duplo, erro da API preservando campos, abertura offline, token preservado, API fora do cache e arquivos de instalação.

Os componentes novos foram verificados isoladamente com ESLint. O lint completo do projeto ainda aponta problemas anteriores em arquivos existentes. A instalação em aparelhos Android/iOS reais e a integração com seu banco de produção precisam ser verificadas no ambiente publicado.
