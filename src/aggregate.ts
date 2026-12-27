import type { CategoryTotal, Expense, ExpenseFilter } from "./types.js";

/** Ключ для порівняння категорій: без регістру та пробілів по краях. */
function categoryKey(category: string): string {
  // NFC: «ї» та «й», набрані складеними символами, дорівнюють звичайним
  return category.normalize("NFC").trim().toLowerCase();
}

/** Повертає витрати, які відповідають усім заданим умовам. */
export function filterExpenses(
  expenses: readonly Expense[],
  filter: Readonly<ExpenseFilter>,
): Expense[] {
  const { category, date, from, to } = filter;
  const wantedKey = category === undefined ? undefined : categoryKey(category);

  // Дати у форматі РРРР-ММ-ДД коректно порівнюються як рядки
  return expenses.filter(
    (expense) =>
      (wantedKey === undefined || categoryKey(expense.category) === wantedKey) &&
      (date === undefined || expense.date === date) &&
      (from === undefined || expense.date >= from) &&
      (to === undefined || expense.date <= to),
  );
}

/** Загальна сума в копійках. */
export function totalCents(expenses: readonly Expense[]): number {
  return expenses.reduce((sum, expense) => sum + expense.amountCents, 0);
}

/** Суми за категоріями, від найбільшої до найменшої. */
export function totalsByCategory(expenses: readonly Expense[]): CategoryTotal[] {
  const groups = new Map<string, CategoryTotal>();

  for (const { category, amountCents } of expenses) {
    const key = categoryKey(category);
    const group = groups.get(key);

    if (group === undefined) {
      groups.set(key, { category: category.trim(), totalCents: amountCents, count: 1 });
    } else {
      group.totalCents += amountCents;
      group.count += 1;
    }
  }

  // За спаданням суми; при рівних сумах за назвою, щоб порядок був стабільним
  return [...groups]
    .sort(
      ([keyA, a], [keyB, b]) =>
        b.totalCents - a.totalCents || keyA.localeCompare(keyB, "uk"),
    )
    .map(([, group]) => group);
}
