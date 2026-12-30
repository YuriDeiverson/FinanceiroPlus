import type { Transaction } from "./types";

export function compactCurrency(value: number): string {
  return new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

/** Preserve every category in the total while keeping the legend readable. */
export function groupCategoryTotals(totals: Record<string, number>, limit = 6) {
  const sorted = Object.entries(totals).map(([name, value]) => ({ name, value, key: name })).sort((a, b) => b.value - a.value);
  if (sorted.length <= limit) return sorted;
  return [...sorted.slice(0, limit - 1), {
    name: "Demais categorias", key: "__remaining_categories__",
    value: sorted.slice(limit - 1).reduce((sum, item) => sum + item.value, 0),
  }];
}

/** ISO month keys avoid UTC shifts and keep January of different years separate. */
export function monthlyTransactionTotals(data: Transaction[]) {
  const monthly = new Map<string, { month: string; receita: number; despesa: number }>();
  for (const transaction of data) {
    if (transaction.status !== "completed" || !/^\d{4}-(0[1-9]|1[0-2])-\d{2}/.test(transaction.date)) continue;
    const key = transaction.date.slice(0, 7);
    const amount = Number(transaction.amount);
    if (!Number.isFinite(amount)) continue;
    const row = monthly.get(key) || { month: key, receita: 0, despesa: 0 };
    row[transaction.type === "income" ? "receita" : "despesa"] += amount;
    monthly.set(key, row);
  }
  const keys = [...monthly.keys()].sort();
  if (!keys.length) return [];
  const [year, month] = keys[0].split("-").map(Number);
  const cursor = new Date(year, month - 1, 1);
  const result = [];
  while (true) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}`;
    if (key > keys[keys.length - 1]) break;
    result.push(monthly.get(key) || { month: key, receita: 0, despesa: 0 });
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return result;
}
