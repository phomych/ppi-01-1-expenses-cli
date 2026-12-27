import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { isIsoDate, type Expense, type ExpenseFile } from "./types.js";

/** Проблема з файлом даних: повідомлення можна показувати користувачеві. */
export class StorageError extends Error {
  override name = "StorageError";
}

/** Читає витрати; якщо файлу ще немає, повертає порожній список. */
export async function loadExpenses(filePath: string): Promise<Expense[]> {
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    // файлу ще немає: це перший запуск
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return [];
    }
    throw new StorageError(`Не вдалося прочитати ${filePath}`, { cause: error });
  }

  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    throw new StorageError(`Файл ${filePath} містить некоректний JSON`, { cause: error });
  }

  if (!isExpenseFile(data)) {
    throw new StorageError(`Неочікувана структура даних у ${filePath}`);
  }
  return data.expenses;
}

/** Записує весь список через тимчасовий файл, щоб збій не зіпсував дані. */
export async function saveExpenses(filePath: string, expenses: readonly Expense[]): Promise<void> {
  const data: ExpenseFile = { version: 1, expenses: [...expenses] };
  // Інакше наступний запуск не зміг би відкрити файл
  if (!isExpenseFile(data)) {
    throw new StorageError(`Некоректні дані, файл ${filePath} не змінено`);
  }
  const tempPath = `${filePath}.tmp`;

  try {
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(tempPath, JSON.stringify(data, null, 2), "utf8");
    await rename(tempPath, filePath);
  } catch (error) {
    throw new StorageError(`Не вдалося зберегти ${filePath}`, { cause: error });
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isExpense(value: unknown): value is Expense {
  return (
    isRecord(value) &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    typeof value.date === "string" &&
    isIsoDate(value.date) &&
    typeof value.category === "string" &&
    value.category.trim() !== "" &&
    typeof value.amountCents === "number" &&
    Number.isSafeInteger(value.amountCents) &&
    value.amountCents > 0 &&
    typeof value.description === "string" &&
    value.description.trim() !== ""
  );
}

function isExpenseFile(value: unknown): value is ExpenseFile {
  return (
    isRecord(value) &&
    value.version === 1 &&
    Array.isArray(value.expenses) &&
    value.expenses.every(isExpense) &&
    new Set(value.expenses.map((expense) => expense.id)).size === value.expenses.length
  );
}
