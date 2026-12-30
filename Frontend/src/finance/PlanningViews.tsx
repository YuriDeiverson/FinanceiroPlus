import ForecastSummary from "./ForecastSummary";
import { useMemo, useState } from "react";
import {
  ArrowRight,
  CircleAlert,
  Pencil,
  Plus,
  Settings2,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  budgetComparison,
  simulatePurchase,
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
import { Empty, Panel, Progress } from "./ui";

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
  const [tab, setTab] = useState("forecast");
  const comparison = budgetComparison(s, month);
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
        <ForecastSummary
          snapshot={s}
          format={value}
          onSettings={() => onDialog({ kind: "settings" })}
          onSimulate={() => setTab("simulator")}
        />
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
