/** Календарна дата у форматі РРРР-ММ-ДД. */
export type IsoDate = string;

export interface Expense {
  id: number;
  date: IsoDate;
  category: string;
  /** Сума в копійках, ціле додатне число. */
  amountCents: number;
  description: string;
}

/** Дані для створення витрати: id призначає програма. */
export type NewExpense = Omit<Expense, "id">;

/** Задані умови поєднуються через «і», відсутні ігноруються. */
export interface ExpenseFilter {
  category?: string;
  date?: IsoDate;
  /** Початок діапазону, включно. */
  from?: IsoDate;
  /** Кінець діапазону, включно. */
  to?: IsoDate;
}

export interface CategoryTotal {
  /** Написання з першої витрати цієї категорії, без пробілів по краях. */
  category: string;
  totalCents: number;
  count: number;
}

/** Формат файлу на диску. */
export interface ExpenseFile {
  version: 1;
  expenses: Expense[];
}

/** Перевіряє і формат, і те, що такий день є в календарі. */
export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
