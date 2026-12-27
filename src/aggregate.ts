export interface Expense {
  id: number;
  date: string; // РРРР-ММ-ДД
  category: string;
  amountCents: number;
  description: string;
}

/** Задані умови поєднуються через «і», відсутні (undefined) ігноруються. */
export interface ExpenseFilter {
  category?: string | undefined;
  date?: string | undefined;
  from?: string | undefined; // включно
  to?: string | undefined; // включно
}

export interface CategoryTotal {
  category: string; // написання з першої витрати цієї категорії, без пробілів по краях
  totalCents: number;
  count: number;
}

/** Ключ для порівняння категорій: без регістру та пробілів по краях. */
function categoryKey(category: string): string {
  // NFC: «ї» та «й», набрані складеними символами, дорівнюють звичайним
  return category.normalize("NFC").trim().toLowerCase();
}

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

export function totalCents(expenses: readonly Expense[]): number {
  return expenses.reduce((sum, expense) => sum + expense.amountCents, 0);
}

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
