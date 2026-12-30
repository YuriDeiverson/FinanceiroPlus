import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";
const source = await readFile(
  new URL("../src/finance/model.ts", import.meta.url),
  "utf8",
);
const { outputText } = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
});
const { overview, cardSummary, invoiceDue, goalBalance } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

function fixture() {
  return {
    version: 2,
    today: "2026-03-18",
    cards: [
      {
        id: "card",
        name: "Principal",
        credit_limit: 5000,
        closing_day: 10,
        due_day: 17,
      },
    ],
    budgets: [{ id: "budget", amount: 1800 }],
    goals: [],
    entries: [
      {
        id: "salary",
        type: "income",
        category: "Salário",
        amount: 5000,
        income_available: 5000,
        received: true,
        date: "2026-03-01",
      },
      {
        id: "extra",
        type: "income",
        category: "Freelance",
        amount: 1000,
        income_available: 0,
        received: true,
        date: "2026-03-01",
      },
      {
        id: "purchase",
        type: "expense",
        description: "Compra",
        amount: 1200,
        method: "credit",
        card_id: "card",
        budget_id: "budget",
        date: "2026-02-10",
        category: "Tecnologia",
        installments: 3,
      },
    ],
    charges: [
      {
        id: "1",
        entry_id: "purchase",
        installment: 1,
        due_date: "2026-03-17",
        amount: 400,
        paid_amount: 100,
      },
      {
        id: "2",
        entry_id: "purchase",
        installment: 2,
        due_date: "2026-04-17",
        amount: 400,
        paid_amount: 0,
      },
      {
        id: "3",
        entry_id: "purchase",
        installment: 3,
        due_date: "2026-05-17",
        amount: 400,
        paid_amount: 0,
      },
    ],
    payments: [
      {
        id: "p",
        kind: "invoice",
        card_id: "card",
        amount: 100,
        paid_on: "2026-03-18",
      },
    ],
    allocations: [],
    subscriptions: [],
  };
}

test("available, reserved and monthly spending never double-count an invoice payment", () => {
  const snapshot = fixture(),
    totals = overview(snapshot, "2026-03"),
    card = cardSummary(snapshot, snapshot.cards[0], "2026-03");
  assert.equal(totals.available, 4900);
  assert.equal(totals.reserved, 1000);
  assert.equal(totals.expenses, 400);
  assert.equal(totals.pending, 300);
  assert.equal(totals.projected, 4600);
  assert.equal(totals.overdue.length, 1);
  assert.equal(card.used, 1100);
  assert.equal(card.available, 3900);
  assert.equal(card.open, 300);
  assert.equal(card.payable, 300);
  snapshot.entries[1].income_available = 250;
  assert.equal(overview(snapshot, "2026-03").available, 5150);
  assert.equal(overview(snapshot, "2026-03").reserved, 750);
});
test("reserved income linked to a goal is counted once, including manual transfers", () => {
  const snapshot = fixture();
  snapshot.goals = [{ id: "goal", saved: 100, target: null }];
  snapshot.entries[1].reserve_goal_id = "goal";
  assert.equal(goalBalance(snapshot, snapshot.goals[0]), 1100);
  assert.equal(overview(snapshot, "2026-03").reserved, 1100);
  assert.equal(overview(snapshot, "2026-03").available, 4800);
});
test("future subscription charges are forecast, not occupied credit yet", () => {
  const snapshot = fixture();
  snapshot.entries.push({
    id: "future",
    type: "expense",
    description: "Assinatura",
    amount: 50,
    date: "2026-03-25",
    method: "credit",
    card_id: "card",
    category: "Assinaturas",
  });
  snapshot.charges.push({
    id: "future-charge",
    entry_id: "future",
    installment: 1,
    due_date: "2026-04-17",
    amount: 50,
    paid_amount: 0,
  });
  assert.equal(cardSummary(snapshot, snapshot.cards[0], "2026-04").used, 1100);
  assert.equal(cardSummary(snapshot, snapshot.cards[0], "2026-04").planned, 50);
});
test("closing day belongs to next cycle and month-end dates stay valid", () => {
  assert.equal(invoiceDue("2024-01-09", 10, 17), "2024-01-17");
  assert.equal(invoiceDue("2024-01-10", 10, 17), "2024-02-17");
  assert.equal(invoiceDue("2024-12-20", 20, 5), "2025-02-05");
  assert.equal(invoiceDue("2024-02-29", 31, 10), "2024-04-10");
});
