import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const compile = async (name) =>
  ts.transpileModule(
    await readFile(
      new URL(`../src/finance/${name}.ts`, import.meta.url),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.ESNext,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
const uri = (text) =>
  `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`;
const modelURI = uri(await compile("model"));
const model = await import(modelURI);
const {
  forecastEvents,
  spendingMargin,
  simulatePurchase,
  goalMonthlyPlan,
  essentialCoverage,
  budgetComparison,
} = await import(
  uri(
    (await compile("planning")).replaceAll(
      '"./model"',
      JSON.stringify(modelURI),
    ),
  )
);
function fixture() {
  return {
    version: 3,
    today: "2026-03-18",
    entries: [],
    charges: [],
    payments: [],
    allocations: [],
    budgets: [],
    goals: [],
    subscriptions: [],
    cards: [],
    balances: { available: 1000, reserved: 0 },
    settings: { include_budget_buffer: false, preserve_goals: false },
    income_plans: [],
    allocation_profiles: [],
  };
}
test("margin excludes unconfirmed variable income and preserves debts before next regular receipt", () => {
  const s = fixture();
  s.settings.buffer = 50;
  s.entries.push({
    id: "extra",
    type: "income",
    category: "Freelance",
    description: "Possível projeto",
    date: "2026-03-19",
    amount: 900,
    income_available: 900,
    received: false,
  });
  s.income_plans.push({
    id: "salary",
    name: "Próximo salário",
    amount: 3000,
    category: "Salário",
    day: 25,
    start_month: "2026-03-01",
    active: true,
    reliable: true,
  });
  s.entries.push({
    id: "bill",
    type: "expense",
    date: "2026-03-18",
    description: "Conta",
    method: "PIX",
  });
  s.charges.push({
    id: "bill1",
    entry_id: "bill",
    due_date: "2026-03-20",
    amount: 300,
    paid_amount: 0,
  });
  const margin = spendingMargin(s);
  assert.equal(margin.next, "2026-03-25");
  assert.equal(margin.amount, 650);
  assert.equal(margin.days, 7);
  assert.equal(
    forecastEvents(s, "2026-03-31").some((e) => e.entry_id === "extra"),
    false,
  );
  assert.equal(
    forecastEvents(s, "2026-03-31", { estimatedIncome: true }).some(
      (e) => e.entry_id === "extra",
    ),
    true,
  );
  s.income_plans[0].day = 18;
  assert.equal(spendingMargin(s).end, s.today);
  assert.equal(spendingMargin(s).days, 1);
});
test("virtual subscriptions deduplicate generated occurrences and use closing day for future invoices", () => {
  const s = fixture();
  s.cards = [{ id: "card", closing_day: 20, due_day: 28 }];
  s.subscriptions = [
    {
      id: "sub",
      name: "Internet",
      amount: 100,
      billing_day: 20,
      start_month: "2026-03-01",
      method: "credit",
      card_id: "card",
      active: true,
    },
  ];
  let events = forecastEvents(s, "2026-05-31");
  assert.deepEqual(
    events.filter((e) => e.kind === "subscription").map((e) => e.date),
    ["2026-04-28", "2026-05-28"],
  );
  s.entries.push({
    id: "generated",
    type: "expense",
    method: "credit",
    card_id: "card",
    date: "2026-03-20",
    subscription_id: "sub",
    occurrence_month: "2026-03-01",
    description: "Internet",
  });
  s.charges.push({
    id: "ch",
    entry_id: "generated",
    due_date: "2026-04-28",
    amount: 100,
    paid_amount: 0,
  });
  events = forecastEvents(s, "2026-05-31");
  assert.equal(events.filter((e) => e.date === "2026-04-28").length, 1);
  assert.equal(events.filter((e) => e.kind === "subscription").length, 1);
});
test("purchase simulation splits cents, accounts for refund credits and does not mutate saved data", () => {
  const s = fixture();
  s.cards = [
    {
      id: "c",
      closing_day: 20,
      due_day: 28,
      credit_limit: 500,
      budget_id: "b",
    },
  ];
  s.card_credits = [{ card_id: "c", remaining: 20 }];
  s.settings.next_income_date = "2026-04-01";
  const purchase = {
    description: "Teste",
    amount: 100,
    date: s.today,
    method: "credit",
    card_id: "c",
    category: "Compras",
    installments: 3,
  };
  const original = JSON.stringify(s);
  const result = simulatePurchase(s, purchase);
  assert.deepEqual(
    result.charges.map((c) => c.amount),
    [33.33, 33.33, 33.34],
  );
  assert.equal(result.charges[0].paid_amount, 20);
  assert.equal(result.creditAvailable, 420);
  assert.equal(result.firstDue, "2026-03-28");
  assert.equal(JSON.stringify(s), original);
  const pix = simulatePurchase(s, {
    ...purchase,
    method: "PIX",
    installments: 1,
  });
  assert.equal(pix.creditAvailable, null);
  assert.equal(pix.extraImpact, -100);
});
test("budget buffers replace known spending rather than double counting it", () => {
  const s = fixture();
  s.settings = {
    include_budget_buffer: true,
    preserve_goals: false,
    next_income_date: "2026-04-01",
  };
  s.budgets = [{ id: "b", amount: 300 }];
  const purchase = {
    description: "Mercado",
    amount: 100,
    date: s.today,
    method: "PIX",
    budget_id: "b",
    category: "Mercado",
    installments: 1,
  };
  const result = simulatePurchase(s, purchase);
  assert.equal(result.marginBefore.amount, 700);
  assert.equal(result.marginAfter.amount, 700);
  assert.equal(result.after.months[0].ending, result.before.months[0].ending);
});
test("sinking fund suggestions use remaining target and emergency coverage uses essential baseline", () => {
  const s = fixture();
  const goal = {
    id: "g",
    saved: 100,
    target: 1000,
    deadline: "2026-05-20",
    kind: "sinking",
  };
  s.goals = [goal, { id: "e", saved: 2400, kind: "emergency" }];
  s.settings.essential_monthly = 800;
  s.settings.emergency_months = 6;
  assert.equal(goalMonthlyPlan(s, goal), 300);
  assert.equal(essentialCoverage(s).months, 3);
  assert.equal(essentialCoverage(s).target, 4800);
  goal.saved = 999.99;
  assert.equal(goalMonthlyPlan(s, goal), 0.01);
  goal.saved = 1000;
  assert.equal(goalMonthlyPlan(s, goal), 0);
});
test("monthly budget versions and multiple income goal allocations preserve period and reserve totals", () => {
  const s = fixture();
  s.budgets = [{ id: "b", amount: 500 }];
  s.budget_months = [
    { budget_id: "b", month: "2026-02-01", amount: 300 },
    { budget_id: "b", month: "2026-04-01", amount: 600 },
  ];
  assert.equal(model.budgetAmount(s, "b", "2026-03"), 300);
  assert.equal(model.budgetAmount(s, "b", "2026-01"), 0);
  assert.equal(model.budgetAmount(s, "b", "2026-04"), 600);
  assert.equal(budgetComparison(s, "2026-03")[0].remaining, 300);
  s.goals = [{ id: "g", saved: 100 }];
  s.entries = [
    {
      id: "i",
      type: "income",
      amount: 1000,
      income_available: 600,
      received: true,
      date: s.today,
    },
  ];
  s.income_allocations = [
    { entry_id: "i", goal_id: "g", amount: 250, original_amount: 250 },
  ];
  assert.equal(model.goalBalance(s, s.goals[0]), 350);
  s.entries[0].cancelled = true;
  assert.equal(model.goalBalance(s, s.goals[0]), 100);
});
test("forecast goal contributions do not duplicate allocations already reserved by income profiles", () => {
  const s = fixture();
  s.settings.preserve_goals = true;
  s.goals = [
    {
      id: "g",
      saved: 0,
      target: 1200,
      monthly_contribution: 100,
      deadline: "2026-12-31",
    },
  ];
  s.income_plans = [
    {
      id: "p",
      name: "Salário",
      category: "Salário",
      amount: 1000,
      day: 25,
      start_month: "2026-03-01",
      reliable: true,
      active: true,
    },
  ];
  s.allocation_profiles = [
    {
      category: "Salário",
      available_percent: 80,
      goals: [{ goal_id: "g", percent: 10 }],
    },
  ];
  const events = forecastEvents(s, "2026-05-31");
  assert.equal(events.filter((e) => e.kind === "goal").length, 0);
  assert.equal(
    events.filter((e) => e.kind === "income").reduce((n, e) => n + e.amount, 0),
    2400,
  );
});
