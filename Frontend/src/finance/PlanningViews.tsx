import { useMemo, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  CircleAlert,
  Calculator,
  Check,
  Pencil,
  Plus,
  Settings2,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  budgetComparison,
  financialForecast,
  settingsOf,
  simulatePurchase,
  spendingMargin,
  type PurchaseSimulation,
} from "./planning";
import {
  budgetAmount,
  displayDate,
  monthName,
  monthOf,
  numberInput,
  type Snapshot,
} from "./model";
import type { PlanningDialogSpec } from "./PlanningDialog";
import type { DialogSpec } from "./FinanceDialog";
import { Empty, Metric, Panel, Progress } from "./ui";

interface Props {
  snapshot: Snapshot;
  month: string;
  format: (n: number) => string;
  onDialog: (spec: PlanningDialogSpec) => void;
  onEntry: (spec: DialogSpec) => void;
}
export default function PlanningViews({
  snapshot: s,
  month,
  format: value,
  onDialog,
  onEntry,
}: Props) {
  const [tab, setTab] = useState("forecast"),
    [includeVariableIncome, setIncludeVariableIncome] = useState(false);
  const forecast = useMemo(
    () => financialForecast(s, { estimatedIncome: includeVariableIncome }),
    [s, includeVariableIncome],
  );
  const margin = spendingMargin(s),
    settings = settingsOf(s),
    comparison = budgetComparison(s, month);
  const [purchase, setPurchase] = useState<PurchaseSimulation>({
    description: "",
    amount: 0,
    date: s.today,
    method: s.cards.length ? "credit" : "PIX",
    card_id: s.cards[0]?.id || null,
    budget_id: null,
    category: "Compras",
    installments: 1,
  });
  const [amount, setAmount] = useState("");
  const simulation = useMemo(
    () =>
      purchase.amount > 0 &&
      Number.isFinite(purchase.amount) &&
      Number.isInteger(purchase.installments) &&
      purchase.installments >= 1 &&
      purchase.installments <= 120 &&
      Math.round(purchase.amount * 100) >= purchase.installments &&
      /^\d{4}-\d{2}-\d{2}$/.test(purchase.date)
        ? simulatePurchase(s, purchase)
        : null,
    [s, purchase],
  );
  const tabs = [
    { id: "forecast", label: "Margem e projeção" },
    { id: "simulator", label: "Simular compra" },
    { id: "compare", label: "Planejado × realizado" },
    { id: "incomes", label: "Receitas e distribuição" },
  ];
  return (
    <>
      <div className="f-planning-tabs" role="tablist" aria-label="Planejamento">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === "forecast" && (
        <>
          <section className="f-margin-card">
            <div>
              <p className="f-eyebrow">MARGEM ESTIMADA PARA NOVOS GASTOS</p>
              <h2>{value(margin.amount)}</h2>
              <p>
                {margin.next
                  ? `Até o recebimento previsto em ${displayDate(margin.next)}`
                  : "Sem próximo recebimento regular informado: horizonte de 30 dias."}
              </p>
            </div>
            <div>
              <button
                className="f-secondary-btn"
                onClick={() => onDialog({ kind: "settings" })}
              >
                <Settings2 size={15} />
                Ajustar premissas
              </button>
              <button
                className="f-primary-btn"
                onClick={() => setTab("simulator")}
              >
                <Calculator size={15} />
                Testar uma compra
              </button>
            </div>
          </section>
          <div className="f-metric-grid">
            <Metric
              label="Referência diária"
              amount={value(margin.daily)}
              note={`Distribuição da margem em ${margin.days} dia(s); não é uma meta de consumo.`}
            />
            <Metric
              label="Contas antes do próximo recebimento"
              amount={value(margin.commitments)}
              note="Inclui vencimentos em atraso e parcelas já assumidas."
            />
            <Metric
              label="Planos preservados no período"
              amount={value(margin.variable + margin.goals + margin.buffer)}
              note="Tetos ainda não usados, metas e margem de segurança."
            />
          </div>
          <Panel
            title="Como a margem foi calculada"
            subtitle="Estimativa conservadora. Limite do cartão e reservas não são renda."
          >
            <div className="f-assumption-grid">
              <span>
                <Check size={15} />
                Compromissos registrados: {value(margin.commitments)}
              </span>
              <span>
                <Check size={15} />
                Uso dos tetos:{" "}
                {settings.include_budget_buffer
                  ? value(margin.variable)
                  : "Desativado"}
              </span>
              <span>
                <Check size={15} />
                Aportes planejados:{" "}
                {settings.preserve_goals ? value(margin.goals) : "Desativados"}
              </span>
              <span>
                <ShieldCheck size={15} />
                Proteção adicional: {value(margin.buffer)}
              </span>
            </div>
            <p className="f-field-note">
              É usada a menor sobra diária antes do recebimento, não apenas o
              saldo do último dia. Receitas variáveis e gastos não cadastrados
              podem mudar o resultado.{" "}
              {margin.fallback
                ? "Cadastre uma previsão de salário para definir o próximo recebimento."
                : "O recebimento só entra no saldo real depois de confirmado."}
            </p>
          </Panel>
          <Panel
            title="Seus próximos três meses"
            subtitle="Mês atual e dois seguintes · valores previstos separados de pagamentos reais"
            action={
              <label className="f-checkbox">
                <input
                  type="checkbox"
                  checked={includeVariableIncome}
                  onChange={(e) => setIncludeVariableIncome(e.target.checked)}
                />
                Incluir receitas variáveis previstas
              </label>
            }
          >
            <div className="f-forecast-chart">
              <ResponsiveContainer width="100%" height={210} minWidth={0}>
                <AreaChart
                  data={forecast.months.map((m) => ({
                    name: monthName(m.month),
                    Saldo: m.ending,
                  }))}
                  margin={{ left: 0, right: 15, top: 12, bottom: 0 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--f-line)"
                    strokeDasharray="3 5"
                  />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 10, fill: "var(--f-muted)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    width={50}
                    tickFormatter={(n) =>
                      value(0) === "••••"
                        ? "••"
                        : new Intl.NumberFormat("pt-BR", {
                            notation: "compact",
                          }).format(Number(n))
                    }
                    tick={{ fontSize: 10, fill: "var(--f-muted)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(n) => value(Number(n))}
                    contentStyle={{
                      background: "var(--f-card)",
                      border: "1px solid var(--f-line)",
                      borderRadius: 10,
                      color: "var(--f-text)",
                    }}
                  />
                  <Area
                    dataKey="Saldo"
                    stroke="var(--f-accent)"
                    fill="var(--f-accent-soft)"
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="f-projection-grid">
              {forecast.months.map((m) => (
                <article key={m.month}>
                  <h3>{monthName(m.month)}</h3>
                  <dl>
                    <div>
                      <dt>Entradas previstas liberadas</dt>
                      <dd>{value(m.income)}</dd>
                    </div>
                    <div>
                      <dt>Compromissos ainda abertos</dt>
                      <dd>{value(m.commitments)}</dd>
                    </div>
                    <div>
                      <dt>Uso estimado dos tetos</dt>
                      <dd>{value(m.variable)}</dd>
                    </div>
                    <div>
                      <dt>Aportes planejados</dt>
                      <dd>{value(m.goals)}</dd>
                    </div>
                  </dl>
                  <div
                    className={`f-projection-ending ${m.ending < 0 ? "f-text-danger" : ""}`}
                  >
                    <span>Sobra ao fim do período</span>
                    <strong>{value(m.ending)}</strong>
                  </div>
                  <small>Menor saldo diário: {value(m.minimum)}</small>
                </article>
              ))}
            </div>
            {forecast.critical && (
              <div className="f-inline-info f-plan-warning">
                <CircleAlert size={17} />
                <span>
                  A projeção fica negativa em{" "}
                  <strong>{displayDate(forecast.critical.date)}</strong>. Revise
                  as premissas antes de assumir outro compromisso.
                </span>
              </div>
            )}
          </Panel>
          <Panel
            title="O que entra na previsão"
            subtitle="Confirmado = compromisso registrado. Estimado = planejamento, sem movimentação automática."
          >
            <div className="f-planning-events">
              {forecast.events.slice(0, 18).map((e) => (
                <div key={e.id}>
                  <CalendarDays size={15} />
                  <span>
                    <strong>{e.label}</strong>
                    <small>
                      {displayDate(e.date)} ·{" "}
                      {e.estimated ? "Estimado" : "Registrado"}
                    </small>
                  </span>
                  <strong className={e.amount < 0 ? "" : "f-text-green"}>
                    {value(e.amount)}
                  </strong>
                </div>
              ))}
            </div>
            {!forecast.events.length && (
              <Empty
                title="Seu planejamento começa com uma previsão"
                text="Cadastre o próximo salário e os compromissos conhecidos para enxergar a margem com mais clareza."
                action={
                  <button
                    className="f-primary-btn"
                    onClick={() => onDialog({ kind: "income_plan" })}
                  >
                    <Plus size={15} />
                    Prever recebimento
                  </button>
                }
              />
            )}
          </Panel>
        </>
      )}
      {tab === "simulator" && (
        <div className="f-simulator-grid">
          <Panel
            title="Antes de comprar"
            subtitle="Teste o valor total, a quantidade de parcelas e a data. Nada é salvo nesta simulação."
          >
            <div className="f-form-grid">
              <label className="f-field f-wide">
                <span>O que está pensando em comprar?</span>
                <input
                  aria-label="Descrição da simulação"
                  value={purchase.description}
                  onChange={(e) =>
                    setPurchase({ ...purchase, description: e.target.value })
                  }
                  placeholder="Ex.: celular, eletrodoméstico"
                  maxLength={255}
                />
              </label>
              <label className="f-field">
                <span>Valor total (R$)</span>
                <input
                  aria-label="Valor da simulação"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setPurchase({
                      ...purchase,
                      amount: numberInput(e.target.value),
                    });
                  }}
                />
              </label>
              <label className="f-field">
                <span>Parcelas</span>
                <input
                  aria-label="Parcelas da simulação"
                  type="number"
                  min="1"
                  max="120"
                  value={purchase.installments}
                  onChange={(e) =>
                    setPurchase({
                      ...purchase,
                      installments: Number(e.target.value),
                    })
                  }
                />
              </label>
              <label className="f-field">
                <span>Data da compra</span>
                <input
                  aria-label="Data da simulação"
                  type="date"
                  value={purchase.date}
                  onChange={(e) =>
                    setPurchase({ ...purchase, date: e.target.value })
                  }
                />
              </label>
              <label className="f-field">
                <span>Pagamento</span>
                <select
                  aria-label="Pagamento da simulação"
                  value={purchase.method}
                  onChange={(e) =>
                    setPurchase({
                      ...purchase,
                      method: e.target.value as PurchaseSimulation["method"],
                    })
                  }
                >
                  <option value="PIX">PIX</option>
                  <option value="debit">Débito</option>
                  <option value="credit" disabled={!s.cards.length}>
                    Crédito
                  </option>
                </select>
              </label>
              {purchase.method === "credit" ? (
                <label className="f-field">
                  <span>Cartão</span>
                  <select
                    aria-label="Cartão da simulação"
                    value={purchase.card_id || ""}
                    onChange={(e) =>
                      setPurchase({ ...purchase, card_id: e.target.value })
                    }
                  >
                    {s.cards.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="f-field">
                  <span>Orçamento</span>
                  <select
                    aria-label="Orçamento da simulação"
                    value={purchase.budget_id || ""}
                    onChange={(e) =>
                      setPurchase({
                        ...purchase,
                        budget_id: e.target.value || null,
                      })
                    }
                  >
                    <option value="">Sem orçamento</option>
                    {s.budgets
                      .filter((b) => b.kind === "regular")
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <label className="f-field">
                <span>Categoria</span>
                <select
                  aria-label="Categoria da simulação"
                  value={purchase.category}
                  onChange={(e) =>
                    setPurchase({ ...purchase, category: e.target.value })
                  }
                >
                  {[
                    "Compras",
                    "Alimentação",
                    "Mercado",
                    "Moradia",
                    "Transporte",
                    "Saúde",
                    "Educação",
                    "Lazer",
                    "Outros",
                  ].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
          </Panel>
          <Panel
            title="O impacto na sua vida financeira"
            subtitle="Compara o cenário atual com a compra simulada."
          >
            {simulation ? (
              <>
                <div className="f-simulation-impact">
                  <span>Margem até o próximo recebimento</span>
                  <strong
                    className={
                      simulation.marginAfter.amount < 0 ? "f-text-danger" : ""
                    }
                  >
                    {value(simulation.marginAfter.amount)}
                  </strong>
                  <small>
                    Antes: {value(simulation.marginBefore.amount)} · diferença:{" "}
                    {value(simulation.extraImpact)}
                  </small>
                </div>
                <div className="f-assumption-grid">
                  <span>
                    Primeiro vencimento:{" "}
                    <strong>{displayDate(simulation.firstDue)}</strong>
                  </span>
                  <span>
                    {purchase.installments} parcela(s), começando em{" "}
                    <strong>{value(simulation.charges[0].amount)}</strong>
                  </span>
                  {simulation.creditAvailable !== null && (
                    <span
                      className={
                        simulation.creditAvailable < 0 ? "f-text-danger" : ""
                      }
                    >
                      Limite após a compra:{" "}
                      <strong>{value(simulation.creditAvailable)}</strong>
                    </span>
                  )}
                </div>
                <div className="f-simulation-months">
                  {simulation.after.months.map((m, i) => (
                    <div key={m.month}>
                      <span>{monthName(m.month)}</span>
                      <small>
                        Antes {value(simulation.before.months[i].ending)}
                      </small>
                      <strong className={m.ending < 0 ? "f-text-danger" : ""}>
                        Depois {value(m.ending)}
                      </strong>
                    </div>
                  ))}
                </div>
                <p className="f-field-note">
                  Se o gasto couber no teto já considerado na projeção, ele usa
                  esse valor planejado e pode não gerar um impacto adicional na
                  sobra. O valor da compra continua comprometido na fatura.
                </p>
                <button
                  className="f-primary-btn f-full-button"
                  onClick={() =>
                    onEntry({
                      kind: "entry",
                      type: "expense",
                      prefill: {
                        ...purchase,
                        description: purchase.description || "Compra simulada",
                      },
                    })
                  }
                >
                  <Plus size={16} />
                  Levar para o cadastro de despesa
                </button>
              </>
            ) : (
              <Empty
                title="Uma decisão antes do compromisso"
                text="Informe um valor para comparar a sobra, as próximas parcelas e o limite do cartão."
              />
            )}
          </Panel>
        </div>
      )}
      {tab === "compare" && (
        <>
          <div className="f-section-heading">
            <div>
              <h2>Seu plano em {monthName(month)}</h2>
              <p>
                Gastos por vencimento, sem contar novamente o pagamento da
                fatura.
              </p>
            </div>
          </div>
          {comparison.length ? (
            <div className="f-budget-grid">
              {comparison.map((c) => (
                <Panel
                  key={c.budget.id}
                  title={c.budget.name}
                  subtitle={
                    c.budget.essential
                      ? "Marcado como essencial"
                      : "Planejamento do mês"
                  }
                >
                  <div className="f-budget-value">
                    <strong>{value(c.actual)}</strong>
                    <span>de {value(budgetAmount(s, c.budget.id, month))}</span>
                  </div>
                  <Progress
                    value={c.percent}
                    color={c.budget.color}
                    label={c.budget.name}
                  />
                  <div className="f-budget-status">
                    <span className={c.remaining < 0 ? "f-text-danger" : ""}>
                      {c.remaining < 0 ? "Acima do teto" : "Ainda planejado"}:{" "}
                      {value(Math.abs(c.remaining))}
                    </span>
                    <strong>
                      {budgetAmount(s, c.budget.id, month) > 0
                        ? `${Math.round(c.percent)}%`
                        : "Sem teto vigente"}
                    </strong>
                  </div>
                  <p className="f-field-note">
                    Mês anterior: {value(c.previous)}
                    {c.change !== null
                      ? ` · ${c.change > 0 ? "+" : ""}${c.change.toFixed(1)}%`
                      : " · ainda sem base para comparação"}
                  </p>
                  {c.alert && (
                    <p className="f-budget-warning">
                      <CircleAlert size={14} />
                      {c.alert === "over"
                        ? "O teto foi ultrapassado. Confira os maiores compromissos."
                        : `${Math.round(c.percent)}% do teto já comprometido e ainda faltam ${c.daysLeft} dias.`}
                    </p>
                  )}
                </Panel>
              ))}
            </div>
          ) : (
            <Empty
              title="Primeiro, defina seus tetos"
              text="Orçamentos mostram o limite que você escolheu e quanto as despesas do mês já consumiram."
            />
          )}
        </>
      )}
      {tab === "incomes" && (
        <>
          <Panel
            title="Recebimentos previstos"
            subtitle="Prever ajuda a planejar. Confirmar é o que coloca dinheiro no saldo."
            action={
              <button
                className="f-primary-btn"
                onClick={() => onDialog({ kind: "income_plan" })}
              >
                <Plus size={15} />
                Nova previsão
              </button>
            }
          >
            {(s.income_plans || []).length ? (
              <div className="f-plan-list">
                {s.income_plans?.map((p) => {
                  const occurrence = `${month}-${String(Math.min(p.day, new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate())).padStart(2, "0")}`,
                    received = s.entries.some(
                      (e) =>
                        e.income_plan_id === p.id &&
                        e.plan_date === occurrence &&
                        !e.cancelled,
                    );
                  return (
                    <article key={p.id}>
                      <span className="f-transaction-icon">
                        <Wallet size={18} />
                      </span>
                      <div>
                        <strong>{p.name}</strong>
                        <p>
                          {value(p.amount)} · dia {p.day} ·{" "}
                          {p.reliable ? "Regular" : "Variável"}
                          {!p.active ? " · Pausada" : ""}
                        </p>
                      </div>
                      <div className="f-inline-actions">
                        {p.active &&
                        !received &&
                        month >= monthOf(p.start_month) &&
                        (!p.end_month || month <= monthOf(p.end_month)) ? (
                          <button
                            className="f-text-btn"
                            onClick={() =>
                              onDialog({
                                kind: "receive_plan",
                                plan: p,
                                occurrence,
                              })
                            }
                          >
                            Confirmar recebimento
                          </button>
                        ) : received ? (
                          <span className="f-badge green">Recebido</span>
                        ) : null}
                        <button
                          className="f-icon-btn"
                          aria-label={`Editar previsão ${p.name}`}
                          onClick={() =>
                            onDialog({ kind: "income_plan", item: p })
                          }
                        >
                          <Pencil size={15} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <Empty
                title="Qual é o seu próximo recebimento regular?"
                text="Cadastre o salário, aposentadoria ou outra receita recorrente. Você continua confirmando cada recebimento."
              />
            )}
          </Panel>
          <Panel
            title="O destino de cada entrada"
            subtitle="Origem identifica de onde veio. Distribuição define quanto pode usar e quanto vai guardar."
            action={
              <button
                className="f-primary-btn"
                onClick={() => onDialog({ kind: "profile" })}
              >
                <Settings2 size={15} />
                Configurar padrão
              </button>
            }
          >
            <div className="f-profile-grid">
              {[
                "Salário",
                "Freelance",
                "Investimentos",
                "Rendimentos",
                "Presente",
                "Venda",
                "Outros",
              ].map((category) => {
                const p = (s.allocation_profiles || []).find(
                    (p) => p.category === category,
                  ),
                  percent =
                    p?.available_percent ?? (category === "Salário" ? 100 : 0);
                return (
                  <button
                    key={category}
                    onClick={() => onDialog({ kind: "profile", category })}
                  >
                    <span>
                      <Sparkles size={14} />
                      {category}
                    </span>
                    <strong>{percent}% para despesas</strong>
                    <small>
                      {p?.goals.length
                        ? `${p.goals.length} meta(s) vinculada(s)`
                        : `${100 - percent}% reservado`}
                    </small>
                    <ArrowRight size={14} />
                  </button>
                );
              })}
            </div>
            <p className="f-field-note">
              Você pode distribuir também uma receita específica pela tela
              Receitas. Trocar o padrão não altera entradas antigas.
            </p>
          </Panel>
        </>
      )}
    </>
  );
}
