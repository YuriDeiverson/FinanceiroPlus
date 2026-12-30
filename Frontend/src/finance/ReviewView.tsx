import { useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCheck,
  Clock3,
  History,
  LockKeyhole,
  RotateCcw,
  Wallet,
} from "lucide-react";
import { addDays, financialForecast } from "./planning";
import {
  displayDate,
  monthName,
  monthOf,
  overview,
  type ExtendedAction,
  type ExtendedPage,
  type Snapshot,
} from "./model";
import type { PlanningDialogSpec } from "./PlanningDialog";
import { Empty, Metric, Panel } from "./ui";

interface Props {
  snapshot: Snapshot;
  month: string;
  format: (n: number) => string;
  onDialog: (s: PlanningDialogSpec) => void;
  onNavigate: (p: ExtendedPage) => void;
  onCommand: (
    a: ExtendedAction,
    p: Record<string, unknown>,
    request: string,
  ) => Promise<void>;
}
const steps = [
  {
    id: "transactions",
    title: "Conferir lançamentos",
    text: "Confira se receitas, compras e contas conhecidas foram registradas.",
  },
  {
    id: "accounts",
    title: "Conferir saldos reais",
    text: "Confira se o saldo disponível corresponde às receitas e despesas que você registrou.",
  },
  {
    id: "payments",
    title: "Revisar pagamentos",
    text: "Confirme apenas o que realmente foi pago. Pendências continuam abertas e podem passar para o próximo mês.",
  },
  {
    id: "reserves",
    title: "Decidir o destino da sobra",
    text: "Confira metas, reserva de emergência e valores que quer manter disponíveis.",
  },
  {
    id: "reviewed",
    title: "Olhar o próximo período",
    text: "Revise as próximas faturas, assinaturas e a projeção antes de concluir.",
  },
] as const;
const names: Record<string, string> = {
  add_entry: "Lançamento registrado",
  save_budget: "Orçamento atualizado",
  save_card: "Cartão atualizado",
  save_goal: "Meta atualizada",
  goal_move: "Movimentação de reserva",
  save_subscription: "Assinatura atualizada",
  release_income: "Reserva liberada",
  receive_income: "Receita confirmada",
  pay_invoice: "Fatura paga",
  pay_charge: "Despesa paga",
  save_account: "Conta atualizada",
  transfer: "Transferência, aporte ou resgate",
  reconcile: "Saldo conferido",
  save_income_plan: "Previsão atualizada",
  receive_plan: "Recebimento previsto confirmado",
  allocate_income: "Receita distribuída",
  save_allocation_profile: "Padrão de distribuição atualizado",
  refund_entry: "Lançamento estornado",
  reverse_payment: "Pagamento estornado",
  save_review: "Revisão salva",
  close_month: "Mês fechado",
  reopen_month: "Mês reaberto",
  save_settings: "Premissas atualizadas",
};
export default function ReviewView(props: Props) {
  const [tab, setTab] = useState("start");
  if (tab === "start")
    return (
      <section className="n-review-start">
        <span className="f-eyebrow">NO SEU RITMO</span>
        <h2>
          Um mês conferido.
          <br />
          Um próximo passo claro.
        </h2>
        <p>
          Aqui você confere pagamentos e guarda um resumo do mês. Isso não paga
          contas nem movimenta seu dinheiro.
        </p>
        <button className="f-primary-btn" onClick={() => setTab("monthly")}>
          Conferir e fechar o mês
          <ArrowRight size={16} />
        </button>
        <button className="n-review-link" onClick={() => setTab("history")}>
          <History size={20} />
          <span>
            <strong>Ver alterações e corrigir registros</strong>
            <small>Histórico, estornos e pagamentos confirmados</small>
          </span>
          <ArrowRight size={16} />
        </button>
        <button className="f-text-btn" onClick={() => setTab("weekly")}>
          Prefiro uma revisão semanal rápida
        </button>
      </section>
    );
  return (
    <>
      <button
        className="f-text-btn n-review-back"
        onClick={() => setTab("start")}
      >
        <ArrowLeft size={15} />
        Voltar às opções
      </button>
      <div className="f-planning-tabs" role="tablist" aria-label="Revisões">
        <button
          role="tab"
          aria-selected={tab === "weekly"}
          onClick={() => setTab("weekly")}
        >
          Revisão semanal
        </button>
        <button
          role="tab"
          aria-selected={tab === "monthly"}
          onClick={() => setTab("monthly")}
        >
          Fechamento mensal
        </button>
        <button
          role="tab"
          aria-selected={tab === "history"}
          onClick={() => setTab("history")}
        >
          Histórico e estornos
        </button>
      </div>
      {tab === "history" ? (
        <HistoryView {...props} />
      ) : (
        <ReviewWizard
          key={`${tab}:${props.month}`}
          {...props}
          kind={tab as "weekly" | "monthly"}
        />
      )}
    </>
  );
}
function ReviewWizard({
  snapshot: s,
  month,
  format: value,
  onDialog,
  onNavigate,
  onCommand,
  kind,
}: Props & { kind: "weekly" | "monthly" }) {
  const today = new Date(`${s.today}T12:00:00`),
    weekStart = addDays(s.today, -((today.getDay() + 6) % 7)),
    period = kind === "weekly" ? weekStart : `${month}-01`;
  const saved = (s.reviews || []).find(
    (r) => r.kind === kind && r.period === period,
  );
  const [checklist, setChecklist] = useState<Record<string, boolean>>(
      saved?.checklist || {},
    ),
    [notes, setNotes] = useState(saved?.notes || ""),
    [step, setStep] = useState(0),
    [allowCurrent, setAllowCurrent] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false),
    request = useRef({ signature: "", id: "" });
  const closed =
      (s.periods || []).find((p) => monthOf(p.month) === month)?.closed ||
      false,
    closures = (s.closures || [])
      .filter((c) => monthOf(c.month) === month)
      .sort((a, b) => b.revision - a.revision);
  const data = overview(s, month),
    forecast = financialForecast(s),
    current = steps[step],
    complete = steps.every((t) => checklist[t.id]);
  async function submit(close = false) {
    if (lock.current) return;
    const action = close ? "close_month" : "save_review",
      payload = {
        kind,
        month: `${month}-01`,
        date: s.today,
        checklist,
        notes,
        allow_current: allowCurrent,
      };
    const signature = JSON.stringify([action, payload]);
    if (request.current.signature !== signature)
      request.current = { signature, id: crypto.randomUUID() };
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onCommand(action, payload, request.current.id);
      request.current = { signature: "", id: "" };
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <div className="f-metric-grid">
        <Metric
          label={kind === "weekly" ? "Semana iniciada em" : "Mês selecionado"}
          amount={kind === "weekly" ? displayDate(weekStart) : monthName(month)}
          note="Uma conferência consciente, sem confirmar pagamentos automaticamente."
        />
        <Metric
          label="Compromissos ainda abertos"
          amount={value(data.pending)}
          note="Inclui atrasados até o mês selecionado."
        />
        <Metric
          label="Etapas conferidas"
          amount={`${steps.filter((t) => checklist[t.id]).length}/5`}
          note={
            closed && kind === "monthly"
              ? "Este mês possui fechamento preservado."
              : "Salve o progresso e continue quando preferir."
          }
        />
      </div>
      {closed && kind === "monthly" ? (
        <Panel
          title="Fechamento preservado"
          subtitle="Para corrigir lançamentos deste mês, reabra com um motivo. O original fica guardado."
          action={
            <button
              className="f-primary-btn"
              onClick={() => onDialog({ kind: "reopen", month })}
            >
              <RotateCcw size={15} />
              Reabrir mês
            </button>
          }
        >
          <p className="f-closed-message">
            <LockKeyhole size={20} />
            Revisão {closures[0]?.revision} · {monthName(month)}
          </p>
        </Panel>
      ) : (
        <Panel
          title={
            kind === "weekly"
              ? "Sua revisão semanal, em cinco passos"
              : "Fechamento mensal guiado"
          }
          subtitle="Marcar uma etapa significa que você conferiu as informações; não registra pagamentos."
        >
          <div className="f-review-stepper">
            {steps.map((t, i) => (
              <button
                key={t.id}
                className={step === i ? "is-active" : ""}
                aria-label={`Etapa ${i + 1}: ${t.title}`}
                onClick={() => setStep(i)}
              >
                <span>{checklist[t.id] ? <Check size={13} /> : i + 1}</span>
                <small>{t.title}</small>
              </button>
            ))}
          </div>
          <section className="f-review-step">
            <p className="f-eyebrow">ETAPA {step + 1} DE 5</p>
            <h3>{current.title}</h3>
            <p>{current.text}</p>
            {step === 0 && (
              <div className="f-review-context">
                <span>
                  {
                    s.entries.filter(
                      (e) =>
                        !e.cancelled &&
                        (kind === "weekly"
                          ? e.date >= weekStart && e.date <= s.today
                          : monthOf(e.date) === month),
                    ).length
                  }{" "}
                  lançamento(s) no período.
                </span>
                <div className="f-inline-actions">
                  <button
                    className="f-secondary-btn"
                    onClick={() => onNavigate("income")}
                  >
                    Conferir receitas
                  </button>
                  <button
                    className="f-secondary-btn"
                    onClick={() => onNavigate("expenses")}
                  >
                    Conferir despesas
                  </button>
                </div>
              </div>
            )}
            {step === 1 && (
              <div className="f-review-context">
                <p>
                  Saldo disponível: <strong>{value(data.available)}</strong>
                </p>
                <p className="f-field-note">
                  Se faltar algum valor, confira suas receitas e pagamentos
                  antes de continuar.
                </p>
                <button
                  className="f-secondary-btn"
                  onClick={() => onNavigate("income")}
                >
                  Conferir receitas
                </button>
              </div>
            )}
            {step === 2 && (
              <div className="f-review-context">
                <p>
                  {data.overdue.length} compromisso(s) em atraso ·{" "}
                  {value(data.pending)} ainda abertos até o mês.
                </p>
                <p className="f-field-note">
                  Você pode fechar o mês reconhecendo as pendências. Elas
                  continuam visíveis e não são quitadas pelo fechamento.
                </p>
                <button
                  className="f-secondary-btn"
                  onClick={() => onNavigate("cards")}
                >
                  Conferir faturas
                </button>
              </div>
            )}
            {step === 3 && (
              <div className="f-review-context">
                <p>
                  Disponível hoje: <strong>{value(data.available)}</strong> ·
                  reservado: <strong>{value(data.reserved)}</strong>
                </p>
                <div className="f-inline-actions">
                  <button
                    className="f-secondary-btn"
                    onClick={() => onNavigate("goals")}
                  >
                    Ver metas e reservas
                  </button>
                  <button
                    className="f-secondary-btn"
                    onClick={() => onNavigate("planning")}
                  >
                    Ver distribuição das receitas
                  </button>
                </div>
              </div>
            )}
            {step === 4 && (
              <div className="f-review-context">
                <p>
                  Menor sobra estimada do próximo período:{" "}
                  <strong>{value(forecast.months[1]?.minimum || 0)}</strong>
                </p>
                <button
                  className="f-secondary-btn"
                  onClick={() => onNavigate("planning")}
                >
                  Conferir projeção e premissas
                </button>
                <label className="f-field f-review-notes">
                  <span>Notas da revisão</span>
                  <textarea
                    aria-label="Notas da revisão"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    maxLength={2000}
                    placeholder="O que decidiu ajustar, guardar ou conferir depois?"
                  />
                </label>
              </div>
            )}
            <label className="f-review-check">
              <input
                type="checkbox"
                checked={!!checklist[current.id]}
                onChange={(e) =>
                  setChecklist({ ...checklist, [current.id]: e.target.checked })
                }
              />
              <span>Conferi esta etapa e entendi as pendências.</span>
            </label>
          </section>
          {error && (
            <p className="f-form-error" role="alert">
              {error}
            </p>
          )}
          <div className="f-review-controls">
            <button
              className="f-secondary-btn"
              onClick={() => void submit(false)}
              disabled={busy}
            >
              Salvar progresso
            </button>
            <div className="f-inline-actions">
              {step > 0 && (
                <button
                  className="f-secondary-btn"
                  onClick={() => setStep((n) => n - 1)}
                >
                  <ArrowLeft size={14} />
                  Voltar
                </button>
              )}
              {step < 4 ? (
                <button
                  className="f-primary-btn"
                  onClick={() => setStep((n) => n + 1)}
                  disabled={!checklist[current.id]}
                >
                  Continuar
                  <ArrowRight size={14} />
                </button>
              ) : kind === "weekly" ? (
                <button
                  className="f-primary-btn"
                  onClick={() => void submit(false)}
                  disabled={!complete || busy}
                >
                  <CheckCheck size={15} />
                  Concluir revisão
                </button>
              ) : (
                <button
                  className="f-primary-btn"
                  onClick={() => void submit(true)}
                  disabled={
                    !complete ||
                    busy ||
                    month > monthOf(s.today) ||
                    (month === monthOf(s.today) && !allowCurrent)
                  }
                >
                  <LockKeyhole size={15} />
                  Fechar mês
                </button>
              )}
            </div>
          </div>
          {kind === "monthly" && step === 4 && month === monthOf(s.today) && (
            <label className="f-checkbox f-current-close">
              <input
                type="checkbox"
                checked={allowCurrent}
                onChange={(e) => setAllowCurrent(e.target.checked)}
              />
              Entendo que o mês ainda é o atual. Novos lançamentos nele exigirão
              reabertura.
            </label>
          )}
          {kind === "monthly" && month > monthOf(s.today) && (
            <p className="f-field-note">
              Meses futuros podem ser planejados, mas não fechados.
            </p>
          )}
        </Panel>
      )}
      {kind === "monthly" && (
        <Panel
          title="Versões do fechamento"
          subtitle="Cada revisão guarda os valores conferidos naquele fechamento, sem substituir a versão anterior."
        >
          {closures.length ? (
            <div className="f-closure-history">
              {closures.map((c) => (
                <article key={c.id}>
                  <div>
                    <span className="f-closure-version">
                      <History size={15} />
                      Revisão {c.revision}
                    </span>
                    <small>
                      {new Date(c.created_at).toLocaleString("pt-BR")}
                    </small>
                  </div>
                  <dl>
                    <div>
                      <dt>Receitas do período</dt>
                      <dd>{value(Number(c.summary.income))}</dd>
                    </div>
                    <div>
                      <dt>Compromissos do mês</dt>
                      <dd>{value(Number(c.summary.expenses))}</dd>
                    </div>
                    <div>
                      <dt>Pagamentos de caixa</dt>
                      <dd>{value(Number(c.summary.cash_paid))}</dd>
                    </div>
                    <div>
                      <dt>Pendente na data de corte</dt>
                      <dd>{value(Number(c.summary.pending_as_of))}</dd>
                    </div>
                  </dl>
                  <p>{c.notes || "Sem notas adicionais."}</p>
                  <small>
                    Visão até{" "}
                    {String(c.summary.as_of || "")
                      .split("-")
                      .reverse()
                      .join("/")}
                  </small>
                </article>
              ))}
            </div>
          ) : (
            <Empty
              title="Seu primeiro fechamento fica guardado aqui"
              text="Conclua as cinco etapas. Se precisar corrigir depois, reabra com motivo e crie uma nova revisão."
            />
          )}
        </Panel>
      )}
    </>
  );
}
function HistoryView({ snapshot: s, format: value, onDialog }: Props) {
  const [visible, setVisible] = useState(30),
    [filter, setFilter] = useState("all");
  const events = (s.audit || []).filter(
    (a) =>
      filter === "all" ||
      (filter === "refunds" &&
        ["refund_entry", "reverse_payment"].includes(a.action)) ||
      (filter === "closures" &&
        ["close_month", "reopen_month"].includes(a.action)),
  );
  const payments = s.payments
    .filter((p) => p.kind !== "card_credit")
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (
    <>
      <Panel
        title="Pagamentos e correções"
        subtitle="Estornos preservam o original. Pagamentos ligados a compras já estornadas têm o crédito tratado no estorno da compra."
      >
        <div className="f-ledger-list">
          {payments.slice(0, 30).map((p) => {
            const reversal = s.reversals?.find((r) => r.payment_id === p.id),
              cancelled = s.allocations
                .filter((a) => a.payment_id === p.id)
                .some((a) =>
                  s.charges.some(
                    (ch) =>
                      ch.id === a.charge_id &&
                      s.entries.some(
                        (e) => e.id === ch.entry_id && e.cancelled,
                      ),
                  ),
                );
            return (
              <article key={p.id}>
                <span className="f-transaction-icon">
                  <Wallet size={16} />
                </span>
                <div>
                  <strong>
                    {p.kind === "invoice"
                      ? `Fatura · ${s.cards.find((c) => c.id === p.card_id)?.name || "Cartão"}`
                      : "Pagamento de despesa"}
                  </strong>
                  <p>
                    {displayDate(p.paid_on)} · {value(p.amount)}
                  </p>
                  {reversal && (
                    <small>
                      Estornado em {displayDate(reversal.date)} ·{" "}
                      {reversal.reason}
                    </small>
                  )}
                </div>
                {reversal ? (
                  <span className="f-badge amber">Estornado</span>
                ) : cancelled ? (
                  <span className="f-badge">Compra estornada</span>
                ) : (
                  <button
                    className="f-text-btn"
                    onClick={() => onDialog({ kind: "reversal", payment: p })}
                  >
                    <RotateCcw size={14} />
                    Estornar pagamento
                  </button>
                )}
              </article>
            );
          })}
        </div>
        {!payments.length && (
          <p className="f-field-note">
            Pagamentos confirmados aparecerão aqui.
          </p>
        )}
      </Panel>
      <Panel
        title="Histórico de decisões"
        subtitle="Registro de alterações, motivos, estornos e fechamentos."
        action={
          <select
            aria-label="Filtrar histórico"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value);
              setVisible(30);
            }}
          >
            <option value="all">Todas as alterações</option>
            <option value="refunds">Estornos</option>
            <option value="closures">Fechamentos</option>
          </select>
        }
      >
        <div className="f-audit-list">
          {events.slice(0, visible).map((e) => (
            <article key={e.id}>
              <span>
                <Clock3 size={15} />
              </span>
              <div>
                <strong>{names[e.action] || "Alteração registrada"}</strong>
                <p>
                  {e.reason ||
                    String(
                      e.after_data?.description ||
                        e.after_data?.name ||
                        "Registro preservado no seu histórico.",
                    )}
                </p>
                <small>{new Date(e.created_at).toLocaleString("pt-BR")}</small>
                {e.action === "refund_entry" && (
                  <p className="f-field-note">
                    {(() => {
                      const refund = s.refunds?.find(
                        (r) => r.id === e.entity_id,
                      );
                      return refund
                        ? `Valor ${value(refund.amount)} · retorno em conta ${value(refund.cash_amount)} · crédito no cartão ${value(refund.card_credit)}`
                        : "";
                    })()}
                  </p>
                )}
              </div>
            </article>
          ))}
        </div>
        {!events.length && (
          <Empty
            title="Suas decisões ficam rastreáveis"
            text="As próximas alterações, conferências e correções aparecerão aqui."
          />
        )}
        {events.length > visible && (
          <button
            className="f-load-more"
            onClick={() => setVisible((n) => n + 30)}
          >
            Mostrar mais alterações
          </button>
        )}
      </Panel>
    </>
  );
}
