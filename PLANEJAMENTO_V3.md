# Financeiro Plus v3

As oito melhorias de planejamento estão integradas ao fluxo de receitas, despesas, cartões, metas e assinaturas. Esta documentação complementa `ECOSSISTEMA_FINANCEIRO.md` e prevalece sobre as instruções da versão anterior quando houver diferença.

## Ativação

1. No SQL Editor do Supabase, como proprietário do banco, execute `backend/migrations/001_finance_ecosystem.sql` e depois `backend/migrations/002_planning_reviews.sql`, nesta ordem. Quem já ativou a versão 2 deve executar somente a 002. Se precisar repetir a instalação completa, repita ambas na mesma ordem: não execute a 001 isoladamente depois da 002, pois ela contém as funções da versão anterior.
2. Configure `backend/.env` conforme o exemplo. `SUPABASE_SERVICE_ROLE_KEY` fica exclusivamente no servidor. A API valida autenticação e acesso ao painel; as novas tabelas têm RLS e acesso direto restrito.
3. Em `backend/` e `Frontend/`, execute `npm ci`, `npm test` e `npm run build`. Publique as duas partes juntas. Configure `VITE_API_BASE_URL` antes do build se a API estiver em outro domínio.
4. Use HTTPS para instalar o PWA. No celular, abra o endereço publicado e use a opção de instalação do navegador. O build pode ser conferido localmente com `npm run preview` no frontend.

As migrações são aditivas. O financeiro legado continua fora dos cálculos; os dados `finance_*` da v2, se existirem, são preservados e associados à Conta principal. Não há limpeza automática do banco. Esta entrega não aplica SQL em produção nem publica o sistema.

## As oito melhorias

1. **Margem para novos gastos.** O destaque do dashboard estima quanto sobra antes da próxima receita regular prevista, após pendências, tetos ainda não usados, aportes planejados e uma proteção adicional configurável. Usa a menor sobra diária do período. Sem data de recebimento, considera 30 dias. Na data prevista de recebimento ainda considera as obrigações do dia; prever não confirma dinheiro recebido.
2. **Projeção dos próximos três meses.** Em Planejamento, veja mês atual e dois seguintes, com compromissos registrados, recorrências futuras estimadas, uso restante dos tetos e metas. Receitas variáveis têm inclusão opcional. Ocorrências já registradas não são somadas novamente. Configure quanto de cada categoria de receita será liberado para despesas.
3. **Simulador de compras.** Teste valor, data, forma de pagamento e parcelas. Compare sobra e limite após a compra. A simulação usa fechamento do cartão, divisão exata em centavos e créditos de estorno disponíveis. Nada é gravado até abrir o cadastro preenchido e salvar. Uma compra dentro de um teto já previsto substitui parte desse planejamento, evitando dupla contagem.
4. **Reservas para despesas previsíveis.** Metas do tipo Despesa previsível têm valor-alvo e prazo, úteis para seguro, impostos e despesas anuais. A sugestão de aporte considera o que já está guardado e os meses restantes. Um aporte mensal explícito pode substituir a sugestão. A projeção preserva esse plano; guardar dinheiro de fato continua exigindo confirmação.
5. **Reserva de emergência em meses.** Metas marcadas como Reserva de emergência são comparadas ao gasto essencial mensal configurado ou à média dos últimos três meses anteriores com gastos em orçamentos essenciais. Sem histórico/base, o sistema pede configuração. A meta de meses é ajustável e a cobertura é uma estimativa dos dados informados.
6. **Planejado versus realizado.** Compare tetos, compromissos por vencimento, mês anterior e alertas de ritmo/excesso. Alterar o teto a partir de um mês mantém as versões anteriores. O orçamento do cartão conta as parcelas, sem duplicar o pagamento da fatura.
7. **Revisão semanal e mensal.** Confira lançamentos, saldos, pagamentos, reservas e próximo período. Salve o progresso. O fechamento mensal guarda uma versão com valores na data de corte e bloqueia lançamentos retroativos. Reabrir exige motivo; fechar novamente gera outra versão. Pendências passam adiante sem serem pagas automaticamente. Fechar o mês atual exige uma confirmação adicional.
8. **Distribuição flexível de qualquer receita.** Também o salário pode ser dividido entre disponível, várias metas e reserva livre. Configure percentuais por categoria em Planejamento ou valores para uma receita específica em Receitas. A parte restante fica reservada. Pode liberar qualquer valor posteriormente; a liberação usa primeiro a reserva livre e depois as metas vinculadas. Alterar o padrão não muda receitas antigas.

## Contas, aportes e resgates

O sistema cria uma Conta principal para manter o lançamento diário simples. Só precisa abrir as opções adicionais para trocar a conta quando houver mais de uma. Pode cadastrar conta corrente, carteira e investimentos, com saldo inicial e data.

Transferências internas usam dois movimentos e preservam o total. Aporte em investimento não é despesa de consumo: transfere o patrimônio e o mantém reservado. A origem pode ser dinheiro disponível, receita reservada ou aporte manual de uma meta. No resgate, informe valor retirado, principal correspondente e saldo real do investimento após o resgate. O principal não vira receita nova; somente rendimento positivo vira receita de Rendimentos. Perdas ficam na valorização do investimento. O principal resgatado permanece reservado, a menos que você escolha liberá-lo. Os rendimentos seguem o perfil de distribuição, quando configurado.

Na conferência de saldo, informe o valor visto no banco ou na carteira. Sem marcar ajuste, o sistema só registra a conferência. Com ajuste, registra a diferença com motivo, separada de receitas e gastos de consumo. Não há cotação ou rentabilidade automática nem consulta bancária.

**Disponível** é o dinheiro liberado para despesas, após pagamentos e reservas. **Reservado** reúne a parte preservada das receitas, aportes manuais em metas e saldos nas contas de investimento. **Saldo das contas** indica onde o patrimônio registrado está. Uma meta é uma destinação, não uma segunda conta que cria patrimônio.

## Estornos com histórico

Em Despesas, use o ícone de estorno da compra; em Receitas, Cancelar com histórico. A correção exige data e motivo e preserva o registro original. O estorno disponível é integral por compra/receita; estornos parciais não estão implementados.

- Despesa não paga: cancela o compromisso.
- Despesa PIX/débito/dinheiro já paga: retorna a parte paga à conta indicada.
- Compra no cartão: a parte não paga deixa de ocupar limite; a parte já paga vira crédito do cartão, abatido automaticamente nas próximas cobranças. Esse crédito não aumenta o saldo bancário.
- Em Revisão e histórico, estorne um pagamento confirmado incorretamente. O dinheiro retorna à conta, a dívida reabre e o limite liberado é reduzido. Pagamentos associados a compras já estornadas não podem ser estornados novamente, evitando duplicar devoluções.
- Rendimento gerado por resgate permanece vinculado à transferência. Para corrigir esse patrimônio, use a conferência das contas, preservando a separação do principal e do rendimento.

Datas fechadas exigem reabertura. A trilha mostra alterações, correções, motivos e versões. Operações repetidas com a mesma identificação de pedido não são gravadas duas vezes.

## Rotina sugerida

Configure uma vez contas, cartões, orçamentos, próximo salário, distribuição, metas e assinaturas. No dia a dia, use Recebi ou Nova despesa: valor, descrição, categoria, data e pagamento. Conta padrão e escolhas recentes são reaproveitadas. Parcelas e opções adicionais ficam recolhidas. No celular há acesso rápido na navegação inferior.

Antes de comprar, consulte a margem e o simulador. Semanalmente confira atrasos e saldos reais. Ao encerrar o mês, percorra as cinco etapas e guarde as decisões nas notas. O botão para recolher o menu está ao lado da logo no desktop; Sair da conta fica dentro do perfil no topo, também no celular.

## Verificação e limites

Testes automatizados verificam centavos, vencimentos, reservas, perfis, projeções, simulações, contas, resgates, estornos, duplicidade de pedidos, acesso entre painéis e fechamento/reabertura. Os testes do banco usam PostgreSQL temporário real via PGlite. A conferência no navegador usa dados fictícios e várias larguras de tela.

O PWA guarda somente arquivos públicos da interface; dados financeiros e autenticação ficam fora do cache. Salvar exige internet. Assinaturas são recuperadas ao abrir/atualizar o sistema, sem pagamento automático. Alertas e pendências aparecem dentro do aplicativo; não há push com ele fechado. A instalação em um aparelho físico e o ambiente Supabase/HTTPS publicado precisam ser validados após a ativação. O app Expo em `mobile/` continua legado; use o web/PWA para este financeiro.

Limite do cartão não é patrimônio. Margem e projeções não representam garantia de saldo futuro e dependem de cadastros completos. Juros e multas reais devem ser lançados como despesas. Não há integração com bancos, cálculo de impostos, backup/restauração completo ou fila de operações offline nesta entrega.
