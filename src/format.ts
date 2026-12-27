import type { CategoryTotal, Expense } from "./types.js";

type Align = "left" | "right";

/** 123450 -> «1 234,50 грн» */
export function formatMoney(cents: number): string {
  const hryvnias = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, " ");
  return `${hryvnias},${String(cents % 100).padStart(2, "0")} грн`;
}

function table(header: string[], rows: string[][], align: Align[]): string {
  const widths = header.map((title, col) =>
    Math.max(title.length, ...rows.map((row) => row[col]?.length ?? 0)),
  );
  const line = (row: string[]): string =>
    row
      .map((cell, col) => {
        const width = widths[col] ?? 0;
        return align[col] === "right" ? cell.padStart(width) : cell.padEnd(width);
      })
      .join("  ")
      .trimEnd();

  return [line(header), widths.map((width) => "-".repeat(width)).join("  "), ...rows.map(line)].join("\n");
}

/** Таблиця витрат. */
export function formatExpenses(expenses: readonly Expense[]): string {
  return table(
    ["№", "Дата", "Категорія", "Сума", "Опис"],
    expenses.map((e) => [String(e.id), e.date, e.category, formatMoney(e.amountCents), e.description]),
    ["right", "left", "left", "right", "left"],
  );
}

/** Таблиця сум за категоріями. */
export function formatSummary(totals: readonly CategoryTotal[]): string {
  return table(
    ["Категорія", "Витрат", "Сума"],
    totals.map((t) => [t.category, String(t.count), formatMoney(t.totalCents)]),
    ["left", "right", "right"],
  );
}
