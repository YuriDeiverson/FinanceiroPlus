import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("../src/utils/chartData.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
const { monthlyTransactionTotals, groupCategoryTotals, compactCurrency } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);

test("monthly totals keep different years separate and preserve local ISO dates", () => {
  const base = { type: "expense", status: "completed", amount: 25 };
  const rows = monthlyTransactionTotals([
    { ...base, date: "2025-01-01" },
    { ...base, date: "2026-01-01", amount: 40 },
    { ...base, date: "2026-01-01", amount: 10, type: "income" },
    { ...base, date: "2026-01-01", status: "pending", amount: 1000 },
  ]);
  assert.equal(rows[0].month, "2025-01");
  assert.equal(rows[0].despesa, 25);
  assert.equal(rows.length, 13);
  assert.deepEqual(rows.at(-1), { month: "2026-01", despesa: 40, receita: 10 });
  assert.equal(rows[1].despesa, 0);
});

test("grouped legend includes all spending, even beyond the sixth category", () => {
  const totals = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`Category ${i}`, (i + 1) * 10]));
  const grouped = groupCategoryTotals(totals);
  assert.equal(grouped.length, 6);
  assert.equal(grouped.at(-1).name, "Demais categorias");
  assert.equal(grouped.reduce((sum, row) => sum + row.value, 0), 450);
});

test("small currency axes retain meaningful nonzero values", () => {
  assert.match(compactCurrency(25), /25/);
  assert.deepEqual(monthlyTransactionTotals([]), []);
  assert.deepEqual(groupCategoryTotals({}), []);
});

test("transaction date stays on the recorded day in Brazilian time zones", async () => {
  const source = await readFile(new URL("../src/utils/helpers.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
  const { formatDate } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
  const oldTz = process.env.TZ;
  try {
    process.env.TZ = "America/Sao_Paulo";
    assert.equal(formatDate("2026-12-30"), "30/12/2026");
    assert.equal(formatDate("2026-12-30T00:00:00.000Z"), "30/12/2026");
  } finally { if (oldTz === undefined) delete process.env.TZ; else process.env.TZ = oldTz; }
});
