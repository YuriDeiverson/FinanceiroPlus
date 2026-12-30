import {bankColor} from "./bankColors";
import {
  cloneElement,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { X, ArrowRight, Info } from "lucide-react";
import {
  invoiceDue,
  money,
  numberInput,
  budgetAmount,
  dayInMonth,
  monthOf,
  type Action,
  type Budget,
  type Card,
  type ChargeRow,
  type Entry,
  type Goal,
  type Snapshot,
  type Subscription,
} from "./model";

export type DialogSpec =
  | { kind: "entry"; type: "income" | "expense"; prefill?: Partial<Entry>; quick?: boolean }
  | { kind: "card"; item?: Card }
  | { kind: "budget"; item?: Budget; month?: string }
  | { kind: "goal"; item?: Goal; initialKind?: Goal["kind"] }
  | { kind: "subscription"; item?: Subscription }
  | { kind: "invoice"; card: Card; amount: number; month: string }
  | { kind: "charge"; charge: ChargeRow }
  | { kind: "release"; entry: Entry }
  | { kind: "goal_move"; goal: Goal; withdraw?: boolean };

interface Props {
  spec: DialogSpec;
  onEntryType?: (type: "income" | "expense") => void;
  snapshot: Snapshot;
  preferenceKey: string;
  onClose: () => void;
  onSubmit: (
    action: Action,
    payload: Record<string, unknown>,
    request: string,
  ) => Promise<void>;
}
const categories = [
  "Alimentação",
  "Mercado",
  "Moradia",
  "Transporte",
  "Saúde",
  "Educação",
  "Lazer",
  "Compras",
  "Assinaturas",
  "Outros",
];
const incomes = [
  "Salário",
  "Freelance",
  "Investimentos",
  "Rendimentos",
  "Presente",
  "Venda",
  "Outros",
];
const colors = [
  "#7164ed",
  "#39aa96",
  "#dfaa63",
  "#dd7b98",
  "#7199da",
  "#8793a8",
];

function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  return (
    <label className={wide ? "f-field f-wide" : "f-field"}>
      <span id={id}>{label}</span>
      {isValidElement<{ "aria-labelledby"?: string }>(children)
        ? cloneElement(children, { "aria-labelledby": id })
        : children}
    </label>
  );
}
function readPreferences(key: string): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}") || {};
  } catch {
    return {};
  }
}

export default function FinanceDialog({
  spec,
  snapshot,
  preferenceKey,
  onEntryType,
  onClose,
  onSubmit,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const lock = useRef(false);
  const request = useRef({ signature: "", id: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [preferences] = useState(() => readPreferences(preferenceKey));
  const sub = spec.kind === "subscription" ? spec.item : undefined;
  const prefill = spec.kind === "entry" ? spec.prefill : undefined;
  const accounts = (snapshot.accounts || []).filter(
    (a) => a.kind !== "investment" && a.active,
  );
  const defaultAccount =
    accounts.find((a) => a.id === preferences.account_id)?.id ||
    snapshot.settings?.default_account ||
    accounts[0]?.id;
  const [method, setMethod] = useState(
    prefill?.method ||
      sub?.method ||
      (snapshot.cards.length ? preferences.method || "credit" : "PIX"),
  );
  const [cardId, setCardId] = useState(
    prefill?.card_id ||
      sub?.card_id ||
      snapshot.cards.find((c) => c.id === preferences.card_id)?.id ||
      snapshot.cards[0]?.id ||
      "",
  );
  const [date, setDate] = useState(prefill?.date || snapshot.today);
  const [amount, setAmount] = useState(
    prefill?.amount ? String(prefill.amount) : "",
  );
  const [installments, setInstallments] = useState(
    String(prefill?.installments || 1),
  );
  const [source, setSource] = useState(prefill?.category || "Salário");
  const [goalKind, setGoalKind] = useState(
    spec.kind === "goal"
      ? spec.item?.kind || spec.initialKind || "general"
      : "general",
  );
  const [linkPlan, setLinkPlan] = useState(true);
  const planCandidates = (snapshot.income_plans || []).filter(
    (p) =>
      p.active &&
      p.category === source &&
      monthOf(p.start_month) <= monthOf(date) &&
      (!p.end_month || monthOf(p.end_month) >= monthOf(date)) &&
      !snapshot.entries.some(
        (e) =>
          !e.cancelled &&
          e.income_plan_id === p.id &&
          e.plan_date === dayInMonth(monthOf(date), p.day),
      ),
  );
  const incomePlan =
    planCandidates.length === 1 ? planCandidates[0] : undefined;
  const allocationProfile = (snapshot.allocation_profiles || []).find(
    (p) => p.category === source,
  );
  const [paid, setPaid] = useState(true);
  const [budgetKind, setBudgetKind] = useState(
    spec.kind === "budget" ? spec.item?.kind || "regular" : "regular",
  );
  const card = snapshot.cards.find((c) => c.id === cardId);
  const due =
    card && method === "credit"
      ? invoiceDue(date, card.closing_day, card.due_day)
      : date;
  const expense = spec.kind === "entry" && spec.type === "expense";
  const entry = spec.kind === "entry";
  const titles: Record<DialogSpec["kind"], string> = {
    entry: expense ? "Registrar despesa" : "Registrar receita",
    card: "Seu cartão, organizado",
    budget: "Defina um teto de gastos",
    goal: "Um plano para sua conquista",
    subscription: "Organize uma assinatura",
    invoice: "Pagar fatura",
    charge: "Confirmar pagamento",
    release: "Liberar dinheiro reservado",
    goal_move: "Movimentar sua meta",
  };
  const budgets = snapshot.budgets.filter((b) => method === "credit" || b.kind === "regular");
  const defaultBudget =
    prefill?.budget_id ||
    snapshot.budgets.find(
      (b) => b.id === preferences.budget_id && b.kind === "regular",
    )?.id ||
    (budgets.length === 1 ? budgets[0].id : "");

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      node.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    if (!navigator.onLine) {
      setError(
        "Sem conexão. Seus campos continuam aqui; conecte-se para salvar.",
      );
      return;
    }
    const form = new FormData(event.currentTarget);
    const str = (key: string) => String(form.get(key) || "");
    const val = (key: string) => numberInput(form.get(key));
    let action: Action;
    let payload: Record<string, unknown>;
    switch (spec.kind) {
      case "entry":
        action = "add_entry";
        payload = {
          type: spec.type,
          description: str("description").trim(),
          amount: val("amount"),
          category: str("category"),
          date,
          method: expense ? method : "PIX",
          card_id: expense && method === "credit" ? cardId : null,
          budget_id: expense ? str("budget_id") || null : null,
          installments: expense ? Number(installments) : 1,
          first_due_date: str("first_due_date") || date,
          paid:
            expense &&
            method !== "credit" &&
            installments === "1" &&
            form.has("paid"),
          received: !form.has("not_received"),
          reserve_goal_id: str("reserve_goal_id") || null,
        };
        break;
      case "card":
        action = "save_card";
        payload = {
          id: spec.item?.id,
          name: str("name"),
          bank: str("bank"),
          credit_limit: val("credit_limit"),
          closing_day: val("closing_day"),
          due_day: val("due_day"),
          budget_id: str("budget_id") || null,
          color: str("color")==="bank"?bankColor(str("bank"),str("name")):str("color"),
        };
        break;
      case "budget":
        action = "save_budget";
        payload = {
          id: spec.item?.id,
          name: str("name"),
          amount: val("amount"),
          kind: budgetKind,
          essential: form.has("essential"),
          month: `${str("budget_month") || spec.month || monthOf(snapshot.today)}-01`,
          color: str("color"),
        };
        break;
      case "goal":
        action = "save_goal";
        payload = {
          id: spec.item?.id,
          name: str("name"),
          target: str("target") ? val("target") : null,
          deadline: str("deadline") || null,
          kind: goalKind,
          monthly_contribution: str("monthly_contribution")
            ? val("monthly_contribution")
            : 0,
        };
        break;
      case "subscription":
        action = "save_subscription";
        payload = {
          id: spec.item?.id,
          name: str("name"),
          amount: val("amount"),
          billing_day: val("billing_day"),
          method,
          card_id: method === "credit" ? cardId : null,
          budget_id: str("budget_id") || null,
          category: str("category"),
          start_month: `${str("start_month")}-01`,
          end_month: str("end_month") ? `${str("end_month")}-01` : null,
          active: form.has("active"),
        };
        break;
      case "invoice":
        action = "pay_invoice";
        payload = {
          card_id: spec.card.id,
          amount: val("amount"),
          invoice_month: `${spec.month}-01`,
          paid_on: str("paid_on"),
        };
        break;
      case "charge":
        action = "pay_charge";
        payload = {
          id: spec.charge.id,
          amount: val("amount"),
          paid_on: str("paid_on"),
        };
        break;
      case "release":
        action = "release_income";
        payload = { id: spec.entry.id, amount: val("amount") };
        break;
      case "goal_move":
        action = "goal_move";
        payload = {
          id: spec.goal.id,
          amount: val("amount") * (spec.withdraw ? -1 : 1),
        };
        break;
    }
    if (["entry", "invoice", "charge"].includes(spec.kind))
      payload.account_id = str("account_id") || defaultAccount;
    if (entry && !expense && linkPlan && incomePlan) {
      payload.income_plan_id = incomePlan.id;
      payload.plan_date = dayInMonth(monthOf(date), incomePlan.day);
    }
    for (const key of ["amount", "credit_limit", "target"]) {
      const signedValue = Number(payload[key]);
      const withdrawal =
        spec.kind === "goal_move" && spec.withdraw && key === "amount";
      if (
        payload[key] !== undefined &&
        payload[key] !== null &&
        (!Number.isFinite(payload[key]) ||
          (withdrawal ? signedValue >= 0 : signedValue <= 0) ||
          Math.abs(
            Number(payload[key]) * 100 - Math.round(Number(payload[key]) * 100),
          ) > 0.000001)
      ) {
        setError(
          "Informe um valor maior que zero, com no máximo duas casas decimais.",
        );
        return;
      }
    }
    const signature = JSON.stringify([action, payload]);
    if (request.current.signature !== signature)
      request.current = { signature, id: crypto.randomUUID() };
    lock.current = true;
    setSaving(true);
    setError("");
    try {
      await onSubmit(action, payload, request.current.id);
      if (entry)
        try {
          localStorage.setItem(
            preferenceKey,
            JSON.stringify({
              method,
              card_id: cardId,
              budget_id: str("budget_id"),
              account_id: str("account_id") || defaultAccount,
            }),
          );
        } catch {
          /* Optional convenience. */
        }
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : "Não foi possível confirmar."} Seus campos foram mantidos.`,
      );
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }

  const budgetSelect = (current?: string | null) => (
    <select key={`${method}:${cardId}`} name="budget_id" defaultValue={prefill?.budget_id || current || defaultBudget}>
      <option value="">{method === "credit" && card?.budget_id ? "Usar padrão do cartão" : "Sem orçamento"}</option>
      {budgets.map((b) => (
        <option key={b.id} value={b.id}>
          {b.name}
        </option>
      ))}
    </select>
  );
  const accountField = (
    <Field label="Conta">
      <select name="account_id" defaultValue={defaultAccount}>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const cardSelect = (
    <Field label="Cartão">
      <select
        name="card_id"
        value={cardId}
        onChange={(e) => setCardId(e.target.value)}
        required
      >
        <option value="">Selecione</option>
        {snapshot.cards.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </Field>
  );
  const methodSelect = (
    <Field label="Como será pago?">
      <select
        name="method"
        value={method}
        onChange={(e) => setMethod(e.target.value)}
      >
        <option value="PIX">PIX</option>
        <option value="credit" disabled={!snapshot.cards.length}>
          Cartão de crédito
          {!snapshot.cards.length ? " · cadastre um cartão" : ""}
        </option>
        {spec.kind !== "subscription" && (
          <>
            <option value="debit">Débito</option>
            <option value="cash">Dinheiro</option>
          </>
        )}
      </select>
    </Field>
  );
  const colorSelect = (value?: string) => (
    <Field label="Cor">
      <select name="color" defaultValue={spec.kind==="card"?"bank":value || colors[0]}>{spec.kind==="card"&&<option value="bank">Cor do banco (automática)</option>}
        {colors.map((c, i) => (
          <option key={c} value={c}>
            {["Violeta", "Verde", "Dourado", "Rosa", "Azul", "Cinza"][i]}
          </option>
        ))}
      </select>
    </Field>
  );
  const numeric = (name: string, value?: number | string, max?: number) => (
    <input
      name={name}
      inputMode="decimal"
      defaultValue={value}
      placeholder="0,00"
      required
      maxLength={14}
      {...(max !== undefined ? { "data-max": max } : {})}
    />
  );

  return (
    <dialog
      ref={dialog}
      className={`f-dialog ${entry ? "f-entry-dialog" : ""}`}
      aria-labelledby="finance-dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!lock.current) onClose();
      }}
    >
      <div className="f-dialog-handle" />
      <header className="f-dialog-heading">
        <div>
          <p className="f-eyebrow">FINANCEIRO PLUS</p>
          <h2 id="finance-dialog-title">{titles[spec.kind]}</h2>
        </div>
        <button
          type="button"
          className="f-icon-btn"
          onClick={onClose}
          disabled={saving}
          aria-label="Fechar formulário"
        >
          <X size={20} />
        </button>
      </header>
      <form onSubmit={submit} className="f-form">
        <fieldset disabled={saving}>
          {entry && (
            <>
              {onEntryType && !prefill && <div className="entry-mode" role="group" aria-label="Tipo de lançamento">
                <button type="button" aria-pressed={!expense} onClick={() => expense && onEntryType("income")}>↙ Recebido</button>
                <button type="button" aria-pressed={expense} onClick={() => !expense && onEntryType("expense")}>↗ Despesa</button>
              </div>}
              <label className="f-amount">
                <span>
                  {expense ? "Valor total da compra" : "Quanto você recebeu?"}{" "}
                  <small>R$</small>
                </span>
                <input
                  name="amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                  required
                  autoFocus
                  autoComplete="off"
                  maxLength={14}
                />
              </label>
              <div className="f-form-grid">
                <Field label="Descrição" wide>
                  <input
                    name="description"
                    defaultValue={prefill?.description || ""}
                    placeholder={
                      expense
                        ? "Ex.: mercado, almoço, passagem…"
                        : "Ex.: salário de janeiro"
                    }
                    required
                    maxLength={255}
                  />
                </Field>
                <Field label="Categoria">
                  <select
                    name="category"
                    value={!expense ? source : undefined}
                    onChange={
                      !expense ? (e) => setSource(e.target.value) : undefined
                    }
                    defaultValue={
                      expense ? prefill?.category || "Alimentação" : undefined
                    }
                  >
                    {(expense ? categories : incomes).map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </Field>
                <Field
                  label={expense ? "Data da compra" : "Data do recebimento"}
                >
                  <input
                    type="date"
                    name="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </Field>
                {expense && (
                  <>
                    {methodSelect}
                    {method === "credit" && cardSelect}
                    <Field label="Orçamento">{budgetSelect(method === "credit" ? card?.budget_id : undefined)}</Field>
                    <p className="f-field-note f-wide">Categoria é a natureza do gasto (Alimentação). Orçamento é o teto escolhido (Feira). No cartão, a escolha substitui o orçamento padrão deste lançamento.</p>
                    {method === "credit" && (
                      <div className="f-inline-info f-wide">
                        <Info size={16} />
                        <span>
                          Primeira fatura:{" "}
                          <strong>{due.split("-").reverse().join("/")}</strong>
                          . Compras no dia do fechamento entram no próximo
                          ciclo.
                        </span>
                      </div>
                    )}
                    <details className="f-wide f-details">
                      <summary>Parcelamento e mais opções</summary>
                      <div className="f-form-grid">
                        {accounts.length > 1 &&
                          method !== "credit" &&
                          accountField}
                        <Field label="Quantidade de parcelas">
                          <input
                            type="number"
                            name="installments"
                            min="1"
                            max="120"
                            value={installments}
                            onChange={(e) => setInstallments(e.target.value)}
                            required
                          />
                        </Field>
                        {method !== "credit" && (
                          <Field label="Primeiro vencimento (opcional)">
                            <input
                              name="first_due_date"
                              type="date"
                              defaultValue=""
                            />
                          </Field>
                        )}

                        {Number(installments) > 1 && (
                          <p className="f-field-note f-wide">
                            Total {money(Number(amount.replace(",", ".")) || 0)}{" "}
                            em {installments} parcelas de aproximadamente{" "}
                            {money(
                              (Number(amount.replace(",", ".")) || 0) /
                                Number(installments),
                            )}
                            . No cartão, o total ocupa o limite e cada pagamento
                            libera apenas o valor pago.
                          </p>
                        )}
                      </div>
                    </details>
                    {method !== "credit" && installments === "1" && (
                      <label className="f-checkbox f-wide">
                        <input
                          type="checkbox"
                          name="paid"
                          checked={paid && date <= snapshot.today}
                          disabled={date > snapshot.today}
                          onChange={(e) => setPaid(e.target.checked)}
                        />{" "}
                        Já paguei esta despesa
                      </label>
                    )}
                  </>
                )}
                {!expense && (
                  <>
                    <div className="f-inline-info f-wide">
                      <Info size={16} />
                      <span>
                        {allocationProfile
                          ? `Seu perfil libera ${allocationProfile.available_percent}% para despesas e distribui as reservas automaticamente. Você pode ajustar depois em Receitas.`
                          : source === "Salário"
                            ? "O salário recebido entra automaticamente no saldo disponível para suas despesas."
                            : source === "Investimentos"
                              ? "Este valor fica reservado e aparece na meta automática Investimentos, sem valor-alvo obrigatório."
                              : "Este valor começa reservado. Você pode liberar qualquer parte depois, na tela Receitas."}
                      </span>
                    </div>
                    {!allocationProfile &&
                      source !== "Salário" &&
                      source !== "Investimentos" && (
                        <Field
                          label="Vincular reserva a uma meta (opcional)"
                          wide
                        >
                          <select name="reserve_goal_id">
                            <option value="">Reserva livre</option>
                            {snapshot.goals.map((g) => (
                              <option key={g.id} value={g.id}>
                                {g.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                      )}
                    <label className="f-checkbox f-wide">
                      <input type="checkbox" name="not_received" /> Ainda não
                      recebi
                    </label>
                    {(accounts.length > 1 || incomePlan) && (
                      <details className="f-wide f-details">
                        <summary>Conta e previsão de recebimento</summary>
                        <div className="f-form-grid">
                          {accounts.length > 1 && accountField}
                          {incomePlan && (
                            <label className="f-checkbox f-wide">
                              <input
                                type="checkbox"
                                checked={linkPlan}
                                onChange={(e) => setLinkPlan(e.target.checked)}
                              />
                              É o recebimento previsto de {incomePlan.name}
                            </label>
                          )}
                        </div>
                      </details>
                    )}
                  </>
                )}
              </div>
            </>
          )}
          {spec.kind === "card" && (
            <div className="f-form-grid">
              <Field label="Nome do cartão" wide>
                <input
                  name="name"
                  defaultValue={spec.item?.name}
                  placeholder="Ex.: cartão principal"
                  required
                  maxLength={100}
                />
              </Field>
              <Field label="Banco ou instituição">
                <input
                  name="bank"
                  defaultValue={spec.item?.bank}
                  placeholder="Opcional"
                  maxLength={100}
                />
              </Field>
              <Field label="Limite total (R$)">
                {numeric("credit_limit", spec.item?.credit_limit)}
              </Field>
              <Field label="Dia do fechamento">
                <input
                  name="closing_day"
                  type="number"
                  min="1"
                  max="31"
                  required
                  defaultValue={spec.item?.closing_day || 10}
                />
              </Field>
              <Field label="Dia do vencimento">
                <input
                  name="due_day"
                  type="number"
                  min="1"
                  max="31"
                  required
                  defaultValue={spec.item?.due_day || 17}
                />
              </Field>
              <Field label="Teto de gastos vinculado">
                <select
                  name="budget_id"
                  defaultValue={spec.item?.budget_id || ""}
                >
                  <option value="">Sem teto vinculado</option>
                  {snapshot.budgets
                    .filter((b) => b.kind === "card")
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </Field>
              {colorSelect(spec.item?.color)}
              <p className="f-field-note f-wide">
                O limite é o crédito do cartão. O teto do orçamento é quanto
                você decidiu gastar por mês. Alterar os dias afeta novas
                compras; o histórico de faturas é preservado.
              </p>
            </div>
          )}
          {spec.kind === "budget" && (
            <div className="f-form-grid">
              <Field label="Nome do orçamento" wide>
                <input
                  name="name"
                  defaultValue={spec.item?.name}
                  placeholder="Ex.: Feira, Alimentação, Viagens ou Cartões"
                  required
                  maxLength={100}
                />
              </Field>
              <Field label="Teto mensal (R$)">
                {numeric(
                  "amount",
                  spec.item
                    ? budgetAmount(
                        snapshot,
                        spec.item.id,
                        spec.month || monthOf(snapshot.today),
                      )
                    : undefined,
                )}
              </Field>
              <Field label="Aplicação">
                <select
                  value={budgetKind}
                  onChange={(e) =>
                    setBudgetKind(e.target.value as "regular" | "card")
                  }
                >
                  <option value="regular">Despesas do dia a dia</option>
                  <option value="card">Gastos com cartões</option>
                </select>
              </Field>
              <p className="f-field-note f-wide">Crie quantos orçamentos precisar: Feira, Restaurantes, Transporte ou Viagens. O nome é livre; a aplicação define apenas se este teto também será sugerido no cadastro dos cartões.</p>
              {colorSelect(spec.item?.color)}
              <Field label="Válido a partir de">
                <input
                  name="budget_month"
                  type="month"
                  required
                  defaultValue={spec.month || monthOf(snapshot.today)}
                />
              </Field>
              <label className="f-checkbox f-wide">
                <input
                  name="essential"
                  type="checkbox"
                  defaultChecked={spec.item?.essential}
                />
                Despesa essencial (usada no cálculo da reserva de emergência)
              </label>
              <p className="f-field-note f-wide">
                {budgetKind === "card"
                  ? "Depois de criar, vincule este teto a um ou mais cartões. As parcelas entram no orçamento do mês de vencimento e não são contadas novamente ao pagar a fatura."
                  : "As despesas vinculadas consomem o teto no mês de vencimento. A categoria do gasto continua separada para você entender onde o dinheiro foi usado."}
              </p>
            </div>
          )}
          {spec.kind === "goal" && (
            <div className="f-form-grid">
              <Field label="Nome da meta" wide>
                <input
                  name="name"
                  defaultValue={spec.item?.name}
                  placeholder="Ex.: reserva de emergência"
                  required
                  maxLength={100}
                />
              </Field>
              <Field label="Tipo de meta">
                <select
                  value={goalKind}
                  onChange={(e) =>
                    setGoalKind(e.target.value as NonNullable<Goal["kind"]>)
                  }
                >
                  <option value="general">Conquista ou reserva</option>
                  <option value="sinking">Despesa previsível</option>
                  <option value="emergency">Reserva de emergência</option>
                </select>
              </Field>
              <Field label="Aporte mensal planejado (opcional)">
                <input
                  name="monthly_contribution"
                  inputMode="decimal"
                  defaultValue={spec.item?.monthly_contribution || ""}
                  placeholder="Calculado pelo prazo, se vazio"
                />
              </Field>
              <Field
                label={
                  goalKind === "sinking"
                    ? "Valor-alvo"
                    : "Valor-alvo (opcional)"
                }
              >
                <input
                  name="target"
                  required={goalKind === "sinking"}
                  inputMode="decimal"
                  defaultValue={spec.item?.target || ""}
                  placeholder="Sem teto, se preferir"
                />
              </Field>
              <Field label="Prazo (opcional)">
                <input
                  name="deadline"
                  required={goalKind === "sinking"}
                  type="date"
                  defaultValue={spec.item?.deadline || ""}
                />
              </Field>
              <p className="f-field-note f-wide">
                Você pode guardar dinheiro disponível nesta meta ou vincular
                receitas extras a ela. Reservas ficam fora do saldo para
                despesas.
              </p>
            </div>
          )}
          {spec.kind === "subscription" && (
            <div className="f-form-grid">
              <Field label="Assinatura ou conta recorrente" wide>
                <input
                  name="name"
                  defaultValue={sub?.name}
                  placeholder="Ex.: streaming, internet, academia"
                  required
                  maxLength={100}
                />
              </Field>
              <Field label="Valor mensal (R$)">
                {numeric("amount", sub?.amount)}
              </Field>
              <Field label="Dia da cobrança">
                <input
                  name="billing_day"
                  type="number"
                  min="1"
                  max="31"
                  defaultValue={sub?.billing_day || 10}
                  required
                />
              </Field>
              {methodSelect}
              {method === "credit" ? (
                cardSelect
              ) : (
                <Field label="Orçamento">{budgetSelect(sub?.budget_id)}</Field>
              )}
              <Field label="Mês de início">
                <input
                  name="start_month"
                  type="month"
                  defaultValue={
                    sub?.start_month?.slice(0, 7) || snapshot.today.slice(0, 7)
                  }
                  required
                />
              </Field>
              <Field label="Último mês (opcional)">
                <input
                  name="end_month"
                  type="month"
                  defaultValue={sub?.end_month?.slice(0, 7) || ""}
                />
              </Field>
              <Field label="Categoria">
                <select
                  name="category"
                  defaultValue={sub?.category || "Assinaturas"}
                >
                  {categories.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <label className="f-checkbox">
                <input
                  type="checkbox"
                  name="active"
                  defaultChecked={sub?.active ?? true}
                />{" "}
                Recorrência ativa
              </label>
              <p className="f-field-note f-wide">
                Uma despesa por mês é gerada ao abrir ou atualizar o sistema,
                inclusive pendências de meses anteriores. PIX aguarda
                confirmação; cartão entra na fatura. Alterações valem para meses
                ainda não gerados. Pausar preserva o histórico.
              </p>
            </div>
          )}
          {["invoice", "charge", "release", "goal_move"].includes(
            spec.kind,
          ) && (
            <div className="f-form-grid">
              <div className="f-operation-summary f-wide">
                {spec.kind === "invoice" ? (
                  <>
                    <span>
                      {spec.card.name} · fatura e pendências até{" "}
                      {spec.month.split("-").reverse().join("/")}
                    </span>
                    <strong>{money(spec.amount)}</strong>
                    <small>
                      Pagamento parcial mantém o restante pendente. Valores mais
                      antigos são quitados primeiro.
                    </small>
                  </>
                ) : spec.kind === "charge" ? (
                  <>
                    <span>
                      {spec.charge.entry.description} · parcela{" "}
                      {spec.charge.installment}/{spec.charge.entry.installments}
                    </span>
                    <strong>{money(spec.charge.open)}</strong>
                  </>
                ) : spec.kind === "release" ? (
                  <>
                    <span>{spec.entry.description} · reservado</span>
                    <strong>
                      {money(spec.entry.amount - spec.entry.income_available)}
                    </strong>
                    <small>
                      Somente o valor liberado passa a pagar suas despesas.
                    </small>
                  </>
                ) : spec.kind === "goal_move" ? (
                  <>
                    <span>{spec.goal.name}</span>
                    <strong>
                      {spec.withdraw ? "Resgatar aportes" : "Guardar dinheiro"}
                    </strong>
                    <small>
                      Aportes manuais disponíveis: {money(spec.goal.saved)}.
                      Receitas vinculadas são liberadas pela tela Receitas.
                    </small>
                  </>
                ) : null}
              </div>
              <Field
                label={
                  spec.kind === "release"
                    ? "Quanto quer liberar? (R$)"
                    : "Valor (R$)"
                }
                wide
              >
                {numeric(
                  "amount",
                  spec.kind === "invoice"
                    ? spec.amount
                    : spec.kind === "charge"
                      ? spec.charge.open
                      : undefined,
                )}
              </Field>
              {(spec.kind === "invoice" || spec.kind === "charge") && (
                <Field label="Data do pagamento" wide>
                  <input
                    name="paid_on"
                    type="date"
                    defaultValue={snapshot.today}
                    max={snapshot.today}
                    required
                  />
                </Field>
              )}
              {(spec.kind === "invoice" || spec.kind === "charge") &&
                accounts.length > 1 &&
                accountField}
            </div>
          )}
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
            onClick={onClose}
            disabled={saving}
          >
            Cancelar
          </button>
          <button type="submit" className="f-primary-btn" disabled={saving}>
            {saving
              ? "Confirmando…"
              : spec.kind === "invoice" || spec.kind === "charge"
                ? "Confirmar pagamento"
                : "Salvar"}
            <ArrowRight size={16} />
          </button>
        </footer>
      </form>
    </dialog>
  );
}
