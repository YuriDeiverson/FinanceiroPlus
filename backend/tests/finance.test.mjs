import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";

export const USER = "10000000-0000-4000-8000-000000000001";
export const DASHBOARD = "20000000-0000-4000-8000-000000000001";
export async function createTestDatabase() {
  const db = new PGlite();
  await db.exec(
    `CREATE TABLE dashboards(id uuid PRIMARY KEY,created_by uuid); CREATE TABLE user_dashboards(user_id uuid,dashboard_id uuid,role text); INSERT INTO dashboards VALUES('${DASHBOARD}','${USER}'); INSERT INTO user_dashboards VALUES('${USER}','${DASHBOARD}','owner');`,
  );
  await db.exec(
    await readFile(
      new URL("../migrations/001_finance_ecosystem.sql", import.meta.url),
      "utf8",
    ),
  );
  return db;
}
export async function execute(
  db,
  action,
  payload,
  request = randomUUID(),
  dashboard = DASHBOARD,
  user = USER,
) {
  return (
    await db.query("SELECT finance_execute($1,$2,$3,$4,$5) AS result", [
      user,
      dashboard,
      action,
      JSON.stringify(payload),
      request,
    ])
  ).rows[0].result;
}
export async function snapshot(db) {
  return (
    await db.query("SELECT finance_snapshot($1,$2) AS result", [
      USER,
      DASHBOARD,
    ])
  ).rows[0].result;
}

test("complete financial lifecycle is atomic, idempotent and conserves cents", async () => {
  const db = await createTestDatabase();
  try {
    for (const [purchase, closing, due, expected] of [
      ["2024-01-09", 10, 17, "2024-01-17"],
      ["2024-01-10", 10, 17, "2024-02-17"],
      ["2024-12-20", 20, 5, "2025-02-05"],
      ["2024-02-29", 31, 10, "2024-04-10"],
    ])
      assert.equal(
        (
          await db.query("SELECT finance_invoice_due($1,$2,$3)::text AS d", [
            purchase,
            closing,
            due,
          ])
        ).rows[0].d,
        expected,
      );
    const budget = await execute(db, "save_budget", {
      name: "Teto dos cartões",
      amount: 2000,
      kind: "card",
    });
    const card = await execute(db, "save_card", {
      name: "Principal",
      credit_limit: 5000,
      closing_day: 10,
      due_day: 17,
      budget_id: budget.id,
    });
    const salary = await execute(db, "add_entry", {
      description: "Salário",
      amount: 5000,
      type: "income",
      category: "Salário",
      date: "2024-01-01",
    });
    const extra = await execute(db, "add_entry", {
      description: "Freelance",
      amount: 900,
      type: "income",
      category: "Freelance",
      date: "2024-01-01",
    });
    await execute(db, "release_income", { id: extra.id, amount: 250 });
    let data = await snapshot(db);
    assert.equal(
      Number(data.entries.find((e) => e.id === salary.id).income_available),
      5000,
    );
    assert.equal(
      Number(data.entries.find((e) => e.id === extra.id).income_available),
      250,
    );
    await assert.rejects(
      execute(db, "release_income", { id: extra.id, amount: 651 }),
    );
    const entry = await execute(db, "add_entry", {
      description: "Notebook",
      amount: 1200,
      type: "expense",
      category: "Tecnologia",
      date: "2024-01-10",
      method: "credit",
      card_id: card.id,
      installments: 3,
    });
    data = await snapshot(db);
    const charges = data.charges.filter((c) => c.entry_id === entry.id);
    assert.deepEqual(
      charges.map((c) => c.due_date),
      ["2024-02-17", "2024-03-17", "2024-04-17"],
    );
    assert.equal(
      charges.reduce((n, c) => n + Number(c.amount), 0),
      1200,
    );
    assert.ok(charges.every((c) => Number(c.paid_amount) === 0));
    const token = randomUUID();
    const payload = {
      card_id: card.id,
      invoice_month: "2024-02-01",
      amount: 150,
    };
    await execute(db, "pay_invoice", payload, token);
    await execute(db, "pay_invoice", payload, token);
    data = await snapshot(db);
    assert.equal(data.payments.length, 1);
    assert.equal(
      Number(data.charges.find((c) => c.id === charges[0].id).paid_amount),
      150,
    );
    assert.equal(
      data.charges.reduce(
        (n, c) => n + Number(c.amount) - Number(c.paid_amount),
        0,
      ),
      1050,
    );
    await assert.rejects(
      execute(db, "pay_invoice", { ...payload, amount: 1 }, token),
    );
    await assert.rejects(
      execute(db, "pay_invoice", { ...payload, amount: 251 }),
    );
    assert.equal((await snapshot(db)).payments.length, 1);
    await execute(db, "pay_invoice", { ...payload, amount: 250 });
    data = await snapshot(db);
    assert.equal(
      data.charges.reduce(
        (n, c) => n + Number(c.amount) - Number(c.paid_amount),
        0,
      ),
      800,
    );
    const rounded = await execute(db, "add_entry", {
      description: "Centavos",
      amount: 100,
      type: "expense",
      date: "2024-01-01",
      method: "PIX",
      installments: 3,
    });
    const roundCharges = (await snapshot(db)).charges.filter(
      (c) => c.entry_id === rounded.id,
    );
    assert.equal(
      roundCharges.reduce((n, c) => n + Math.round(Number(c.amount) * 100), 0),
      10000,
    );
    await execute(db, "pay_charge", { id: roundCharges[0].id, amount: 33.33 });
    const investment = await execute(db, "add_entry", {
      description: "Investimento",
      amount: 300,
      type: "income",
      category: "Investimentos",
      date: "2024-01-01",
    });
    data = await snapshot(db);
    assert.ok(data.entries.find((e) => e.id === investment.id).reserve_goal_id);
    assert.equal(
      data.goals.find((g) => g.automatic_key === "investments").target,
      null,
    );
    await execute(db, "goal_move", { id: data.goals[0].id, amount: 100 });
    await execute(db, "goal_move", { id: data.goals[0].id, amount: -40 });
    assert.equal(Number((await snapshot(db)).goals[0].saved), 60);
    await assert.rejects(
      execute(db, "goal_move", { id: data.goals[0].id, amount: -61 }),
    );
    await assert.rejects(execute(db, "delete_entry", { id: entry.id }));
    await assert.rejects(
      execute(
        db,
        "save_budget",
        { name: "Sem acesso", amount: 100 },
        randomUUID(),
        DASHBOARD,
        "10000000-0000-4000-8000-000000000099",
      ),
    );
    await assert.rejects(
      execute(db, "add_entry", {
        description: "Inválido",
        amount: 0,
        type: "expense",
        date: "2024-01-01",
      }),
    );
    await assert.rejects(
      execute(db, "pay_charge", { id: charges[1].id, amount: 400 }),
    );
    await execute(db, "pay_invoice", {
      card_id: card.id,
      invoice_month: "2024-04-01",
      amount: 800,
    });
    data = await snapshot(db);
    assert.ok(
      data.charges
        .filter((c) => c.entry_id === entry.id)
        .every((c) => Number(c.paid_amount) === Number(c.amount)),
    );
    assert.equal(
      data.payments
        .filter((p) => p.card_id === card.id)
        .reduce((n, p) => n + Number(p.amount), 0),
      1200,
    );
    // Running the additive migration again must preserve confirmed payments.
    await db.exec(
      await readFile(
        new URL("../migrations/001_finance_ecosystem.sql", import.meta.url),
        "utf8",
      ),
    );
    assert.equal((await snapshot(db)).payments.length, data.payments.length);
  } finally {
    await db.close();
  }
});

test("subscriptions generate one occurrence per month, no fabricated payments", async () => {
  const db = await createTestDatabase();
  try {
    const today = (await snapshot(db)).today;
    const month = today.slice(0, 7);
    const card = await execute(db, "save_card", {
      name: "Recorrências",
      credit_limit: 2000,
      closing_day: 20,
      due_day: 28,
    });
    const sub = await execute(db, "save_subscription", {
      name: "Streaming",
      amount: 29.9,
      billing_day: 31,
      method: "credit",
      card_id: card.id,
      start_month: `${month}-01`,
    });
    await snapshot(db);
    await snapshot(db);
    let data = await snapshot(db);
    assert.equal(
      data.entries.filter((e) => e.subscription_id === sub.id).length,
      1,
    );
    assert.equal(data.payments.length, 0);
    await execute(db, "save_subscription", {
      id: sub.id,
      name: "Streaming novo preço",
      amount: 35,
      billing_day: 31,
      method: "PIX",
      start_month: `${month}-01`,
      active: false,
    });
    data = await snapshot(db);
    assert.equal(data.subscriptions[0].active, false);
    assert.equal(Number(data.entries[0].amount), 29.9);
    const next = (
      await db.query(
        "SELECT (date_trunc('month',$1::date)+interval '1 month')::date::text AS d",
        [today],
      )
    ).rows[0].d;
    await db.query("SELECT finance_sync_subscriptions($1,$2,$3)", [
      DASHBOARD,
      USER,
      next,
    ]);
    assert.equal((await snapshot(db)).entries.length, 1);
  } finally {
    await db.close();
  }
});
