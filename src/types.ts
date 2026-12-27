/** Календарна дата у форматі YYYY-MM-DD */
export type IsoDate = string;

export interface Expense {
  id: string;
  date: IsoDate;
  category: string;
  /** Сума в копійках, ціле додатне число */
  amountKopiykas: number;
  description: string;
}

/** Дані для створення витрати (id генерується програмою) */
export type NewExpense = Omit<Expense, "id">;

export interface DateRange {
  from?: IsoDate; // включно
  to?: IsoDate;   // включно
}

export interface ExpenseFilter extends DateRange {
  category?: string;
}

export interface CategoryTotal {
  category: string;
  totalKopiykas: number;
}

export interface Summary {
  totalKopiykas: number;
  byCategory: CategoryTotal[];
}

/** Формат файлу на диску */
export interface ExpenseFile {
  version: 1;
  expenses: Expense[];
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  // відсіює неіснуючі дати на кшталт 2026-02-30
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}
