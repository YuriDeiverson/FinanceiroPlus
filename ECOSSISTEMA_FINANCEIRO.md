# Financeiro Plus — nova experiência pessoal

> **Atualização v3:** consulte [PLANEJAMENTO_V3.md](PLANEJAMENTO_V3.md). A ativação atual exige as migrações 001 e 002, nesta ordem. Estornos, fechamento, contas, conciliação e planejamento descritos como próximos passos abaixo já foram implementados na v3. As instruções do guia v3 prevalecem.

Esta versão inicia a vida financeira do zero, conforme solicitado. Usa o login e os painéis existentes, mas mantém os novos dados em tabelas `finance_*`. Os registros financeiros antigos não são importados, não aparecem no painel e não entram nos cálculos. As tabelas antigas não são apagadas.

## Para ativar

1. No SQL Editor do Supabase, com o proprietário do banco, execute **`backend/migrations/001_finance_ecosystem.sql`**. O script é aditivo e pode ser executado novamente sem apagar pagamentos.
2. Configure o backend com a URL do Supabase, a chave administrativa `SUPABASE_SERVICE_ROLE_KEY` e as demais variáveis do projeto. A chave administrativa pertence somente ao backend. Confira o nome exato das variáveis em `backend/.env.example` e `backend/supabase.ts`.
3. Em `backend/`, execute `npm ci`, `npm test` e `npm run build`. Para desenvolvimento, `npm run dev` usa a porta 3002 por padrão, compatível com o frontend.
4. Em `Frontend/`, execute `npm ci`, `npm test` e `npm run build`. Para desenvolvimento use `npm run dev`. Para verificar o PWA, use o build com `npm run preview`.
5. Publique backend e frontend atualizados. Se estiverem em domínios diferentes, defina `VITE_API_BASE_URL` com o endereço HTTPS da API antes do build e configure o CORS do backend.
6. Abra o aplicativo, crie os orçamentos, cadastre os cartões e registre o primeiro salário. Metas e assinaturas podem ser configuradas depois.

Se a migração ainda não estiver instalada, o backend informa que a atualização do banco é necessária. A interface não inventa saldos nem usa demonstrações como se fossem dados reais.

Não foram executados comandos no banco de produção, push ou deploy. A migração foi validada em PostgreSQL temporário local, sem credenciais de produção.

## Como o dinheiro se organiza

**Disponível hoje:** salários recebidos e valores de outras receitas explicitamente liberados, menos pagamentos confirmados e aportes manuais em metas. O saldo acumula entre meses; não é um saldo bancário consultado por integração.

**Reservado:** a parte não liberada de receitas extras recebidas, mais aportes manuais em metas. Freelance, presentes, vendas, investimentos e outras fontes começam reservados. É possível liberar qualquer valor até o total restante.

**Investimentos:** uma receita nessa categoria cria a reserva automática “Investimentos”, sem prazo nem valor-alvo obrigatório. A reserva mostra o que foi registrado, não calcula rentabilidade e não consulta corretoras. Uma meta pode receber receitas vinculadas e aportes manuais; a mesma quantia não é somada duas vezes no total reservado.

**Compromissos do mês:** despesas e parcelas agrupadas pelo vencimento, mesmo que já pagas. Pagar não apaga o histórico do gasto.

**Sobra prevista até o mês:** disponível hoje, mais receitas liberadas ainda previstas até o fim do mês selecionado, menos todos os compromissos ainda pendentes até essa data, inclusive atrasados. Extras reservados ficam fora. É uma projeção baseada no que foi cadastrado, sem estimar despesas desconhecidas.

Exemplo: salário de R$ 5.000, freelance de R$ 1.000 com R$ 200 liberados e R$ 400 de pagamentos confirmados deixam R$ 4.800 disponíveis. Os R$ 800 restantes do freelance ficam reservados. Se há R$ 700 ainda a pagar até o mês, a sobra prevista é R$ 4.100.

## Cartões e faturas

- Cada cartão tem limite, dia de fechamento, dia de vencimento e um orçamento opcional.
- A compra recebe uma data de fatura persistida ao ser registrada. **No dia do fechamento, a compra pertence ao próximo ciclo.**
- Exemplo: fechamento dia 20 e vencimento dia 28. Compra dia 19 vence no dia 28 do mesmo mês; compra dia 20 vence dia 28 do mês seguinte.
- Se o vencimento ocorre antes do fechamento no calendário, a fatura vence no mês seguinte ao fechamento. Fevereiro, anos bissextos e viradas de ano são tratados pelo calendário.
- Alterar os dias do cartão vale para novas compras. Faturas já registradas preservam seus vencimentos.
- Uma compra de R$ 1.200 em 3 parcelas ocupa **R$ 1.200** do limite. Os vencimentos recebem as três parcelas. Pagamento de R$ 150 devolve apenas R$ 150 ao limite, sem marcar a parcela inteira como paga.
- O pagamento da fatura pode ser total ou parcial. Ele quita os vencimentos mais antigos primeiro, até o mês selecionado, e considera pendências anteriores. A tela informa esse alcance antes da confirmação.
- Não é permitido pagar acima do saldo elegível, registrar pagamento futuro ou quitar uma despesa de cartão como se fosse PIX.
- O pagamento é um movimento de caixa e uma alocação na dívida existente: **não cria uma segunda despesa** nos gráficos e orçamentos.
- Juros, multas, estornos e regras particulares de cada emissor não são inventados. Nesta versão, eventuais encargos precisam ser registrados como despesas próprias.

## Parcelamentos e pendências

O formulário pede o **valor total**, a quantidade de parcelas e, para despesas fora do cartão, o primeiro vencimento. A soma das parcelas preserva todos os centavos; diferenças de divisão ficam na última parcela.

Nenhuma parcela é paga ou avançada pela passagem do tempo. Enquanto não houver confirmação, continua pendente. Após o vencimento aparece em vermelho, no radar, no filtro de atrasados e nos lembretes do aplicativo.

No cartão, a confirmação acontece pelo pagamento da fatura, com alocação por parcela. Fora do cartão, cada vencimento pode ser confirmado. Os pagamentos são históricos e não podem ser apagados pelo comando de exclusão de lançamentos.

## Orçamentos e categorias

A **categoria** explica a natureza do gasto: mercado, alimentação, transporte, lazer etc. O **orçamento** é o envelope com teto mensal. Isso permite limitar gastos com cartões sem perder a visão de onde cada compra foi usada.

- Orçamentos do dia a dia são escolhidos nos lançamentos.
- Orçamentos de cartão podem ser vinculados a um ou mais cartões.
- A compra herda o teto do cartão. O orçamento considera a parcela no mês do vencimento, enquanto o limite de crédito considera a dívida inteira ainda aberta.
- Cada despesa consome um único envelope. O total planejado soma os tetos sem duplicar o valor da fatura.
- O painel informa gastos sem orçamento vinculado. Não há bloqueio artificial para impedir registrar algo que realmente aconteceu.
- Um orçamento vinculado a cartões não pode mudar para o tipo “dia a dia” antes da desvinculação.

## Assinaturas

Uma assinatura tem valor mensal, dia de cobrança, categoria, início, fim opcional e pagamento por PIX ou cartão. Pode ser pausada sem apagar o passado.

Ao abrir ou atualizar o sistema, o backend gera as ocorrências mensais que faltam, desde o início até o mês atual. Uma restrição única por assinatura e mês evita duplicações. Uma assinatura no cartão usa fechamento, vencimento e orçamento do cartão. PIX continua pendente até confirmação.

O mês atual pode conter uma cobrança com data futura. Ela aparece como compromisso previsto e passa a ocupar o limite do cartão apenas quando chega a data da compra/cobrança. Não há pagamento automático.

Alterações na assinatura valem para meses ainda não gerados. O sistema preserva os registros históricos já criados. Sem acesso ao aplicativo, as ocorrências serão recuperadas na próxima abertura; não há cron externo obrigatório nem notificações push em segundo plano.

## Experiência visual e diária

- Desktop: sidebar fixa, recolhível, com preferência salva. Tipografia compacta, fundo cinza suave, navegação escura e acentos violeta/verde.
- Tablet: grade adaptada e menu lateral em painel, com navegação inferior.
- Celular: botões Recebi/Nova despesa, valores com teclado decimal, formulário em painel inferior, controles maiores e navegação ao alcance do polegar.
- Tema claro e escuro, ocultação de valores, busca, filtro mensal, despesas atrasadas/futuras, CSV de despesas do mês e histórico de pagamentos.
- Conta/cartão e orçamento recentes são reaproveitados nos próximos lançamentos. Não é necessário escolher uma conta bancária para registrar salário ou PIX.
- Primeira configuração orientada, estados vazios úteis e mensagens claras se a API não responder.
- Falha ao salvar mantém os campos. Repetir o mesmo pedido no formulário usa a mesma identificação no servidor; um pagamento confirmado não é repetido se a resposta se perder.
- Uma falha ao atualizar a tela depois de salvar não repete a gravação. O sistema informa que a visualização pode estar desatualizada.

O PWA continua instalável por HTTPS e guarda apenas os arquivos públicos da interface. Salvar exige conexão. Não há fila offline de operações financeiras, integração bancária nem notificação com o aplicativo fechado.

## Verificação e limites

- Frontend: compilação TypeScript/Vite, testes das somas, reservas, projeções, datas e limite do cartão.
- Backend: compilação e testes usando o próprio PostgreSQL via PGlite, incluindo migração repetida, centavos, acesso entre painéis, fatura parcial/total, repetição de pedidos, reservas e assinaturas sem duplicação.
- Navegador: configuração inicial, receitas, despesa parcelada, pagamento com resposta perdida, assinaturas, investimentos e sete seções em 320, 390, 768, 1024 e 1440 pixels, com dados fictícios.
- A instalação em aparelhos físicos e a integração final com Supabase precisam ser conferidas no ambiente HTTPS publicado.

A aplicação web/PWA usa a nova API `/api/finance`. O aplicativo Expo em `mobile/` continua com a implementação legada; ele não deve ser usado para alimentar o novo controle enquanto não for adaptado à mesma API. Para este uso pessoal, a interface recomendada é o PWA.

## Próximas melhorias úteis

1. **Estorno e correção com histórico:** corrigir compras e desfazer pagamentos por lançamentos de ajuste, sem destruir a trilha de conferência.
2. **Fechamento mensal guiado:** revisar pendências, conferir saldo real e definir a destinação da sobra.
3. **Saldo inicial e conciliação manual por conta:** útil ao controlar vários bancos ou dinheiro em espécie, mantendo a simplicidade e sem integração bancária.
4. **Lembretes push opcionais:** avisar fora do aplicativo; exige permissão no aparelho e um agendador de servidor.
5. **Atalhos pessoais:** favoritos como almoço, combustível e transporte para repetir lançamentos com poucos toques.
6. **Backup e restauração completos:** exportação versionada de todos os dados, além do CSV mensal já disponível.

Para o dia a dia, a rotina mais útil é registrar no momento do gasto, revisar o radar semanalmente e confirmar pagamentos apenas depois de conferir que aconteceram.
