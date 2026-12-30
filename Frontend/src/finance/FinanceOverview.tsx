import {inRange,rangeFlow,rangeLabel,type DateRange} from "./period";
import {
  ArrowRight,
  LayoutGrid,
  Plus,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DialogSpec } from "./FinanceDialog";
import {
  budgetAmount,
  displayDate,
  monthName,
  monthOf,
  overview,
  sumMoney,
  type ChargeRow,
  type ExtendedPage as Page,
  type Snapshot,
} from "./model";
import { ChargeList, Empty, Insight, Panel, Progress } from "./ui";
import { spendingMargin } from "./planning";

const colors = [
  "#168468",
  "#dd9256",
  "#e5b270",
  "#db8da5",
  "#739bd6",
  "#8793aa",
];
interface Props {
  snapshot: Snapshot;
  month: string;
  range:DateRange;
  format: (n: number) => string;
  onNavigate: (page: Page) => void;
  onDialog: (dialog: DialogSpec) => void;
  onPay: (row: ChargeRow) => void;
}

export default function FinanceOverview({
  snapshot,
  month,
  range,
  format: value,
  onNavigate: go,
  onDialog,
  onPay,
}: Props) {
  const data = overview(snapshot, month,range);
  const margin = spendingMargin(snapshot);
  const flow=rangeFlow(snapshot,range);
  const ranked =
    data.ranked.length > 6
      ? [
          ...data.ranked.slice(0, 5),
          {
            name: "Demais categorias",
            value: sumMoney(data.ranked.slice(5), (r) => r.value),
          },
        ]
      : data.ranked;
  const upcoming = data.rows
    .filter((r) => r.open > 0 && (r.overdue || inRange(r.due_date,range) || (r.installment === 1 && inRange(r.entry.date,range))))
    .sort((a, b) => a.due_date.localeCompare(b.due_date))
    .slice(0, 5);
  const tooltip = {
    background: "var(--f-card)",
    border: "1px solid var(--f-line)",
    borderRadius: 12,
    fontSize: 12,
    color: "var(--f-text)",
  };
  return (
    <>
      <section className="f-balance-hero">
        <div className="f-balance-main">
          <div>
            <p>
              <span className="f-live-dot" /> SALDO DISPONÍVEL
            </p>
            <h2>{value(data.available)}</h2>
            <span>
              Margem estimada para novos gastos: {value(margin.amount)}
            </span>
            <button className="f-text-btn" onClick={() => go("planning")}>
              Entender previsão e simular compra <ArrowRight size={14} />
            </button>
          </div>
          <div className="f-balance-mark">
            <Wallet size={34} strokeWidth={1.25} />
          </div>
        </div>
        <div className="f-balance-bottom f-balance-four">
          <div>
            <span>Disponível hoje</span>
            <strong>{value(data.available)}</strong>
          </div>
          <div>
            <span>Dinheiro reservado</span>
            <strong>{value(data.reserved)}</strong>
          </div>
          <div>
            <span>Compras no período</span>
            <strong>{value(data.purchaseTotal)}</strong>
          </div>
          <div className={(range.end < snapshot.today ? data.income-data.purchaseTotal : data.projected) < 0 ? "f-negative" : ""}>
            <span>
              {range.end < snapshot.today ? "Recebido menos compras" : "Sobra prevista até " + range.end.split("-").reverse().join("/")}{" "}
              <span
                title={range.end < snapshot.today ? "Receitas recebidas menos o valor integral das compras do período, inclusive as parceladas." : "Saldo livre mais receitas previstas, descontando pendências até a data final."}
                className="f-info-hint"
              >
                ?
              </span>
            </span>
            <strong>{value(range.end < snapshot.today ? data.income-data.purchaseTotal : data.projected)}</strong>
          </div>
        </div>
      </section>
      <div className="period-line"><strong>{rangeLabel(range)}</strong><span>Recebido <b>{value(data.income)}</b></span><span>A pagar no período <b>{value(sumMoney(data.current, r => r.open))}</b></span></div>
      <div className="f-dashboard-grid">
        <Panel
          title="Fluxo de caixa"
          subtitle={`Recebimentos e pagamentos reais · ${rangeLabel(range)}`}
          className="f-flow-panel"
          action={<span className="f-small-label">EM R$</span>}
        >
          <div className="f-chart-legend">
            <span>
              <i style={{ background: colors[0] }} />
              Entradas
            </span>
            <span>
              <i style={{ background: colors[1] }} />
              Pagamentos
            </span>
          </div>
          <div className="f-flow-chart">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={flow}
                margin={{ left: -14, right: 8, top: 12, bottom: 0 }}
              >
                <defs>
                  <linearGradient
                    id="f-income-fill"
                    x1="0"
                    y1="0"
                    x2="0"
                    y2="1"
                  >
                    <stop
                      offset="0%"
                      stopColor={colors[0]}
                      stopOpacity={0.25}
                    />
                    <stop offset="100%" stopColor={colors[0]} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 5"
                  vertical={false}
                  stroke="var(--f-line)"
                />
                <XAxis
                  dataKey="name"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 11, fill: "var(--f-muted)" }}
                />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: "var(--f-muted)" }}
                  tickFormatter={(n) =>
                    value(0) === "••••"
                      ? "••"
                      : new Intl.NumberFormat("pt-BR", {
                          notation: "compact",
                        }).format(Number(n))
                  }
                />
                <Tooltip
                  formatter={(n) => value(Number(n))}
                  contentStyle={tooltip}
                />
                <Area
                  type="monotone"
                  dataKey="Receitas"
                  stroke={colors[0]}
                  fill="url(#f-income-fill)"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="Saídas"
                  stroke={colors[1]}
                  fill="transparent"
                  strokeWidth={2.5}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel
          title="Para onde vai o dinheiro"
          subtitle="Valor total por categoria na data da compra"
          className="f-category-panel"
        >
          {ranked.length ? (
            <>
              <div className="f-donut">
                <ResponsiveContainer width="100%" height={170} minWidth={0}>
                  <PieChart>
                    <Pie
                      data={ranked}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={56}
                      outerRadius={72}
                      paddingAngle={3}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {ranked.map((r, i) => (
                        <Cell key={r.name} fill={colors[i]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(n) => value(Number(n))}
                      contentStyle={tooltip}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div>
                  <small>Compras</small>
                  <strong>{value(data.purchaseTotal)}</strong>
                </div>
              </div>
              <div className="f-category-legend">
                {ranked.map((r, i) => (
                  <div key={r.name}>
                    <span>
                      <i style={{ background: colors[i] }} />
                      {r.name}
                    </span>
                    <strong>
                      {Math.round((r.value / data.purchaseTotal) * 100)}%
                    </strong>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <Empty
              title="Seu mapa de gastos começa aqui"
              text="Registre uma despesa para descobrir quais categorias pesam mais no período."
            />
          )}
        </Panel>
        <Panel
          title="No seu radar"
          subtitle={
            data.overdue.length
              ? `${data.overdue.length} compromisso(s) em atraso precisam de atenção`
              : "Vencimentos do período e primeiras parcelas de compras do período, inclusive na próxima fatura"
          }
          action={
            <button className="f-text-btn" onClick={() => go("expenses")}>
              Ver todos
              <ArrowRight size={14} />
            </button>
          }
          className="f-radar-panel"
        >
          <p className="ledger-caption">Em aberto · atrasos, vencimentos e compras do período</p>
          {!upcoming.length ? <Empty title="Nenhuma pendência" text="Compras já pagas aparecem em Despesas e no gráfico por categoria."/> : <ChargeList
            rows={upcoming}
            snapshot={snapshot}
            format={value}
            onPay={onPay}
            compact
          />}
        </Panel>
        <Panel
          title="Maiores gastos do período"
          subtitle="O que mais comprometeu seu orçamento"
          className="f-biggest-panel"
        >
          {data.purchases.length ? (
            <div className="f-ranking">
              {[...data.purchases]
                .sort((a, b) => b.amount - a.amount)
                .slice(0, 5)
                .map((r, i) => (
                  <div key={r.id}>
                    <span className="f-ranking-number">0{i + 1}</span>
                    <div>
                      <strong>{r.description}</strong>
                      <small>
                        {r.category}
                         · {displayDate(r.date)}</small>
                    </div>
                    <strong>{value(r.amount)}</strong>
                  </div>
                ))}
            </div>
          ) : (
            <Empty
              title="Sem compromissos neste período"
              text="Compras no cartão aparecerão no mês da fatura, conforme o fechamento."
            />
          )}
        </Panel>
      </div>
      <div className="f-bottom-grid">
        <Panel
          title={`Seus limites · ${monthName(month)}`}
          subtitle="Orçamento é planejamento, não saldo bancário"
          action={
            <button className="f-text-btn" onClick={() => go("budgets")}>
              Planejar
              <ArrowRight size={14} />
            </button>
          }
        >
          {snapshot.budgets.length ? (
            <div className="f-budget-preview">
              {snapshot.budgets.slice(0, 4).map((b) => {
                const spent = sumMoney(
                  data.rows.filter((c) => c.entry.budget_id === b.id && monthOf(c.due_date) === month),
                  (c) => c.amount,
                );
                return (
                  <div key={b.id}>
                    <div>
                      <span>{b.name}</span>
                      <strong>
                        {value(spent)}{" "}
                        <small>
                          / {value(budgetAmount(snapshot, b.id, month))}
                        </small>
                      </strong>
                    </div>
                    <Progress
                      value={
                        budgetAmount(snapshot, b.id, month) > 0
                          ? (spent / budgetAmount(snapshot, b.id, month)) * 100
                          : spent > 0
                            ? 101
                            : 0
                      }
                      color={b.color}
                      label={b.name}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <Empty
              title="Dê um limite aos seus gastos"
              text="Crie tetos para o dia a dia e para seus cartões."
              action={
                <button
                  className="f-primary-btn"
                  onClick={() => onDialog({ kind: "budget" })}
                >
                  <Plus size={15} />
                  Criar orçamento
                </button>
              }
            />
          )}
        </Panel>
        <Panel
          title="Uma leitura rápida"
          subtitle="Sinais úteis para decidir o próximo passo"
        >
          <div className="f-insight-list">
            {range.end >= snapshot.today && <Insight
              icon={<ShieldCheck />}
              title={
                data.projected >= 0
                  ? "Saldo previsto positivo"
                  : "Os compromissos superam o saldo livre"
              }
              text={
                data.projected >= 0
                  ? "A sobra prevista considera o dinheiro liberado, as receitas previstas e o que ainda falta pagar até o mês selecionado."
                  : "Revise despesas, ajuste seus tetos ou libere uma parte das reservas. A previsão não usa automaticamente suas receitas extras."
              }
            />}
            <Insight
              icon={<LayoutGrid />}
              title={
                data.ranked[0]
                  ? `${data.ranked[0].name} lidera seus gastos`
                  : "Cada gasto conta uma história"
              }
              text={
                data.ranked[0]
                  ? `${Math.round((data.ranked[0].value / data.purchaseTotal) * 100)}% das compras do período estão nesta categoria. Abra Despesas para conferir os detalhes.`
                  : "Use categorias consistentes nos lançamentos para enxergar seus hábitos com clareza."
              }
            />
          </div>
        </Panel>
      </div>
    </>
  );
}
