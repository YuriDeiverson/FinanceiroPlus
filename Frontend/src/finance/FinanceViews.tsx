import {inRange,rangeLabel,monthRange,type DateRange} from "./period";
import WalletView from "./WalletView";
import SummaryStrip from "./SummaryStrip";
import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowRight,
  Download,
  Pencil,
  Plus,
  Repeat2,
  Search,
  Target,
} from "lucide-react";
import type { DialogSpec } from "./FinanceDialog";
import type { PlanningDialogSpec } from "./PlanningDialog";
import { goalMonthlyPlan } from "./planning";
import {
  budgetAmount,
  displayDate,
  goalBalance,
  monthName,
  monthOf,
  overview,
  sumMoney,
  type Action,
  type ChargeRow,
  type Page,
  type Snapshot,
} from "./model";
import { ChargeList, Empty, Metric, Panel, Progress } from "./ui";

interface Props {
  page: Page;
  snapshot: Snapshot;
  month: string;
  range?:DateRange;
  format: (n: number) => string;
  onDialog: (spec: DialogSpec) => void;
  onPay: (row: ChargeRow) => void;
  onCommand: (action: Action, payload: Record<string, unknown>) => void;
  onExport: (rows: ChargeRow[]) => void;
  onPlanning: (spec: PlanningDialogSpec) => void;
}

export default function FinanceViews({
  page,
  snapshot,
  month,
  range=monthRange(month),
  format: value,
  onDialog,
  onPay,
  onCommand,
  onExport,
  onPlanning,
}: Props) {
  const [search, setSearch] = useState("");
  const [view, setView] = useState("all");
  const [visible, setVisible] = useState(20);
  const data = overview(snapshot, month, page === "income" || page === "expenses" ? range : undefined);
  const activeSubscriptions = snapshot.subscriptions.filter(
    (s) =>
      s.active &&
      monthOf(s.start_month) <= month &&
      (!s.end_month || monthOf(s.end_month) >= month),
  );
  const add = (text: string, spec: DialogSpec) => (
    <button className="f-primary-btn" onClick={() => onDialog(spec)}>
      <Plus size={16} />
      {text}
    </button>
  );
  const searchInput = (
    <label className="f-search">
      <Search size={16} />
      <input
        aria-label="Buscar lançamentos"
        placeholder="Buscar descrição ou categoria"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setVisible(20);
        }}
      />
    </label>
  );
  if (page === "income") {
    const rows = snapshot.entries.filter(
      (e) =>
        e.type === "income" &&
        inRange(e.received_on || e.date,range) &&
        `${e.description} ${e.category}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
    return (
      <>
        <SummaryStrip period={rangeLabel(range)}>
          <Metric
            label="Receitas do período"
            amount={value(
              sumMoney(
                rows.filter(
                  (e) =>
                    !e.cancelled &&
                    e.received &&
                    (e.received_on || e.date) <= snapshot.today,
                ),
                (e) => e.amount,
              ),
            )}
            note="Entradas confirmadas deste período"
          />
          <Metric
            label="Liberado para usar"
            amount={value(
              sumMoney(
                rows.filter(
                  (e) =>
                    !e.cancelled &&
                    e.received &&
                    (e.received_on || e.date) <= snapshot.today,
                ),
                (e) => e.income_available,
              ),
            )}
            note="Salário e extras liberados"
          />
          <Metric
            label="Mantido em reserva"
            amount={value(
              sumMoney(
                rows.filter(
                  (e) =>
                    !e.cancelled &&
                    e.received &&
                    (e.received_on || e.date) <= snapshot.today,
                ),
                (e) => e.amount - e.income_available,
              ),
            )}
            note="Fora do saldo para despesas"
          />
        </SummaryStrip>
        <Panel
          title="Suas receitas"
          subtitle="Distribua cada entrada entre despesas, metas e reserva livre."
          action={add("Nova receita", { kind: "entry", type: "income" })}
        >
          {searchInput}
          {rows.length ? (
            <div className="f-income-list">
              {rows.map((e) => (
                <article key={e.id}>
                  <span className="f-transaction-icon is-paid">
                    <ArrowDownLeft size={18} />
                  </span>
                  <div>
                    <strong>{e.description}</strong>
                    <p>
                      {e.category} · {displayDate(e.date)}
                      {e.reserve_goal_id &&
                        ` · ${snapshot.goals.find((g) => g.id === e.reserve_goal_id)?.name}`}
                    </p>
                    <small>
                      {e.cancelled
                        ? "Cancelada · original preservado no histórico"
                        : e.received
                          ? `Disponível ${value(e.income_available)} · reservado ${value(e.amount - e.income_available)}`
                          : "Aguardando recebimento"}
                    </small>
                  </div>
                  <div className="f-income-actions">
                    <strong>{value(e.amount)}</strong>
                    {e.cancelled ? (
                      <span className="f-badge">Cancelada</span>
                    ) : !e.received ? (
                      <button
                        className="f-text-btn"
                        disabled={e.date > snapshot.today}
                        onClick={() =>
                          onCommand("receive_income", { id: e.id })
                        }
                      >
                        Confirmar recebimento
                      </button>
                    ) : e.amount > e.income_available &&
                      e.date <= snapshot.today ? (
                      <button
                        className="f-text-btn"
                        onClick={() => onDialog({ kind: "release", entry: e })}
                      >
                        Liberar valor
                        <ArrowRight size={13} />
                      </button>
                    ) : (
                      <span className="f-badge green">
                        {e.date > snapshot.today ? "Previsto" : "Disponível"}
                      </span>
                    )}
                    {!e.cancelled && e.received && (
                      <button
                        className="f-text-btn"
                        onClick={() =>
                          onPlanning({ kind: "allocation", entry: e })
                        }
                      >
                        Distribuir valor
                      </button>
                    )}
                    {!e.cancelled && (
                      <button
                        className="f-text-btn"
                        onClick={() => onPlanning({ kind: "refund", entry: e })}
                      >
                        Cancelar com histórico
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="Uma nova entrada, mais clareza"
              text="Comece pelo salário. Cadastre extras separadamente para decidir quando usá-los."
            />
          )}
        </Panel>
      </>
    );
  }
  if (page === "expenses") {
    const rows = data.rows
      .filter((r) =>
        view === "overdue"
          ? r.overdue
          : view === "future"
            ? r.due_date > range.end
            : view === "all"
              ? true
              : view === "due" ? inRange(r.due_date, range) : inRange(r.entry.date,range),
      )
      .filter((r) =>
        `${r.entry.description} ${r.entry.category}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      )
      .sort((a,b) => (view === "all" || view === "month" ? b.entry.date.localeCompare(a.entry.date) || b.entry.created_at.localeCompare(a.entry.created_at) : 0) || a.due_date.localeCompare(b.due_date));
    return (
      <>
        <SummaryStrip period={rangeLabel(range)}>
          <Metric
            label="Compras no período"
            amount={value(data.purchaseTotal)}
            note="Valor integral pela data da compra"
          />
          <Metric
            label="A pagar por vencimento"
            amount={value(sumMoney(data.current, (r) => r.open))}
            note="Confirmação somente após pagamento"
          />
          <Metric
            label="Em atraso"
            amount={value(sumMoney(data.overdue, (r) => r.open))}
            note="Pendências continuam visíveis até quitar"
            danger={data.overdue.length > 0}
          />
        </SummaryStrip>
        <Panel
          title="Despesas"
          subtitle="Uma linha por vencimento. Nenhuma parcela avança sozinha."
          action={
            <div className="f-inline-actions">
              <button
                className="f-secondary-btn f-desktop-label"
                onClick={() => onExport(rows)}
              >
                <Download size={15} />
                Exportar
              </button>
              {add("Nova despesa", { kind: "entry", type: "expense" })}
            </div>
          }
        >
          <div className="f-toolbar">
            {searchInput}
            <select
              aria-label="Filtrar despesas"
              value={view}
              onChange={(e) => {
                setView(e.target.value);
                setVisible(20);
              }}
            >
              <option value="month">Compras no período</option>
              <option value="due">Vencimentos no período</option>
              <option value="overdue">Em atraso</option>
              <option value="future">Após o período</option>
              <option value="all">Todas as datas</option>
            </select>
          </div>
          <p className="ledger-caption">{view === "all" ? "Todas as datas" : view === "overdue" ? "Pendências em atraso" : view === "future" ? "Após " + displayDate(range.end) : rangeLabel(range)} · {rows.length} lançamentos · {value(sumMoney(rows, row => row.amount))}</p>
          <ChargeList
            rows={rows.slice(0, visible)}
            snapshot={snapshot}
            format={value}
            onPay={onPay}
            onRefund={(entry) => onPlanning({ kind: "refund", entry })}
          />
          {visible < rows.length && (
            <button
              className="f-load-more"
              onClick={() => setVisible((n) => n + 20)}
            >
              Mostrar mais {Math.min(20, rows.length - visible)} compromissos
            </button>
          )}
        </Panel>
      </>
    );
  }
  if (page === "cards")
    return (
      <WalletView
        snapshot={snapshot}
        month={month}
        format={value}
        onDialog={onDialog}
      />
    );
  if (page === "budgets")
    return (
      <>
        <SummaryStrip period={monthName(month)}>
          <Metric
            label="Teto planejado para o mês"
            amount={value(data.budgetCap)}
            note="Soma dos seus envelopes de gastos"
          />
          <Metric
            label="Comprometido nos orçamentos"
            amount={value(
              sumMoney(
                data.current.filter((r) => r.entry.budget_id),
                (r) => r.amount,
              ),
            )}
            note="Conta uma única vez, sem duplicar faturas"
          />
          <Metric
            label="Sem orçamento vinculado"
            amount={value(
              sumMoney(
                data.current.filter((r) => !r.entry.budget_id),
                (r) => r.amount,
              ),
            )}
            note="Vincule novos gastos para acompanhar tetos"
          />
        </SummaryStrip>
        <div className="f-section-heading">
          <h2>Limites de gastos</h2>
          {add("Novo orçamento", { kind: "budget" })}
        </div>
        <div className="f-budget-grid">
          {snapshot.budgets.map((b) => {
            const spent = sumMoney(
              data.current.filter((r) => r.entry.budget_id === b.id),
              (r) => r.amount,
            );
            const cap = budgetAmount(snapshot, b.id, month);
            const percent = cap > 0 ? (spent / cap) * 100 : spent > 0 ? 101 : 0;
            return (
              <Panel
                key={b.id}
                title={b.name}
                subtitle={
                  b.kind === "card"
                    ? "Teto para cartões vinculados"
                    : "Despesas do dia a dia"
                }
                action={
                  <button
                    className="f-icon-btn"
                    aria-label={`Editar ${b.name}`}
                    onClick={() => onDialog({ kind: "budget", item: b })}
                  >
                    <Pencil size={15} />
                  </button>
                }
              >
                <div className="f-budget-value">
                  <strong>{value(spent)}</strong>
                  <span>de {value(cap)}</span>
                </div>
                <Progress value={percent} color={b.color} label={b.name} />
                <div className="f-budget-status">
                  <span className={percent > 100 ? "f-text-danger" : ""}>
                    {percent > 100
                      ? `${value(spent - cap)} acima do teto`
                      : `${value(cap - spent)} para gastar`}
                  </span>
                  <strong>
                    {cap > 0 ? `${Math.round(percent)}%` : "Sem teto vigente"}
                  </strong>
                </div>
                {b.essential && (
                  <p className="f-field-note">
                    Essencial · compõe a base da sua reserva de emergência.
                  </p>
                )}
                {b.kind === "card" && (
                  <p className="f-field-note">
                    {snapshot.cards
                      .filter((c) => c.budget_id === b.id)
                      .map((c) => c.name)
                      .join(" · ") ||
                      "Vincule este teto no cadastro de um cartão."}
                  </p>
                )}
              </Panel>
            );
          })}
        </div>
        {!snapshot.budgets.length && (
          <Panel title="Seu plano do mês">
            <Empty
              title="Planeje antes de gastar"
              text="Separe tetos para mercado, lazer e cartões. O orçamento do cartão soma as parcelas que vencem no mês."
            />
          </Panel>
        )}
      </>
    );
  if (page === "goals")
    return (
      <>
        <div className="f-section-heading">
          <div>
            <h2>Metas e reservas</h2>
            <p>{value(sumMoney(snapshot.goals, g => goalBalance(snapshot,g)))} guardados em {snapshot.goals.length} metas.</p>
          </div>
          {add("Nova meta", { kind: "goal" })}
        </div>
        <div className="f-goal-grid">
          {snapshot.goals.map((g) => {
            const balance = goalBalance(snapshot, g);
            return (
              <Panel
                key={g.id}
                title={g.name}
                subtitle={
                  g.automatic_key === "investments"
                    ? "Reserva automática de investimentos"
                    : g.deadline
                      ? `Objetivo até ${displayDate(g.deadline)}`
                      : "No seu ritmo, sem prazo obrigatório"
                }
                action={
                  <button
                    className="f-icon-btn"
                    aria-label={`Editar ${g.name}`}
                    onClick={() => onDialog({ kind: "goal", item: g })}
                  >
                    <Pencil size={15} />
                  </button>
                }
              >
                <span className="f-goal-icon">
                  <Target size={26} />
                </span>
                <div className="f-goal-value">
                  <strong>{value(balance)}</strong>
                  <span>
                    {g.target
                      ? `de ${value(g.target)}`
                      : "Sem valor-alvo. Continue acumulando."}
                  </span>
                </div>
                {g.target && (
                  <Progress value={(balance / g.target) * 100} label={g.name} />
                )}
                {(g.kind === "sinking" ||
                  g.monthly_contribution ||
                  g.deadline) && (
                  <div className="f-goal-planning">
                    <span>
                      {g.kind === "sinking"
                        ? "Despesa previsível"
                        : "Plano de aporte"}
                    </span>
                    <strong>{value(goalMonthlyPlan(snapshot, g))} / mês</strong>
                    <small>
                      Sugestão conforme saldo, prazo e aporte configurado.
                      Guardar exige sua confirmação.
                    </small>
                  </div>
                )}
                <div className="f-goal-actions">
                  <button
                    className="f-secondary-btn"
                    onClick={() => onDialog({ kind: "goal_move", goal: g })}
                  >
                    <Plus size={14} />
                    Guardar
                  </button>
                  <button
                    className="f-text-btn"
                    disabled={g.saved <= 0}
                    onClick={() =>
                      onDialog({ kind: "goal_move", goal: g, withdraw: true })
                    }
                  >
                    Resgatar aportes
                  </button>
                </div>
              </Panel>
            );
          })}
        </div>
        {!snapshot.goals.length && (
          <Panel title="Seu próximo objetivo">
            <Empty
              title="Transforme sobra em intenção"
              text="Crie uma meta com ou sem valor-alvo. Receitas de investimentos criam uma reserva automaticamente."
              action={add("Criar uma meta", { kind: "goal" })}
            />
          </Panel>
        )}
      </>
    );
  if (page === "subscriptions")
    return (
      <>
        <SummaryStrip period={monthName(month)}>
          <Metric
            label="Recorrências ativas"
            amount={String(activeSubscriptions.length)}
            note="Contas que se repetem todo mês"
          />
          <Metric
            label="Custo mensal ativo"
            amount={value(sumMoney(activeSubscriptions, (s) => s.amount))}
            note="Confira início e fim de cada assinatura"
          />
          <Metric
            label="No cartão"
            amount={value(
              sumMoney(
                activeSubscriptions.filter((s) => s.method === "credit"),
                (s) => s.amount,
              ),
            )}
            note="Incluído nas faturas, sem duplicação"
          />
        </SummaryStrip>
        <Panel
          title="Suas assinaturas"
          subtitle="Recorrências geram despesas; nunca confirmam pagamentos sozinhas."
          action={add("Nova assinatura", { kind: "subscription" })}
        >
          {snapshot.subscriptions.length ? (
            <div className="f-subscription-list">
              {snapshot.subscriptions.map((s) => (
                <article key={s.id}>
                  <span
                    className={`f-subscription-icon ${!s.active ? "is-paused" : ""}`}
                  >
                    <Repeat2 size={21} />
                  </span>
                  <div className="f-subscription-description">
                    <strong>
                      {s.name}
                      <span className={`f-badge ${s.active ? "green" : ""}`}>
                        {s.active ? "Ativa" : "Pausada"}
                      </span>
                    </strong>
                    <p>
                      Dia {s.billing_day} ·{" "}
                      {s.method === "credit"
                        ? snapshot.cards.find((c) => c.id === s.card_id)?.name
                        : "PIX"}
                    </p>
                    <small>
                      Desde {monthName(monthOf(s.start_month))}
                      {s.end_month
                        ? ` até ${monthName(monthOf(s.end_month))}`
                        : ""}
                    </small>
                  </div>
                  <div className="f-subscription-value">
                    <strong>{value(s.amount)}</strong>
                    <small>/ mês</small>
                  </div>
                  <button
                    className="f-icon-btn"
                    onClick={() => onDialog({ kind: "subscription", item: s })}
                    aria-label={`Editar ${s.name}`}
                  >
                    <Pencil size={16} />
                  </button>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="Nenhuma cobrança esquecida"
              text="Cadastre streaming, internet ou outras contas. Escolha PIX ou cartão e acompanhe tudo em Despesas."
            />
          )}
        </Panel>
      </>
    );
  return null;
}
