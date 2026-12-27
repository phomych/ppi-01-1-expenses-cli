export interface Filters {
  category?: string;
  date?: string;
  from?: string;
  to?: string;
}

export type Command =
  | {
      name: "add";
      amountCents: number;
      category: string;
      description: string;
      date: string;
    }
  | { name: "list"; filters: Filters }
  | { name: "total"; filters: Filters }
  | { name: "summary"; filters: Filters };

/** Помилка введення користувача: її повідомлення можна показувати без stack trace. */
export class UsageError extends Error {
  override name = "UsageError";
}

type CommandName = Command["name"];

const COMMAND_NAMES: readonly CommandName[] = ["add", "list", "total", "summary"];

const FILTER_FLAGS: readonly string[] = ["category", "date", "from", "to"];

const ALLOWED_FLAGS: Record<CommandName, readonly string[]> = {
  add: ["amount", "category", "description", "date"],
  list: FILTER_FLAGS,
  total: FILTER_FLAGS,
  summary: FILTER_FLAGS,
};

export function parseCommand(argv: string[], today: string): Command {
  const [name, ...rest] = argv;
  const available = COMMAND_NAMES.join(", ");

  if (name === undefined) {
    throw new UsageError(`Не вказано команду. Доступні команди: ${available}.`);
  }
  if (!isCommandName(name)) {
    throw new UsageError(`Невідома команда «${name}». Доступні команди: ${available}.`);
  }

  const flags = parseFlags(name, rest);

  if (name === "add") {
    return {
      name,
      amountCents: parseAmount(requireFlag(flags, "amount")),
      category: requireFlag(flags, "category"),
      description: requireFlag(flags, "description"),
      date: parseDate(flags.get("date") ?? today, "date"),
    };
  }

  return { name, filters: parseFilters(flags) };
}

function isCommandName(value: string): value is CommandName {
  return (COMMAND_NAMES as readonly string[]).includes(value);
}

function parseFlags(command: CommandName, tokens: readonly string[]): Map<string, string> {
  const allowed = ALLOWED_FLAGS[command];
  const flags = new Map<string, string>();

  for (let i = 0; i < tokens.length; i += 2) {
    const token = tokens[i] ?? "";

    if (!token.startsWith("--")) {
      throw new UsageError(
        `Несподіваний аргумент «${token}». Якщо значення містить пробіли, візьміть його в лапки.`,
      );
    }

    const flag = token.slice(2);
    if (!allowed.includes(flag)) {
      const list = allowed.map((item) => `--${item}`).join(", ");
      throw new UsageError(
        `Невідомий прапорець ${token} для команди «${command}». Дозволені прапорці: ${list}.`,
      );
    }
    if (flags.has(flag)) {
      throw new UsageError(`Прапорець ${token} вказано більше одного разу.`);
    }

    const value = tokens[i + 1]?.trim();
    if (value === undefined || value === "" || value.startsWith("--")) {
      throw new UsageError(`Для прапорця ${token} не вказано значення.`);
    }
    flags.set(flag, value);
  }

  return flags;
}

function requireFlag(flags: ReadonlyMap<string, string>, flag: string): string {
  const value = flags.get(flag);
  if (value === undefined) {
    throw new UsageError(`Не вказано обов’язковий прапорець --${flag}.`);
  }
  return value;
}

/** Перетворює рядок на копійки без множення дробових чисел. */
function parseAmount(value: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value);

  if (match) {
    const [, hryvnias = "", kopiikas = ""] = match;
    const cents = Number(hryvnias) * 100 + Number(kopiikas.padEnd(2, "0"));
    if (Number.isSafeInteger(cents) && cents > 0) {
      return cents;
    }
  }

  throw new UsageError(
    `Неправильна сума «${value}». Вкажіть додатне число з крапкою і не більше ніж двома знаками після неї, наприклад 120.50.`,
  );
}

function parseDate(value: string, flag: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(`${value}T00:00:00Z`);
    // Порівняння з вихідним рядком відсіює дати на кшталт 2026-02-30.
    if (!Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)) {
      return value;
    }
  }

  throw new UsageError(
    `Неправильна дата «${value}» у --${flag}. Потрібна наявна дата у форматі РРРР-ММ-ДД.`,
  );
}

function parseFilters(flags: ReadonlyMap<string, string>): Filters {
  const filters: Filters = {};

  const category = flags.get("category");
  if (category !== undefined) {
    filters.category = category;
  }

  for (const key of ["date", "from", "to"] as const) {
    const value = flags.get(key);
    if (value !== undefined) {
      filters[key] = parseDate(value, key);
    }
  }

  const { from, to } = filters;
  // Формат РРРР-ММ-ДД дозволяє порівнювати дати як рядки.
  if (from !== undefined && to !== undefined && from > to) {
    throw new UsageError(`Дата --from (${from}) пізніша за --to (${to}).`);
  }

  return filters;
}
