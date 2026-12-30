export type Method = "PIX" | "credit" | "debit" | "cash";
export type Page =
  | "dashboard"
  | "income"
  | "expenses"
  | "cards"
  | "budgets"
  | "goals"
  | "subscriptions";
export type ExtendedPage = Page | "planning" | "accounts" | "review";
export interface Budget {
  id: string;
  name: string;
  amount: number;
  kind: "regular" | "card";
  color: string;
  essential?: boolean;
}
export interface Card {
  id: string;
  name: string;
  bank: string;
  credit_limit: number;
  closing_day: number;
  due_day: number;
  budget_id: string | null;
  color: string;
  active: boolean;
}
export interface Goal {
  id: string;
  name: string;
  target: number | null;
  deadline: string | null;
  saved: number;
  automatic_key: string | null;
  kind?: "general" | "sinking" | "emergency";
  monthly_contribution?: number;
}
export interface Entry {
  id: string;
  description: string;
  amount: number;
  type: "income" | "expense";
  category: string;
  date: string;
  method: Method;
  card_id: string | null;
  budget_id: string | null;
  installments: number;
  first_due_date: string;
  income_available: number;
  received: boolean;
  reserve_goal_id: string | null;
  subscription_id: string | null;
  created_at: string;
  account_id?: string | null;
  received_on?: string | null;
  cancelled?: boolean;
  income_plan_id?: string | null;
  plan_date?: string | null;
  occurrence_month?: string | null;
}
export interface Charge {
  id: string;
  entry_id: string;
  installment: number;
  due_date: string;
  amount: number;
  paid_amount: number;
}
export interface Payment {
  id: string;
  card_id: string | null;
  amount: number;
  paid_on: string;
  kind: "invoice" | "expense" | "card_credit";
  created_at: string;
  account_id?: string | null;
}
export interface Allocation {
  payment_id: string;
  charge_id: string;
  amount: number;
}
export interface Subscription {
  id: string;
  name: string;
  amount: number;
  billing_day: number;
  method: "PIX" | "credit";
  card_id: string | null;
  budget_id: string | null;
  category: string;
  start_month: string;
  end_month: string | null;
  active: boolean;
}
export interface Snapshot {
  version: number;
  today: string;
  cards: Card[];
  budgets: Budget[];
  goals: Goal[];
  entries: Entry[];
  charges: Charge[];
  payments: Payment[];
  allocations: Allocation[];
  subscriptions: Subscription[];
  accounts?: Account[];
  movements?: Movement[];
  income_plans?: IncomePlan[];
  income_allocations?: IncomeAllocation[];
  allocation_profiles?: AllocationProfile[];
  transfers?: Transfer[];
  refunds?: Refund[];
  reversals?: Reversal[];
  card_credits?: CardCredit[];
  audit?: AuditEvent[];
  reconciliations?: Reconciliation[];
  reviews?: Review[];
  closures?: Closure[];
  periods?: PeriodState[];
  settings?: PlanningSettings;
  balances?: {
    available: number;
    reserved: number;
    investment_reserved: number;
    account_total: number;
  };
  reserve_events?: {
    id: string;
    goal_id: string | null;
    entry_id: string | null;
    amount: number;
    kind: string;
    created_at: string;
  }[];
  budget_months?: { budget_id: string; month: string; amount: number }[];
}
export interface ChargeRow extends Charge {
  entry: Entry;
  open: number;
  overdue: boolean;
}
export type Action =
  | "save_card"
  | "save_budget"
  | "save_goal"
  | "goal_move"
  | "save_subscription"
  | "add_entry"
  | "release_income"
  | "receive_income"
  | "pay_invoice"
  | "pay_charge"
  | "delete_entry";
export type ExtendedAction =
  | Action
  | "save_settings"
  | "save_account"
  | "transfer"
  | "reconcile"
  | "save_income_plan"
  | "receive_plan"
  | "allocate_income"
  | "save_allocation_profile"
  | "refund_entry"
  | "reverse_payment"
  | "save_review"
  | "close_month"
  | "reopen_month";

export const money = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    Number(value) || 0,
  );
export const cents = (value: number) => Math.round(Number(value) * 100);
export const sumMoney = <T>(rows: T[], fn: (row: T) => number) =>
  rows.reduce((sum, row) => sum + cents(fn(row)), 0) / 100;
export const monthOf = (iso: string) => iso.slice(0, 7);
export const localToday = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};
export const displayDate = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });
export const monthName = (month: string) =>
  new Date(`${month}-15T12:00:00`).toLocaleDateString("pt-BR", {
    month: "long",
    year: "numeric",
  });
export function addMonth(month: string, count: number) {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(y, m - 1 + count, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
export function dayInMonth(month: string, day: number) {
  const [y, m] = month.split("-").map(Number);
  return `${month}-${String(Math.min(day, new Date(y, m, 0).getDate())).padStart(2, "0")}`;
}
export function invoiceDue(date: string, closing: number, due: number) {
  let month = monthOf(date);
  if (date >= dayInMonth(month, closing)) month = addMonth(month, 1);
  let result = dayInMonth(month, due);
  if (result <= dayInMonth(month, closing))
    result = dayInMonth(addMonth(month, 1), due);
  return result;
}
export function numberInput(value: FormDataEntryValue | null) {
  const text = String(value || "0").trim();
  return /^\d+([.,]\d{1,2})?$/.test(text)
    ? Number(text.replace(",", "."))
    : NaN;
}
export const methodName = (method: Method) =>
  ({
    PIX: "PIX",
    credit: "Cartão de crédito",
    debit: "Débito",
    cash: "Dinheiro",
  })[method];

export function budgetAmount(snapshot: Snapshot, id: string, month: string) {
  const versions = (snapshot.budget_months || []).filter(
    (p) => p.budget_id === id,
  );
  return (
    [...versions]
      .filter((p) => p.month.slice(0, 7) <= month)
      .sort((a, b) => b.month.localeCompare(a.month))[0]?.amount ??
    (versions.length ? 0 : snapshot.budgets.find((b) => b.id === id)?.amount) ??
    0
  );
}

export function chargeRows(snapshot: Snapshot): ChargeRow[] {
  const entries = new Map(snapshot.entries.map((e) => [e.id, e]));
  return snapshot.charges.flatMap((charge) => {
    const entry = entries.get(charge.entry_id);
    if (!entry || entry.cancelled) return [];
    const open =
      Math.max(0, cents(charge.amount) - cents(charge.paid_amount)) / 100;
    return [
      {
        ...charge,
        entry,
        open,
        overdue: open > 0 && charge.due_date < snapshot.today,
      },
    ];
  });
}

export function cardSummary(snapshot: Snapshot, card: Card, month: string) {
  const rows = chargeRows(snapshot).filter(
    (c) => c.entry.card_id === card.id && c.entry.method === "credit",
  );
  const invoiceRows = rows.filter((c) => monthOf(c.due_date) === month);
  const posted = rows.filter((c) => c.entry.date <= snapshot.today);
  const used = sumMoney(posted, (c) => c.open);
  const payable = sumMoney(
    posted.filter((c) => monthOf(c.due_date) <= month),
    (c) => c.open,
  );
  return {
    rows,
    invoiceRows,
    used,
    available: (cents(card.credit_limit) - cents(used)) / 100,
    invoice: sumMoney(invoiceRows, (c) => c.amount),
    open: sumMoney(invoiceRows, (c) => c.open),
    payable,
    overdue: sumMoney(
      posted.filter((c) => c.overdue),
      (c) => c.open,
    ),
    planned: sumMoney(
      invoiceRows.filter((c) => c.entry.date > snapshot.today),
      (c) => c.open,
    ),
  };
}

export function overview(snapshot: Snapshot, month: string, range?:{start:string;end:string}) {
  const matches=(date:string)=>range?date.slice(0,10)>=range.start&&date.slice(0,10)<=range.end:monthOf(date)===month;
  const rows = chargeRows(snapshot);
  const current = rows.filter((c) => matches(c.due_date));
  const received = snapshot.entries.filter(
    (e) =>
      e.type === "income" &&
      !e.cancelled &&
      e.received &&
      (e.received_on || e.date) <= snapshot.today,
  );
  const cashIncome = sumMoney(received, (e) => e.income_available);
  const cashPaid = sumMoney(
    snapshot.payments.filter(
      (p) => p.kind !== "card_credit" && p.paid_on <= snapshot.today,
    ),
    (p) => p.amount,
  );
  const manualGoals = sumMoney(snapshot.goals, (g) => g.saved);
  const available =
    snapshot.balances?.available ??
    (cents(cashIncome) - cents(cashPaid) - cents(manualGoals)) / 100;
  const reserved =
    snapshot.balances?.reserved ??
    sumMoney(received, (e) => e.amount - e.income_available) + manualGoals;
  const horizon = range?.end || `${month}-31`;
  const pending = sumMoney(
    rows.filter((c) => c.due_date <= horizon),
    (c) => c.open,
  );
  const futureIncome = sumMoney(
    snapshot.entries.filter(
      (e) =>
        e.type === "income" &&
        !e.cancelled &&
        (!e.received || e.date > snapshot.today) &&
        e.date <= horizon,
    ),
    (e) => e.income_available,
  );
  const expenses = sumMoney(current, (c) => c.amount);
  const income = sumMoney(
    snapshot.entries.filter(
      (e) =>
        e.type === "income" &&
        !e.cancelled &&
        e.received &&
        matches(e.received_on || e.date),
    ),
    (e) => e.amount,
  );
  const categories = new Map<string, number>();
  const purchases = snapshot.entries.filter(e => e.type === "expense" && !e.cancelled && matches(e.date));
  const purchaseTotal = sumMoney(purchases, e => e.amount);
  purchases.forEach((entry) =>
    categories.set(
      entry.category,
      (categories.get(entry.category) || 0) + cents(entry.amount),
    ),
  );
  const ranked = [...categories]
    .map(([name, value]) => ({ name, value: value / 100 }))
    .sort((a, b) => b.value - a.value);
  return {
    rows,
    current,
    available,
    reserved,
    pending,
    income,
    expenses,
    projected: (cents(available) + cents(futureIncome) - cents(pending)) / 100,
    overdue: rows.filter((c) => c.overdue),
    purchases,
    purchaseTotal,
    ranked,
    budgetCap: sumMoney(snapshot.budgets, (b) =>
      budgetAmount(snapshot, b.id, month),
    ),
    savingsRate: income > 0 ? ((income - expenses) / income) * 100 : null,
  };
}

export function goalBalance(snapshot: Snapshot, goal: Goal) {
  return (
    goal.saved +
    sumMoney(
      (snapshot.income_allocations || []).filter(
        (a) =>
          a.goal_id === goal.id &&
          snapshot.entries.some(
            (e) =>
              e.id === a.entry_id &&
              !e.cancelled &&
              e.received &&
              (e.received_on || e.date) <= snapshot.today,
          ),
      ),
      (a) => a.amount,
    ) +
    (goal.automatic_key === "investments"
      ? snapshot.balances?.investment_reserved || 0
      : 0) +
    sumMoney(
      snapshot.entries.filter(
        (e) =>
          e.type === "income" &&
          !e.cancelled &&
          e.received &&
          (e.received_on || e.date) <= snapshot.today &&
          e.reserve_goal_id === goal.id &&
          !(snapshot.income_allocations || []).some((a) => a.entry_id === e.id),
      ),
      (e) => e.amount - e.income_available,
    )
  );
}
import type {
  Account,
  Movement,
  IncomePlan,
  IncomeAllocation,
  AllocationProfile,
  Transfer,
  Refund,
  Reversal,
  CardCredit,
  AuditEvent,
  Reconciliation,
  Review,
  Closure,
  PeriodState,
  PlanningSettings,
} from "./planning";
