import {
  addMonth,
  budgetAmount,
  cents,
  chargeRows,
  dayInMonth,
  goalBalance,
  invoiceDue,
  monthOf,
  overview,
  sumMoney,
  type Entry,
  type Method,
  type Snapshot,
} from "./model";

export interface Account {
  id: string;
  name: string;
  kind: "checking" | "cash" | "investment";
  active: boolean;
  opening_date: string;
}
export interface Movement {
  id: string;
  account_id: string;
  date: string;
  amount: number;
  available_delta: number;
  kind: string;
  description: string;
  reference_id: string | null;
}
export interface IncomePlan {
  id: string;
  name: string;
  amount: number;
  category: string;
  day: number;
  start_month: string;
  end_month: string | null;
  reliable: boolean;
  active: boolean;
  account_id: string | null;
}
export interface IncomeAllocation {
  entry_id: string;
  goal_id: string;
  amount: number;
  original_amount: number;
}
export interface AllocationProfile {
  category: string;
  available_percent: number;
  goals: { goal_id: string; percent: number }[];
}
export interface Transfer {
  id: string;
  from_account: string;
  to_account: string;
  date: string;
  amount: number;
  kind: "transfer" | "contribution" | "redemption";
  principal: number;
  earnings: number;
  available_delta: number;
  goal_id: string | null;
  description: string;
}
export interface Refund {
  id: string;
  entry_id: string;
  amount: number;
  cash_amount: number;
  card_credit: number;
  date: string;
  reason: string;
  created_at: string;
}
export interface Reversal {
  id: string;
  payment_id: string;
  amount: number;
  date: string;
  reason: string;
  created_at: string;
}
export interface CardCredit {
  id: string;
  card_id: string;
  amount: number;
  remaining: number;
  date: string;
  refund_id: string;
}
export interface AuditEvent {
  id: string;
  action: string;
  entity_id: string | null;
  reason: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
}
export interface Reconciliation {
  id: string;
  account_id: string;
  date: string;
  expected: number;
  observed: number;
  difference: number;
  adjusted: boolean;
  reason: string;
  created_at: string;
}
export interface Review {
  id: string;
  kind: "weekly" | "monthly";
  period: string;
  checklist: Record<string, boolean>;
  notes: string;
  updated_at: string;
}
export interface Closure {
  id: string;
  month: string;
  revision: number;
  summary: Record<string, unknown>;
  notes: string;
  created_at: string;
  created_by: string;
}
export interface PeriodState {
  month: string;
  closed: boolean;
  revision: number;
}
export interface PlanningSettings {
  next_income_date: string | null;
  buffer: number;
  include_budget_buffer: boolean;
  preserve_goals: boolean;
  essential_monthly: number | null;
  emergency_months: number;
  goal_day: number;
  default_account: string | null;
}
export const defaultSettings: PlanningSettings = {
  next_income_date: null,
  buffer: 0,
  include_budget_buffer: true,
  preserve_goals: true,
  essential_monthly: null,
  emergency_months: 6,
  goal_day: 5,
  default_account: null,
};
export const settingsOf = (s: Snapshot): PlanningSettings => ({
  ...defaultSettings,
  ...s.settings,
});
export const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const daysBetween = (a: string, b: string) =>
  Math.round(
    (Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000,
  );
export const lastDay = (month: string) => dayInMonth(month, 31);

export function accountBalance(s: Snapshot, id: string, asOf = s.today) {
  return sumMoney(
    (s.movements || []).filter((m) => m.account_id === id && m.date <= asOf),
    (m) => m.amount,
  );
}
export function goalMonthlyPlan(
  s: Snapshot,
  goal: Snapshot["goals"][number],
  month = monthOf(s.today),
) {
  const remaining = Math.max(
    0,
    cents(goal.target || 0) - cents(goalBalance(s, goal)),
  );
  if (goal.target && !remaining) return 0;
  if (!goal.target) return goal.monthly_contribution || 0;
  if (goal.monthly_contribution)
    return Math.min(goal.monthly_contribution, remaining / 100);
  if (!goal.deadline) return 0;
  const [y, m] = month.split("-").map(Number),
    [dy, dm] = monthOf(goal.deadline).split("-").map(Number);
  const months = Math.max(1, (dy - y) * 12 + dm - m + 1);
  return Math.ceil(remaining / months) / 100;
}

export interface ForecastEvent {
  id: string;
  date: string;
  amount: number;
  kind: "income" | "charge" | "subscription" | "budget" | "goal";
  label: string;
  estimated: boolean;
  budget_id?: string | null;
  entry_id?: string;
  plan_id?: string;
}
export function forecastEvents(
  s: Snapshot,
  end: string,
  options: {
    budgets?: boolean;
    goals?: boolean;
    estimatedIncome?: boolean;
  } = {},
): ForecastEvent[] {
  const settings = settingsOf(s),
    today = s.today,
    events: ForecastEvent[] = [];
  const rows = chargeRows(s);
  for (const row of rows)
    if (row.open > 0 && row.due_date <= end)
      events.push({
        id: row.id,
        date: row.due_date < today ? today : row.due_date,
        amount: -row.open,
        kind: "charge",
        label: row.entry.description,
        estimated: false,
        budget_id: row.entry.budget_id,
        entry_id: row.entry.id,
      });
  for (const e of s.entries)
    if (
      e.type === "income" &&
      (options.estimatedIncome ||
        e.category === "Salário" ||
        (s.income_plans || []).some(
          (p) => p.id === e.income_plan_id && p.reliable && p.active,
        )) &&
      !e.cancelled &&
      (!e.received || (e.received_on || e.date) > today) &&
      e.date <= end
    )
      events.push({
        id: e.id,
        date: e.date < today ? today : e.date,
        amount: e.income_available,
        kind: "income",
        label: e.description,
        estimated: true,
        entry_id: e.id,
      });
  const months: string[] = [];
  for (
    let month = monthOf(today);
    month <= monthOf(end);
    month = addMonth(month, 1)
  )
    months.push(month);
  for (const plan of s.income_plans || []) {
    if (!plan.active || (!plan.reliable && !options.estimatedIncome)) continue;
    const profile = (s.allocation_profiles || []).find(
      (p) => p.category === plan.category,
    );
    const availablePercent =
      profile?.available_percent ?? (plan.category === "Salário" ? 100 : 0);
    for (const month of months) {
      if (
        month < monthOf(plan.start_month) ||
        (plan.end_month && month > monthOf(plan.end_month))
      )
        continue;
      const date = dayInMonth(month, plan.day);
      if (
        date < today ||
        date > end ||
        s.entries.some(
          (e) =>
            !e.cancelled &&
            e.income_plan_id === plan.id &&
            e.plan_date === date,
        )
      )
        continue;
      events.push({
        id: `income:${plan.id}:${month}`,
        date,
        amount: Math.floor((cents(plan.amount) * availablePercent) / 100) / 100,
        kind: "income",
        label: plan.name,
        estimated: true,
        plan_id: plan.id,
      });
    }
  }
  const virtual: ForecastEvent[] = [];
  for (const sub of s.subscriptions) {
    if (!sub.active) continue;
    for (const month of months) {
      if (
        month < monthOf(sub.start_month) ||
        (sub.end_month && month > monthOf(sub.end_month)) ||
        s.entries.some(
          (e) =>
            e.subscription_id === sub.id &&
            (e.occurrence_month
              ? monthOf(e.occurrence_month)
              : monthOf(e.date)) === month,
        )
      )
        continue;
      const purchase = dayInMonth(month, sub.billing_day),
        card = s.cards.find((c) => c.id === sub.card_id);
      const date =
        sub.method === "credit" && card
          ? invoiceDue(purchase, card.closing_day, card.due_day)
          : purchase;
      if (date < today || date > end) continue;
      virtual.push({
        id: `subscription:${sub.id}:${month}`,
        date,
        amount: -sub.amount,
        kind: "subscription",
        label: sub.name,
        estimated: true,
        budget_id: card?.budget_id || sub.budget_id,
      });
    }
  }
  events.push(...virtual);
  if (options.budgets ?? settings.include_budget_buffer)
    for (const budget of s.budgets)
      for (const month of months) {
        const recorded = sumMoney(
          rows.filter(
            (c) =>
              monthOf(c.due_date) === month && c.entry.budget_id === budget.id,
          ),
          (c) => c.amount,
        );
        const planned = -sumMoney(
          virtual.filter(
            (e) => monthOf(e.date) === month && e.budget_id === budget.id,
          ),
          (e) => e.amount,
        );
        const remainder = Math.max(
          0,
          cents(budgetAmount(s, budget.id, month)) -
            cents(recorded) -
            cents(planned),
        );
        const start = month === monthOf(today) ? today : `${month}-01`,
          count = daysBetween(start, lastDay(month)) + 1;
        const base = Math.floor(remainder / count);
        for (let day = 0; day < count; day++) {
          const date = addDays(start, day);
          if (date > end) break;
          const amount =
            -(day === count - 1 ? remainder - base * (count - 1) : base) / 100;
          if (amount)
            events.push({
              id: `budget:${budget.id}:${date}`,
              date,
              amount,
              kind: "budget",
              label: `Teto ainda não usado · ${budget.name}`,
              estimated: true,
              budget_id: budget.id,
            });
        }
      }
  if (options.goals ?? settings.preserve_goals)
    for (const goal of s.goals) {
      let remaining = goal.target
        ? Math.max(0, goal.target - goalBalance(s, goal))
        : Infinity;
      const basePlan = goalMonthlyPlan(s, goal);
      for (const month of months) {
        if (goal.deadline && month > monthOf(goal.deadline)) continue;
        const plan = basePlan;
        const manual = sumMoney(
          (s.reserve_events || []).filter(
            (e) =>
              e.goal_id === goal.id &&
              e.kind === "goal_transfer" &&
              monthOf(e.created_at) === month,
          ),
          (e) => e.amount,
        );
        const received = sumMoney(
          (s.income_allocations || []).filter(
            (a) =>
              a.goal_id === goal.id &&
              s.entries.some(
                (e) =>
                  e.id === a.entry_id &&
                  !e.cancelled &&
                  e.received &&
                  monthOf(e.received_on || e.date) === month,
              ),
          ),
          (a) => a.amount,
        );
        // Profile allocations are already excluded from forecast available income.
        // They fund the goal without another deduction from money for expenses.
        const scheduledFunding = sumMoney(
          events.filter(
            (event) => event.kind === "income" && monthOf(event.date) === month,
          ),
          (event) => {
            if (event.plan_id) {
              const incomePlan = (s.income_plans || []).find(
                (plan) => plan.id === event.plan_id,
              );
              const profile = (s.allocation_profiles || []).find(
                (profile) => profile.category === incomePlan?.category,
              );
              const percent =
                profile?.goals.find((part) => part.goal_id === goal.id)
                  ?.percent || 0;
              return (
                Math.floor((cents(incomePlan?.amount || 0) * percent) / 100) /
                100
              );
            }
            return sumMoney(
              (s.income_allocations || []).filter(
                (part) =>
                  part.entry_id === event.entry_id && part.goal_id === goal.id,
              ),
              (part) => part.amount,
            );
          },
        );
        const amount = Math.min(
          Math.max(0, remaining - scheduledFunding),
          Math.max(
            0,
            plan -
              scheduledFunding -
              (goal.monthly_contribution ? Math.max(0, manual) + received : 0),
          ),
        );
        const candidate = dayInMonth(month, settings.goal_day),
          date = candidate < today ? today : candidate;
        remaining = Math.max(0, remaining - scheduledFunding);
        if (date > end || amount <= 0) continue;
        events.push({
          id: `goal:${goal.id}:${month}`,
          date,
          amount: -amount,
          kind: "goal",
          label: `Plano da meta · ${goal.name}`,
          estimated: true,
        });
        remaining -= amount;
      }
    }
  return events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.amount - b.amount ||
      a.id.localeCompare(b.id),
  );
}

export function financialForecast(
  s: Snapshot,
  options: Parameters<typeof forecastEvents>[2] = {},
) {
  const end = lastDay(addMonth(monthOf(s.today), 2)),
    events = forecastEvents(s, end, options);
  let balance = cents(overview(s, monthOf(s.today)).available);
  const daily: { date: string; balance: number; events: ForecastEvent[] }[] =
    [];
  for (let date = s.today; date <= end; date = addDays(date, 1)) {
    const current = events.filter((e) => e.date === date);
    balance += current.reduce((n, e) => n + cents(e.amount), 0);
    daily.push({ date, balance: balance / 100, events: current });
  }
  const months = Array.from({ length: 3 }, (_, i) =>
    addMonth(monthOf(s.today), i),
  ).map((month) => {
    const days = daily.filter((d) => monthOf(d.date) === month),
      items = events.filter((e) => monthOf(e.date) === month);
    return {
      month,
      ending: days.at(-1)?.balance || 0,
      minimum: Math.min(...days.map((d) => d.balance)),
      income: sumMoney(
        items.filter((e) => e.kind === "income"),
        (e) => e.amount,
      ),
      commitments: -sumMoney(
        items.filter((e) => e.kind === "charge" || e.kind === "subscription"),
        (e) => e.amount,
      ),
      variable: -sumMoney(
        items.filter((e) => e.kind === "budget"),
        (e) => e.amount,
      ),
      goals: -sumMoney(
        items.filter((e) => e.kind === "goal"),
        (e) => e.amount,
      ),
    };
  });
  return {
    events,
    daily,
    months,
    critical: daily.find((d) => d.balance < 0),
    end,
  };
}

export function spendingMargin(s: Snapshot) {
  const settings = settingsOf(s),
    forecast = financialForecast(s),
    today = s.today;
  const reliablePlans = new Set(
    (s.income_plans || [])
      .filter((p) => p.active && p.reliable)
      .map((p) => p.id),
  );
  const nextPlanned = forecast.events.find(
    (e) =>
      e.kind === "income" &&
      e.amount > 0 &&
      (e.plan_id
        ? reliablePlans.has(e.plan_id)
        : s.entries.some(
            (entry) =>
              entry.id === e.entry_id &&
              (entry.category === "Salário" ||
                (!!entry.income_plan_id &&
                  reliablePlans.has(entry.income_plan_id))),
          )),
  );
  const candidates = [
    nextPlanned?.date,
    settings.next_income_date && settings.next_income_date >= today
      ? settings.next_income_date
      : undefined,
  ]
    .filter((d): d is string => !!d)
    .sort();
  const next = candidates[0],
    end = next
      ? next > today
        ? addDays(next, -1)
        : today
      : addDays(today, 29);
  const days = Math.max(1, daysBetween(today, end) + 1),
    events = forecastEvents(s, end, { estimatedIncome: false }).filter(
      (e) => e.kind !== "income",
    );
  let balance = cents(overview(s, monthOf(today)).available),
    minimum = balance;
  for (let date = today; date <= end; date = addDays(date, 1)) {
    balance += events
      .filter((e) => e.date === date)
      .reduce((n, e) => n + cents(e.amount), 0);
    minimum = Math.min(minimum, balance);
  }
  const amount = (minimum - cents(settings.buffer)) / 100;
  return {
    amount,
    daily: Math.floor(Math.max(0, cents(amount)) / days) / 100,
    days,
    next,
    end,
    fallback: !next,
    buffer: settings.buffer,
    commitments: -sumMoney(
      events.filter((e) => e.kind === "charge" || e.kind === "subscription"),
      (e) => e.amount,
    ),
    variable: -sumMoney(
      events.filter((e) => e.kind === "budget"),
      (e) => e.amount,
    ),
    goals: -sumMoney(
      events.filter((e) => e.kind === "goal"),
      (e) => e.amount,
    ),
    events,
  };
}

export interface PurchaseSimulation {
  description: string;
  amount: number;
  date: string;
  method: Method;
  card_id?: string | null;
  budget_id?: string | null;
  category: string;
  installments: number;
}
export function simulatePurchase(s: Snapshot, purchase: PurchaseSimulation) {
  const n = Math.max(1, Math.min(120, purchase.installments)),
    total = cents(purchase.amount),
    base = Math.floor(total / n),
    card =
      purchase.method === "credit"
        ? s.cards.find((c) => c.id === purchase.card_id)
        : undefined;
  const due =
    purchase.method === "credit" && card
      ? invoiceDue(purchase.date, card.closing_day, card.due_day)
      : purchase.date;
  const entry = {
    ...purchase,
    id: "simulation",
    type: "expense",
    received: true,
    income_available: 0,
    installments: n,
    budget_id: purchase.budget_id || card?.budget_id || null,
    card_id: card?.id || null,
    first_due_date: due,
    reserve_goal_id: null,
    subscription_id: null,
    created_at: purchase.date,
  } as Entry;
  const charges = Array.from({ length: n }, (_, i) => ({
    id: `simulation:${i}`,
    entry_id: entry.id,
    installment: i + 1,
    due_date: dayInMonth(
      addMonth(monthOf(due), i),
      purchase.method === "credit" && card
        ? card.due_day
        : Number(due.slice(8, 10)),
    ),
    amount: (i === n - 1 ? total - base * (n - 1) : base) / 100,
    paid_amount: 0,
  }));
  let credit =
    card && purchase.date <= s.today
      ? cents(
          sumMoney(
            (s.card_credits || []).filter((c) => c.card_id === card.id),
            (c) => c.remaining,
          ),
        )
      : 0;
  const appliedCredit = Math.min(total, credit);
  for (const charge of charges) {
    const applied = Math.min(cents(charge.amount), credit);
    charge.paid_amount = applied / 100;
    credit -= applied;
  }
  const candidate = {
    ...s,
    entries: [...s.entries, entry],
    charges: [...s.charges, ...charges],
  };
  const before = financialForecast(s),
    after = financialForecast(candidate),
    marginBefore = spendingMargin(s),
    marginAfter = spendingMargin(candidate);
  const occupied = card
    ? sumMoney(
        chargeRows(s).filter(
          (c) => c.entry.card_id === card.id && c.entry.date <= s.today,
        ),
        (c) => c.open,
      )
    : 0;
  return {
    before,
    after,
    marginBefore,
    marginAfter,
    charges,
    firstDue: due,
    creditAvailable: card
      ? (cents(card.credit_limit) - cents(occupied) - total + appliedCredit) /
        100
      : null,
    extraImpact: marginAfter.amount - marginBefore.amount,
  };
}

export function essentialCoverage(s: Snapshot) {
  const settings = settingsOf(s),
    rows = chargeRows(s),
    months = Array.from({ length: 3 }, (_, i) =>
      addMonth(monthOf(s.today), -i - 1),
    );
  const essential = new Set(
    s.budgets.filter((b) => b.essential).map((b) => b.id),
  );
  const history = months.map((month) =>
    sumMoney(
      rows.filter(
        (r) =>
          monthOf(r.due_date) === month &&
          !!r.entry.budget_id &&
          essential.has(r.entry.budget_id),
      ),
      (r) => r.amount,
    ),
  );
  const populated = history.filter((n) => n > 0),
    monthly =
      settings.essential_monthly ||
      (populated.length ? sumMoney(populated, (n) => n) / populated.length : 0);
  const goals = s.goals.filter((g) => g.kind === "emergency"),
    balance = sumMoney(goals, (g) => goalBalance(s, g));
  return {
    monthly,
    balance,
    months: monthly > 0 ? balance / monthly : null,
    targetMonths: settings.emergency_months,
    target: monthly * settings.emergency_months,
    manual: !!settings.essential_monthly,
    historyMonths: populated.length,
  };
}

export function budgetComparison(s: Snapshot, month: string) {
  const rows = chargeRows(s),
    today = s.today;
  return s.budgets.map((b) => {
    const actual = sumMoney(
        rows.filter(
          (c) => monthOf(c.due_date) === month && c.entry.budget_id === b.id,
        ),
        (c) => c.amount,
      ),
      previous = sumMoney(
        rows.filter(
          (c) =>
            monthOf(c.due_date) === addMonth(month, -1) &&
            c.entry.budget_id === b.id,
        ),
        (c) => c.amount,
      );
    const cap = budgetAmount(s, b.id, month),
      percent = cap > 0 ? (actual / cap) * 100 : actual > 0 ? 101 : 0,
      daysLeft =
        month === monthOf(today) ? daysBetween(today, lastDay(month)) : 0;
    const alert =
      actual > cap ? "over" : percent >= 80 && daysLeft >= 7 ? "pace" : null;
    return {
      budget: b,
      actual,
      previous,
      remaining: cap - actual,
      percent,
      daysLeft,
      change: previous > 0 ? ((actual - previous) / previous) * 100 : null,
      alert,
    };
  });
}
