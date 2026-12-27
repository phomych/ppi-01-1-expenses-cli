import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { isIsoDate, type Expense, type ExpenseFile } from "./types.js";

export class StorageError extends Error {}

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

export async function saveExpenses(filePath: string, expenses: readonly Expense[]): Promise<void> {
  const data: ExpenseFile = { version: 1, expenses: [...expenses] };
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
    typeof value.id === "string" &&
    typeof value.date === "string" &&
    isIsoDate(value.date) &&
    typeof value.category === "string" &&
    typeof value.amountKopiykas === "number" &&
    Number.isSafeInteger(value.amountKopiykas) &&
    value.amountKopiykas > 0 &&
    typeof value.description === "string"
  );
}

function isExpenseFile(value: unknown): value is ExpenseFile {
  return (
    isRecord(value) &&
    value.version === 1 &&
    Array.isArray(value.expenses) &&
    value.expenses.every(isExpense)
  );
}
