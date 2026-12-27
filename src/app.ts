import { filterExpenses, totalCents, totalsByCategory } from "./aggregate.js";
import { parseCommand, UsageError } from "./args.js";
import { formatExpenses, formatMoney, formatSummary } from "./format.js";
import { loadExpenses, saveExpenses, StorageError } from "./storage.js";
import type { Expense } from "./types.js";

/** Усе, що програма бере ззовні: у тестах ці значення підставляються. */
export interface Environment {
  file: string;
  today: string;
  print: (text: string) => void;
  printError: (text: string) => void;
}

export const HELP = `Облік особистих витрат

Команди:
  add      --amount 120.50 --category їжа --description "Обід" [--date 2026-12-27]
  list     показати витрати
  total    показати загальну суму
  summary  показати суми за категоріями
  help     показати цю довідку

Фільтри для list, total і summary (можна поєднувати):
  --category їжа       одна категорія, регістр не важливий
  --date 2026-12-27    один день
  --from 2026-12-01    від цієї дати включно
  --to 2026-12-31      до цієї дати включно`;

/** Виконує одну команду. Повертає код завершення процесу. */
export async function run(argv: string[], env: Environment): Promise<number> {
  try {
    const command = parseCommand(argv, env.today);
    if (command.name === "help") {
      env.print(HELP);
      return 0;
    }

    const all = await loadExpenses(env.file);

    if (command.name === "add") {
      const id = all.reduce((max, expense) => Math.max(max, expense.id), 0) + 1;
      const added: Expense = { id, ...command.expense };
      await saveExpenses(env.file, [...all, added]);
      env.print(`Додано витрату №${id}: ${added.category}, ${formatMoney(added.amountCents)}, ${added.date}`);
      return 0;
    }

    const found = filterExpenses(all, command.filter);
    if (found.length === 0) {
      env.print("Витрат не знайдено.");
      return 0;
    }

    switch (command.name) {
      case "list": {
        const byDate = [...found].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
        env.print(formatExpenses(byDate));
        break;
      }
      case "total":
        env.print(`Загальна сума: ${formatMoney(totalCents(found))} (витрат: ${found.length})`);
        break;
      case "summary":
        env.print(formatSummary(totalsByCategory(found)));
        env.print(`Разом: ${formatMoney(totalCents(found))}`);
        break;
    }
    return 0;
  } catch (error) {
    if (error instanceof UsageError || error instanceof StorageError) {
      env.printError(`Помилка: ${error.message}`);
      return error instanceof UsageError ? 2 : 1;
    }
    throw error;
  }
}
