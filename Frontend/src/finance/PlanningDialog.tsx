import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { ArrowRight, Info, X } from "lucide-react";
import {
  accountBalance,
  settingsOf,
  type Account,
  type IncomePlan,
} from "./planning";
import {
  money,
  numberInput,
  type Entry,
  type ExtendedAction,
  type Payment,
  type Snapshot,
} from "./model";

export type PlanningDialogSpec =
  | { kind: "settings" }
  | { kind: "income_plan"; item?: IncomePlan }
  | { kind: "receive_plan"; plan: IncomePlan; occurrence: string }
  | { kind: "allocation"; entry: Entry }
  | { kind: "profile"; category?: string }
  | { kind: "account"; item?: Account }
  | { kind: "transfer" }
  | { kind: "reconcile"; account: Account }
  | { kind: "refund"; entry: Entry }
  | { kind: "reversal"; payment: Payment }
  | { kind: "reopen"; month: string };
interface Props {
  spec: PlanningDialogSpec;
  snapshot: Snapshot;
  onClose: () => void;
  onSubmit: (
    action: ExtendedAction,
    payload: Record<string, unknown>,
    request: string,
  ) => Promise<void>;
}
function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={`f-field ${wide ? "f-wide" : ""}`}>
      <span>{label}</span>
      {children}
    </label>
  );
}
const sources = [
  "Salário",
  "Freelance",
  "Investimentos",
  "Rendimentos",
  "Presente",
  "Venda",
  "Outros",
];
export default function PlanningDialog({
  spec,
  snapshot: s,
  onClose,
  onSubmit,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null),
    lock = useRef(false),
    request = useRef({ signature: "", id: "" });
  const [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const settings = settingsOf(s),
    plan = spec.kind === "income_plan" ? spec.item : undefined;
  const [category, setCategory] = useState(
    spec.kind === "profile"
      ? spec.category || "Salário"
      : plan?.category || "Salário",
  );
  const profile = (s.allocation_profiles || []).find(
    (p) => p.category === category,
  );
  const [available, setAvailable] = useState(
    String(
      spec.kind === "allocation"
        ? spec.entry.income_available
        : (profile?.available_percent ?? (category === "Salário" ? 100 : 0)),
    ),
  );
  const [parts, setParts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      s.goals.map((g) => [
        g.id,
        String(
          spec.kind === "allocation"
            ? ((s.income_allocations || []).find(
                (a) => a.entry_id === spec.entry.id && a.goal_id === g.id,
              )?.amount ??
                (spec.entry.reserve_goal_id === g.id
                  ? spec.entry.amount - spec.entry.income_available
                  : 0))
            : profile?.goals.find((p) => p.goal_id === g.id)?.percent || 0,
        ),
      ]),
    ),
  );
  const [date, setDate] = useState(s.today),
    [accountKind, setAccountKind] = useState(
      spec.kind === "account" ? spec.item?.kind || "checking" : "checking",
    );
  const accounts = s.accounts || [],
    liquid = accounts.filter((a) => a.kind !== "investment" && a.active);
  const [from, setFrom] = useState(accounts[0]?.id || ""),
    [to, setTo] = useState(accounts[1]?.id || ""),
    [amount, setAmount] = useState("");
  const [principal, setPrincipal] = useState("");
  const src = accounts.find((a) => a.id === from),
    dst = accounts.find((a) => a.id === to),
    contribution = src?.kind !== "investment" && dst?.kind === "investment",
    redemption =
      src?.kind === "investment" && !!dst && dst.kind !== "investment";
  const title = {
    settings: "Suas regras de planejamento",
    income_plan: "Planeje um recebimento",
    receive_plan: "Confirmar recebimento previsto",
    allocation: "Dê um destino à receita",
    profile: "Distribuição padrão de receitas",
    account: "Organize suas contas",
    transfer: "Mover dinheiro entre contas",
    reconcile: "Conferir o saldo real",
    refund:
      spec.kind === "refund" && spec.entry.type === "income"
        ? "Anular receita com histórico"
        : "Estornar compra com histórico",
    reversal: "Estornar pagamento",
    reopen: "Reabrir mês para correção",
  }[spec.kind];
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = old;
    };
  }, []);
  const number = (value: string) => numberInput(value) || 0;
  const total =
      number(available) +
      Object.values(parts).reduce((n, v) => n + number(v), 0),
    limit = spec.kind === "allocation" ? spec.entry.amount : 100;
  const chooseCategory = (next: string) => {
    setCategory(next);
    const p = (s.allocation_profiles || []).find((p) => p.category === next);
    setAvailable(
      String(p?.available_percent ?? (next === "Salário" ? 100 : 0)),
    );
    setParts(
      Object.fromEntries(
        s.goals.map((g) => [
          g.id,
          String(p?.goals.find((a) => a.goal_id === g.id)?.percent || 0),
        ]),
      ),
    );
  };
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    if (!navigator.onLine) {
      setError(
        "Sem conexão. Conecte-se para confirmar; seus campos continuam aqui.",
      );
      return;
    }
    const form = new FormData(event.currentTarget),
      str = (key: string) => String(form.get(key) || ""),
      num = (key: string) => numberInput(form.get(key)),
      signed = (key: string) => {
        const text = str(key).replace(",", ".");
        return /^-?\d+(\.\d{1,2})?$/.test(text) ? Number(text) : NaN;
      };
    let action: ExtendedAction, payload: Record<string, unknown>;
    switch (spec.kind) {
      case "settings":
        action = "save_settings";
        payload = {
          default_account: str("default_account") || null,
          next_income_date: str("next_income_date") || null,
          buffer: num("buffer"),
          include_budget_buffer: form.has("include_budget_buffer"),
          preserve_goals: form.has("preserve_goals"),
          essential_monthly: str("essential_monthly")
            ? num("essential_monthly")
            : null,
          emergency_months: num("emergency_months"),
          goal_day: num("goal_day"),
        };
        break;
      case "income_plan":
        action = "save_income_plan";
        payload = {
          id: plan?.id,
          name: str("name").trim(),
          amount: num("amount"),
          category,
          day: num("day"),
          start_month: `${str("start_month")}-01`,
          end_month: str("end_month") ? `${str("end_month")}-01` : null,
          reliable: form.has("reliable"),
          active: form.has("active"),
          account_id: str("account_id") || null,
        };
        break;
      case "receive_plan":
        action = "receive_plan";
        payload = {
          plan_id: spec.plan.id,
          occurrence: spec.occurrence,
          date,
          amount: num("amount"),
        };
        break;
      case "allocation":
        action = "allocate_income";
        payload = {
          id: spec.entry.id,
          available: numberInput(available),
          goals: s.goals
            .map((g) => ({
              goal_id: g.id,
              amount: numberInput(parts[g.id] || "0"),
            }))
            .filter((a) => a.amount > 0),
        };
        if (
          !Number.isFinite(numberInput(available)) ||
          Object.values(parts).some(
            (p) => !Number.isFinite(numberInput(p || "0")),
          )
        ) {
          setError("Confira os valores da distribuição.");
          return;
        }
        if (total > limit + 0.001) {
          setError("A soma ultrapassa o valor da receita.");
          return;
        }
        break;
      case "profile":
        action = "save_allocation_profile";
        payload = {
          category,
          available_percent: numberInput(available),
          goals: s.goals
            .map((g) => ({
              goal_id: g.id,
              percent: numberInput(parts[g.id] || "0"),
            }))
            .filter((a) => a.percent > 0),
        };
        if (
          !Number.isFinite(numberInput(available)) ||
          Object.values(parts).some(
            (p) => !Number.isFinite(numberInput(p || "0")),
          ) ||
          total > 100.001
        ) {
          setError(
            "Confira os percentuais. A soma pode ser no máximo cem por cento.",
          );
          return;
        }
        break;
      case "account":
        action = "save_account";
        payload = {
          id: spec.item?.id,
          name: str("name").trim(),
          kind: accountKind,
          date,
          opening_balance: spec.item ? 0 : signed("opening_balance"),
        };
        break;
      case "transfer":
        action = "transfer";
        payload = {
          from_account: from,
          to_account: to,
          date,
          amount: num("amount"),
          description: str("description"),
          principal: redemption ? num("principal") : 0,
          remaining_balance: redemption ? num("remaining_balance") : 0,
          release_principal: form.has("release_principal"),
          funding_type: str("funding").split(":")[0] || "available",
          funding_id: str("funding").split(":")[1] || null,
        };
        break;
      case "reconcile":
        action = "reconcile";
        payload = {
          account_id: spec.account.id,
          date,
          observed: signed("observed"),
          adjust: form.has("adjust"),
          reason: str("reason").trim(),
        };
        break;
      case "refund":
        action = "refund_entry";
        payload = {
          id: spec.entry.id,
          date,
          reason: str("reason").trim(),
          account_id: str("account_id") || null,
        };
        break;
      case "reversal":
        action = "reverse_payment";
        payload = { id: spec.payment.id, date, reason: str("reason").trim() };
        break;
      case "reopen":
        action = "reopen_month";
        payload = { month: `${spec.month}-01`, reason: str("reason").trim() };
        break;
    }
    if (
      Object.values(payload).some(
        (v) => typeof v === "number" && !Number.isFinite(v),
      )
    ) {
      setError("Confira os valores e use até duas casas decimais.");
      return;
    }
    const signature = JSON.stringify([action, payload]);
    if (request.current.signature !== signature)
      request.current = { signature, id: crypto.randomUUID() };
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      await onSubmit(action, payload, request.current.id);
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "Não foi possível confirmar."} Seus campos foram mantidos.`,
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  const accountSelect = (selected?: string | null) => (
    <select
      name="account_id"
      aria-label="Conta"
      defaultValue={selected || settings.default_account || liquid[0]?.id}
      required
    >
      {liquid.map((a) => (
        <option key={a.id} value={a.id}>
          {a.name}
        </option>
      ))}
    </select>
  );
  const dateField = (
    <Field label="Data">
      <input
        aria-label="Data"
        type="date"
        name="date"
        value={date}
        max={s.today}
        onChange={(e) => setDate(e.target.value)}
        required
      />
    </Field>
  );
  const reasonField = (
    <Field label="Motivo" wide>
      <textarea
        name="reason"
        aria-label="Motivo"
        minLength={3}
        maxLength={500}
        required
        placeholder="Descreva o que aconteceu para manter o histórico claro."
      />
    </Field>
  );
  return (
    <dialog
      ref={dialog}
      className="f-dialog f-planning-dialog"
      aria-labelledby="planning-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!lock.current) onClose();
      }}
    >
      <div className="f-dialog-handle" />
      <header className="f-dialog-heading">
        <div>
          <p className="f-eyebrow">PLANEJE COM CLAREZA</p>
          <h2 id="planning-dialog-title">{title}</h2>
        </div>
        <button
          className="f-icon-btn"
          type="button"
          disabled={saving}
          onClick={onClose}
          aria-label="Fechar formulário"
        >
          <X size={20} />
        </button>
      </header>
      <form className="f-form" onSubmit={submit}>
        <fieldset disabled={saving}>
          <div className="f-form-grid">
            {spec.kind === "settings" && (
              <>
                <Field label="Próximo recebimento (opcional)">
                  <input
                    type="date"
                    name="next_income_date"
                    aria-label="Próximo recebimento"
                    defaultValue={settings.next_income_date || ""}
                  />
                </Field>
                <Field label="Margem de segurança (R$)">
                  <input
                    name="buffer"
                    aria-label="Margem de segurança"
                    inputMode="decimal"
                    defaultValue={settings.buffer}
                    required
                  />
                </Field>
                <Field label="Conta padrão">
                  <select
                    name="default_account"
                    aria-label="Conta padrão"
                    defaultValue={settings.default_account || liquid[0]?.id}
                  >
                    {liquid.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Dia do aporte planejado">
                  <input
                    name="goal_day"
                    aria-label="Dia do aporte planejado"
                    type="number"
                    min="1"
                    max="31"
                    defaultValue={settings.goal_day}
                    required
                  />
                </Field>
                <Field label="Gasto essencial mensal (opcional)">
                  <input
                    name="essential_monthly"
                    aria-label="Gasto essencial mensal"
                    inputMode="decimal"
                    defaultValue={settings.essential_monthly || ""}
                    placeholder="Usar média do histórico"
                  />
                </Field>
                <Field label="Meta da reserva (meses)">
                  <input
                    name="emergency_months"
                    aria-label="Meta da reserva em meses"
                    type="number"
                    min="1"
                    max="36"
                    step="0.5"
                    defaultValue={settings.emergency_months}
                    required
                  />
                </Field>
                <label className="f-checkbox f-wide">
                  <input
                    type="checkbox"
                    name="include_budget_buffer"
                    defaultChecked={settings.include_budget_buffer}
                  />
                  Incluir os tetos ainda não usados na projeção
                </label>
                <label className="f-checkbox f-wide">
                  <input
                    type="checkbox"
                    name="preserve_goals"
                    defaultChecked={settings.preserve_goals}
                  />
                  Preservar os aportes planejados das metas
                </label>
                <p className="f-field-note f-wide">
                  As projeções são estimativas com base no que você informou. O
                  recebimento previsto não aumenta o saldo real até ser
                  confirmado.
                </p>
              </>
            )}
            {spec.kind === "receive_plan" && (
              <>
                <div className="f-operation-summary f-wide">
                  <span>{spec.plan.name}</span>
                  <strong>{money(spec.plan.amount)}</strong>
                  <small>
                    Previsão para{" "}
                    {spec.occurrence.split("-").reverse().join("/")}. Confirme a
                    data e o valor que realmente recebeu.
                  </small>
                </div>
                <Field label="Valor recebido (R$)">
                  <input
                    name="amount"
                    aria-label="Valor recebido"
                    inputMode="decimal"
                    defaultValue={spec.plan.amount}
                    required
                  />
                </Field>
                {dateField}
              </>
            )}
            {spec.kind === "income_plan" && (
              <>
                <Field label="Nome da previsão" wide>
                  <input
                    name="name"
                    aria-label="Nome da previsão"
                    defaultValue={plan?.name}
                    placeholder="Ex.: salário mensal"
                    maxLength={100}
                    required
                  />
                </Field>
                <Field label="Valor previsto (R$)">
                  <input
                    name="amount"
                    aria-label="Valor previsto"
                    inputMode="decimal"
                    defaultValue={plan?.amount}
                    required
                  />
                </Field>
                <Field label="Dia do recebimento">
                  <input
                    name="day"
                    aria-label="Dia do recebimento"
                    type="number"
                    min="1"
                    max="31"
                    defaultValue={plan?.day || 5}
                    required
                  />
                </Field>
                <Field label="Origem">
                  <select
                    aria-label="Origem"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {sources.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Conta">{accountSelect(plan?.account_id)}</Field>
                <Field label="Mês inicial">
                  <input
                    name="start_month"
                    aria-label="Mês inicial"
                    type="month"
                    defaultValue={
                      plan?.start_month.slice(0, 7) || s.today.slice(0, 7)
                    }
                    required
                  />
                </Field>
                <Field label="Último mês (opcional)">
                  <input
                    name="end_month"
                    aria-label="Último mês"
                    type="month"
                    defaultValue={plan?.end_month?.slice(0, 7) || ""}
                  />
                </Field>
                <label className="f-checkbox f-wide">
                  <input
                    name="reliable"
                    type="checkbox"
                    defaultChecked={plan?.reliable ?? true}
                  />
                  Receita regular para o planejamento conservador
                </label>
                <label className="f-checkbox f-wide">
                  <input
                    name="active"
                    type="checkbox"
                    defaultChecked={plan?.active ?? true}
                  />
                  Previsão ativa
                </label>
                <p className="f-field-note f-wide">
                  Dias como 31 são ajustados ao último dia do mês. Você confirma
                  o recebimento quando ele acontecer; a previsão não registra
                  dinheiro automaticamente.
                </p>
              </>
            )}
            {(spec.kind === "allocation" || spec.kind === "profile") && (
              <>
                {spec.kind === "profile" ? (
                  <Field label="Origem da receita" wide>
                    <select
                      aria-label="Origem da receita"
                      value={category}
                      onChange={(e) => chooseCategory(e.target.value)}
                    >
                      {sources.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </Field>
                ) : (
                  <div className="f-operation-summary f-wide">
                    <span>{spec.entry.description}</span>
                    <strong>{money(spec.entry.amount)}</strong>
                  </div>
                )}
                <Field
                  label={
                    spec.kind === "profile"
                      ? "Disponível para despesas (%)"
                      : "Disponível para despesas (R$)"
                  }
                  wide
                >
                  <input
                    aria-label="Disponível para despesas"
                    inputMode="decimal"
                    value={available}
                    onChange={(e) => setAvailable(e.target.value)}
                    required
                  />
                </Field>
                {s.goals.map((g) => (
                  <Field
                    key={g.id}
                    label={`${g.name} ${spec.kind === "profile" ? "(%)" : "(R$)"}`}
                  >
                    <input
                      aria-label={`Reservar para ${g.name}`}
                      inputMode="decimal"
                      value={parts[g.id] || "0"}
                      onChange={(e) =>
                        setParts({ ...parts, [g.id]: e.target.value })
                      }
                    />
                  </Field>
                ))}
                <div className="f-inline-info f-wide">
                  <Info size={16} />
                  <span>
                    Reserva livre:{" "}
                    <strong>
                      {spec.kind === "profile"
                        ? `${Math.max(0, 100 - total).toFixed(2)}%`
                        : money(Math.max(0, limit - total))}
                    </strong>
                    .{" "}
                    {spec.kind === "profile"
                      ? "O padrão vale para novas receitas; as antigas não são redistribuídas."
                      : "Reservas de metas continuam fora do saldo para despesas. Você pode redistribuir depois."}
                  </span>
                </div>
              </>
            )}
            {spec.kind === "account" && (
              <>
                <Field label="Nome da conta" wide>
                  <input
                    name="name"
                    aria-label="Nome da conta"
                    defaultValue={spec.item?.name}
                    maxLength={100}
                    placeholder="Ex.: conta principal, carteira"
                    required
                  />
                </Field>
                {!spec.item && (
                  <>
                    <Field label="Tipo">
                      <select
                        aria-label="Tipo de conta"
                        value={accountKind}
                        onChange={(e) =>
                          setAccountKind(e.target.value as Account["kind"])
                        }
                      >
                        <option value="checking">Conta corrente</option>
                        <option value="cash">Dinheiro</option>
                        <option value="investment">Investimento</option>
                      </select>
                    </Field>
                    <Field label="Saldo inicial (R$)">
                      <input
                        name="opening_balance"
                        aria-label="Saldo inicial"
                        inputMode="decimal"
                        defaultValue="0"
                        required
                      />
                    </Field>
                    {dateField}
                  </>
                )}
                <p className="f-field-note f-wide">
                  O saldo inicial é patrimônio que você já tinha, não uma nova
                  receita. Para corrigir saldos depois, use a conferência com
                  histórico.
                </p>
              </>
            )}
            {spec.kind === "transfer" && (
              <>
                <Field label="Origem">
                  <select
                    aria-label="Conta de origem"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    required
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Destino">
                  <select
                    aria-label="Conta de destino"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    required
                  >
                    <option value="">Selecione</option>
                    {accounts
                      .filter((a) => a.id !== from)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name}
                        </option>
                      ))}
                  </select>
                </Field>
                <Field label="Valor movimentado (R$)">
                  <input
                    name="amount"
                    aria-label="Valor movimentado"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                  />
                </Field>
                {dateField}
                <Field label="Descrição (opcional)" wide>
                  <input
                    name="description"
                    aria-label="Descrição da movimentação"
                    maxLength={255}
                    placeholder="Ex.: transferência para a carteira"
                  />
                </Field>
                {contribution && (
                  <Field label="De onde vem o aporte?" wide>
                    <select
                      name="funding"
                      aria-label="Origem financeira do aporte"
                    >
                      <option value="available">Saldo disponível</option>
                      {s.goals
                        .filter((g) => g.saved > 0)
                        .map((g) => (
                          <option key={g.id} value={`goal:${g.id}`}>
                            Aportes manuais · {g.name}
                          </option>
                        ))}
                      {s.entries
                        .filter(
                          (e) =>
                            e.type === "income" &&
                            e.received &&
                            !e.cancelled &&
                            e.amount > e.income_available,
                        )
                        .map((e) => (
                          <option key={e.id} value={`income:${e.id}`}>
                            Receita reservada · {e.description}
                          </option>
                        ))}
                    </select>
                  </Field>
                )}
                {redemption && (
                  <>
                    <Field label="Principal resgatado (R$)">
                      <input
                        name="principal"
                        aria-label="Principal resgatado"
                        inputMode="decimal"
                        value={principal}
                        onChange={(e) => setPrincipal(e.target.value)}
                        required
                      />
                    </Field>
                    <Field label="Saldo restante na aplicação (R$)">
                      <input
                        name="remaining_balance"
                        aria-label="Saldo restante na aplicação"
                        inputMode="decimal"
                        required
                      />
                    </Field>
                    <div className="f-inline-info f-wide">
                      <Info size={16} />
                      <span>
                        Resultado informado do resgate:{" "}
                        <strong>
                          {money(number(amount) - number(principal))}
                        </strong>
                        . Somente o rendimento positivo é receita; o principal é
                        movimentação do seu próprio dinheiro.
                      </span>
                    </div>
                    <label className="f-checkbox f-wide">
                      <input name="release_principal" type="checkbox" />
                      Liberar o principal resgatado para despesas
                    </label>
                    <p className="f-field-note f-wide">
                      Sem essa opção, o principal continua reservado em
                      Investimentos. Informe o saldo que realmente ficará na
                      aplicação para manter as contas conciliadas.
                    </p>
                  </>
                )}
                <p className="f-field-note f-wide">
                  {contribution
                    ? "Aporte reduz o saldo livre e aumenta a reserva de investimentos. Não é gasto de consumo."
                    : !redemption
                      ? "Transferência comum mantém o total de receitas, despesas e reservas."
                      : "Rendimentos começam reservados e seguem a distribuição configurada."}
                </p>
              </>
            )}
            {spec.kind === "reconcile" && (
              <>
                <div className="f-operation-summary f-wide">
                  <span>{spec.account.name} · saldo registrado na data</span>
                  <strong>
                    {money(accountBalance(s, spec.account.id, date))}
                  </strong>
                </div>
                {dateField}
                <Field label="Saldo que você conferiu (R$)">
                  <input
                    name="observed"
                    aria-label="Saldo conferido"
                    inputMode="decimal"
                    required
                  />
                </Field>
                <label className="f-checkbox f-wide">
                  <input name="adjust" type="checkbox" />
                  Registrar ajuste para corresponder ao saldo conferido
                </label>
                {reasonField}
                <p className="f-field-note f-wide">
                  Sem marcar ajuste, só a conferência é salva. Ajustes ficam no
                  histórico e não entram como receita ou gasto de consumo.
                </p>
              </>
            )}
            {(spec.kind === "refund" || spec.kind === "reversal") && (
              <>
                <div className="f-operation-summary f-wide">
                  <span>
                    {spec.kind === "refund"
                      ? spec.entry.description
                      : "Pagamento confirmado"}
                  </span>
                  <strong>
                    {money(
                      spec.kind === "refund"
                        ? spec.entry.amount
                        : spec.payment.amount,
                    )}
                  </strong>
                </div>
                {dateField}
                {spec.kind === "refund" && spec.entry.method !== "credit" && (
                  <Field label="Conta">
                    {accountSelect(spec.entry.account_id)}
                  </Field>
                )}
                {reasonField}
                <div className="f-inline-info f-wide">
                  <Info size={16} />
                  <span>
                    {spec.kind === "reversal"
                      ? "O pagamento original fica no histórico. A dívida volta a ficar pendente; o valor sai do limite liberado e retorna ao saldo da conta."
                      : spec.entry.type === "income"
                        ? "A receita será anulada com um registro de correção; o original não será apagado."
                        : spec.entry.method === "credit"
                          ? "A parte ainda não paga deixa de ocupar limite. Valores já pagos viram crédito no cartão, sem inventar uma entrada na conta bancária."
                          : "A parte já paga volta à conta indicada; a parte pendente é cancelada. O original permanece no histórico."}
                  </span>
                </div>
              </>
            )}
            {spec.kind === "reopen" && (
              <>
                <p className="f-field-note f-wide">
                  Reabrir {spec.month.split("-").reverse().join("/")} permite
                  corrigir lançamentos. O fechamento anterior permanece
                  guardado; o próximo cria uma nova revisão.
                </p>
                {reasonField}
              </>
            )}
          </div>
        </fieldset>
        {error && (
          <p className="f-form-error" role="alert">
            {error}
          </p>
        )}
        <footer className="f-dialog-footer">
          <button
            type="button"
            className="f-secondary-btn"
            disabled={saving}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button type="submit" className="f-primary-btn" disabled={saving}>
            {saving ? "Confirmando…" : "Confirmar"}
            <ArrowRight size={16} />
          </button>
        </footer>
      </form>
    </dialog>
  );
}
