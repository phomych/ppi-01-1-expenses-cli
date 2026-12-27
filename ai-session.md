# Сесії роботи з ШІ

Промпти й відповіді скопійовано без змін. Код із сесій 1–3 лежить у першому коміті, тому різницю з кінцевим кодом видно в історії Git.

| № | Інструмент | Завдання | Результат |
|---|---|---|---|
| 1 | Claude Sonnet 5.6, окрема сесія | Структура проєкту, типи, збереження | `src/types.ts`, `src/storage.ts` |
| 2 | Claude Sonnet 5.6, окрема сесія | Розбір аргументів | `src/args.ts` |
| 3 | Claude Sonnet 5.6, окрема сесія | Функції агрегації | `src/aggregate.ts` |
| 4 | Claude Code (агент, Opus 5.6) | Зведення модулів, вивід, тести | `src/app.ts`, `src/format.ts`, `src/index.ts`, `tests/` |
| 5 | ChatGPT | Перевірка готового коду | Суворіша перевірка даних у `src/storage.ts` |

Промпти 1–3 і 5 побудовано за схемою з лекції 1: роль, контекст, завдання, вимоги, обмеження, формат відповіді.

## Сесія 1. Структура проєкту, типи й збереження

### Промпт

~~~~text
[РОЛЬ] Ти досвідчений Node.js/TypeScript розробник.

[КОНТЕКСТ] Роблю навчальний CLI-інструмент для обліку особистих витрат. Дані зберігаються в JSON-файлі, користувач один, база даних не потрібна.

[ЗАВДАННЯ] Запропонуй базову структуру проєкту: які файли створити в src/, за що відповідає кожен, і які типи даних потрібні.

[ВИМОГИ]
- додавання витрати з категорією, сумою та описом;
- перегляд витрат за категорією або датою;
- загальна сума та суми за категоріями;
- збереження в JSON-файл;
- фільтрація за діапазоном дат.

[ОБМЕЖЕННЯ]
- TypeScript у режимі strict, Node.js 20+, без зовнішніх бібліотек у production;
- обчислення відокремлені від роботи з файлом і від виводу, щоб їх можна було тестувати.

[ФОРМАТ ВІДПОВІДІ] Дерево файлів, далі код типів (src/types.ts) і код збереження (src/storage.ts), далі 3–5 речень про ключові рішення.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
## Структура проєкту

```
expense-cli/
├── package.json        # "type": "module", у devDependencies лише typescript і @types/node
├── tsconfig.json       # strict, module: nodenext, rootDir: ".", outDir: dist, types: ["node"]
├── src/
│   ├── index.ts        # точка входу: викликає потрібну команду, обробляє помилки
│   ├── args.ts         # розбір і перевірка аргументів (node:util parseArgs)
│   ├── types.ts        # типи даних і перевірка формату дати
│   ├── storage.ts      # читання та запис JSON-файлу
│   ├── expenses.ts     # чисті функції: додавання, фільтр за категорією й діапазоном дат
│   ├── summary.ts      # чисті функції: загальна сума і суми за категоріями
│   └── format.ts       # перетворення даних на рядки для консолі
└── tests/
    ├── expenses.test.ts  # node:test
    └── summary.test.ts
```

## `src/types.ts`

```ts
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
```

## `src/storage.ts`

```ts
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
```

## Ключові рішення

Суми зберігаються цілими копійками, щоб уникнути похибок на кшталт `0.1 + 0.2`, а в гривні перетворюються лише під час введення та виведення. Дати у форматі `YYYY-MM-DD` можна порівнювати як рядки, тому фільтр за діапазоном простий і не залежить від часових поясів, а перегляд за один день — це `from = to`. `expenses.ts` і `summary.ts` отримують масиви й повертають результат без побічних ефектів, тож тестуються без файлів і консолі. Запис через тимчасовий файл із перейменуванням зменшує ризик зіпсувати дані при збої, а пошкоджений файл викликає помилку замість тихої заміни порожнім списком. Тести компілюються разом із кодом (`tsc && node --test`), бо Node.js 20 не запускає TypeScript напряму.
~~~~

### Прийнято

- Суми в цілих копійках: `0.1 + 0.2` не дає похибки.
- Дати рядком РРРР-ММ-ДД: їх можна порівнювати як текст, часовий пояс не впливає.
- Запис через тимчасовий файл із перейменуванням: збій під час запису не псує старі дані.
- Пошкоджений файл дає помилку, а не порожній список.
- Запуск тестів через `tsc && node --test`, без додаткових бібліотек.

### Змінено

| Що | Чому |
|---|---|
| `amountKopiykas` → `amountCents`, `id` з рядка став числом | У промптах 2 і 3 було вказано `amountCents` і числовий `id`, тому код разом не компілювався |
| До фільтра додано `date` | За завданням потрібен перегляд за датою, а ШІ пропонував `from = to` |
| До підсумку категорії додано `count`, тип `Summary` прибрано | Кількість витрат потрібна в таблиці, а `Summary` ніде не використовувався |
| `expenses.ts` і `summary.ts` об'єднано в `aggregate.ts` | Три короткі функції зручніше тримати разом |

## Сесія 2. Розбір аргументів командного рядка

### Промпт

~~~~text
[РОЛЬ] Ти досвідчений Node.js/TypeScript розробник.

[КОНТЕКСТ] CLI-інструмент для обліку витрат. Команди:
  add --amount 120.50 --category їжа --description "Обід" [--date 2026-12-27]
  list [--category їжа] [--date 2026-12-27] [--from 2026-12-01] [--to 2026-12-31]
  total [ті самі фільтри]
  summary [ті самі фільтри]

[ЗАВДАННЯ] Напиши модуль src/args.ts з функцією parseCommand(argv: string[], today: string): Command, яка розбирає аргументи командного рядка.

[ВИМОГИ]
- Command — discriminated union за полем name;
- сума зберігається цілим числом копійок, поле amountCents;
- дата у форматі РРРР-ММ-ДД, за замовчуванням today;
- зрозуміла українська помилка для: невідомої команди, невідомого прапорця, прапорця без значення, відсутнього обов'язкового поля, неправильної суми, неправильної дати, from пізніше за to.

[ОБМЕЖЕННЯ] TypeScript strict, Node.js 20+, без зовнішніх бібліотек.

[ФОРМАТ ВІДПОВІДІ] Повний код файлу, далі короткий перелік рішень, які варто перевірити.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
**`src/args.ts`**

```ts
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
```

Код я не компілював і не запускав.

**Рішення, які варто перевірити**

1. **`today` за замовчуванням** діє лише для `add`. У `list`, `total` і `summary` без фільтра дати враховуються всі записи.
2. **Сума:** `0`, від'ємні значення, `120,50` і `1.234` відхиляються. Якщо користувачі вводитимуть кому, її можна дозволити.
3. **`--date` разом із `--from`/`--to`** дозволено. Логічно застосовувати всі фільтри одночасно, але можна зробити це помилкою.
4. **Повтор прапорця** є помилкою, а не перезаписом попереднього значення.
5. **Значення** обрізаються від пробілів по краях і не можуть починатися з `--`. Синтаксис `--flag=value` не підтримується.
6. **Категорії** зберігаються як введені, тому `Їжа` та `їжа` будуть різними, якщо фільтрація не ігноруватиме регістр.
7. **Виклик:** передавайте `process.argv.slice(2)`. `today` формуйте з локальної дати, бо `toISOString()` дає дату за UTC, і в Україні одразу після півночі це буде вчорашній день.
~~~~

### Прийнято

- Тип `Command` як об'єднання за полем `name`: компілятор знає, які поля є в кожної команди.
- Перетворення суми на копійки з рядка, без множення дробових чисел.
- Повтор прапорця є помилкою, а не тихою заміною значення.
- Українські повідомлення про помилки з назвою прапорця та прикладом.

### Змінено

| Що | Чому |
|---|---|
| Дозволено кому: `120,50` | В Україні суми пишуть через кому. ШІ сам позначив це як рішення для перевірки |
| Власну перевірку дати замінено на `isIsoDate` із `types.ts` | Та сама перевірка вже була в коді з сесії 1 |
| Додано команду `help`, запуск без команди показує довідку | ШІ повертав помилку, і новий користувач не бачив прикладів |
| Поля витрати зібрано в `expense: NewExpense` | Не треба вдруге описувати ті самі поля |

Попередження ШІ про `toISOString()` (в Україні після півночі буде вчорашня дата) враховано: `src/index.ts` бере дату за місцевим часом.

## Сесія 3. Функції агрегації

### Промпт

~~~~text
[РОЛЬ] Ти досвідчений TypeScript розробник, який пише чисті функції.

[КОНТЕКСТ] Облік витрат. Тип даних:
interface Expense { id: number; date: string /* РРРР-ММ-ДД */; category: string; amountCents: number; description: string }

[ЗАВДАННЯ] Напиши модуль src/aggregate.ts з функціями:
1. filterExpenses(expenses, filter) — фільтр за category, date, from, to; межі діапазону включні;
2. totalCents(expenses) — загальна сума;
3. totalsByCategory(expenses) — суми й кількість за категоріями, від найбільшої суми до найменшої.

[ВИМОГИ]
- категорії порівнюються без урахування регістру та пробілів по краях («Їжа» і « їжа» — одна категорія);
- вхідний масив не змінюється;
- порожній масив — нормальний вхід.

[ОБМЕЖЕННЯ] TypeScript strict, без зовнішніх бібліотек, суми лише в копійках.

[ФОРМАТ ВІДПОВІДІ] Повний код файлу, далі перелік граничних випадків, які варто покрити тестами.
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
### `src/aggregate.ts`

```ts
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
```

Код я не компілював і не запускав.

### Граничні випадки для тестів

**`filterExpenses`**
- Порожній масив дає `[]`.
- Порожній фільтр `{}` повертає всі елементи в новому масиві (не те саме посилання).
- Дата, що дорівнює `from` або `to`, потрапляє в результат; сусідні дні за межами не потрапляють.
- `from === to` вибирає рівно один день.
- `from > to` дає `[]`.
- Задано лише `from` або лише `to`.
- `date` поза діапазоном `from`–`to` дає `[]`.
- Фільтр `" ЇЖА "` знаходить `"Їжа"` та `" їжа"`.
- Невідома категорія дає `[]`.
- Переходи між місяцями й роками: `2026-12-31` і `2027-01-01`.

**`totalCents`**
- Порожній масив дає `0`.
- Одна витрата.
- Нульова та від'ємна суми (наприклад, повернення коштів).

**`totalsByCategory`**
- Порожній масив дає `[]`.
- `"Їжа"`, `" їжа"`, `"ЇЖА "` утворюють одну групу з `count: 3`.
- Назва групи береться з першого входження, тому залежить від порядку вхідних даних.
- Складена й звичайна форми `"ї"` потрапляють в одну групу.
- Однакові суми сортуються за українською абеткою.
- Пробіли всередині назви значущі: `"їжа поза домом"` і `"їжа  поза домом"` є різними категоріями.

**Незмінність входу**
- Усі три функції працюють із замороженим (`Object.freeze`) масивом та об'єктами.
- `filterExpenses` повертає ті самі об'єкти, а не копії. Зміна об'єкта в результаті змінить і вихідні дані.

### Припущення, які варто перевірити
- **Дані вже перевірені.** Модуль не відхиляє дати на кшталт `2026-1-5` чи `2026-02-30`, дробові копійки або `NaN`. Таку валідацію краще робити там, де дані вводяться.
- **Порожній рядок у фільтрі є значенням.** `{ to: "" }` дасть `[]`, а `{ category: "" }` знайде лише витрати без категорії. Якщо форма надсилає порожні поля як `""`, перетворюйте їх на `undefined` перед викликом.
- **Суми точні** лише в межах `Number.MAX_SAFE_INTEGER` копійок, чого для обліку витрат достатньо.
~~~~

### Прийнято

- Усі три функції без зміни логіки.
- Порівняння категорій без регістру, пробілів по краях і різниці в кодуванні літер «ї» та «й».
- Сортування за сумою, а за однакових сум за українською абеткою.
- Перелік граничних випадків: за ним складено `tests/aggregate.test.ts`.

### Змінено

| Що | Чому |
|---|---|
| Прибрано власні типи `Expense`, `ExpenseFilter`, `CategoryTotal` | Вони розходилися з типами із сесії 1. Тепер типи описано один раз у `types.ts` |
| Додано короткі коментарі до функцій | У відповіді пояснення мала лише одна з них |

## Сесія 4. Зведення модулів, вивід і тести

**Запит:** «мені потрібно робити ці практичні роботи, нехай буде варіант 1, починай з 1 практичної». Умову роботи агент прочитав із файлу викладача.

Перша спроба поєднати модулі не скомпілювалася:

~~~~text
Property 'amountCents' is missing in type '…/src/types".Expense' but required in type '…/src/aggregate".Expense'.
~~~~

Агент звів код до одного типу `Expense`, написав `app.ts`, `format.ts`, `index.ts` і тести. Усі зміни в коді сесій 1–3 перелічено в таблицях вище.

## Сесія 5. Перевірка коду іншим ШІ

### Промпт

~~~~text
[РОЛЬ] Ти досвідчений TypeScript розробник, який проводить code review.

[КОНТЕКСТ] Навчальна CLI-програма для обліку особистих витрат на Node.js 22, один користувач, дані в JSON-файлі, без сторонніх бібліотек. Код частково написав інший ШІ.

[ЗАВДАННЯ] Знайди помилки й слабкі місця в коді нижче.

[ВИМОГИ]
- не більше ніж 6 зауважень, від найважливішого;
- для кожного: файл, у чому проблема, приклад команди або даних, на яких вона проявляється, і як виправити;
- якщо проблема лише теоретична, так і напиши.

[ОБМЕЖЕННЯ] Не переписуй код повністю. Не пропонуй базу даних чи сторонні бібліотеки.

[ФОРМАТ ВІДПОВІДІ] Нумерований список українською.

Файл src/types.ts
~~~ts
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
~~~

Файл src/args.ts
~~~ts
import { isIsoDate, type ExpenseFilter, type NewExpense } from "./types.js";

export type Command =
  | { name: "help" }
  | { name: "add"; expense: NewExpense }
  | { name: "list"; filter: ExpenseFilter }
  | { name: "total"; filter: ExpenseFilter }
  | { name: "summary"; filter: ExpenseFilter };

/** Помилка введення користувача: її повідомлення можна показувати без stack trace. */
export class UsageError extends Error {
  override name = "UsageError";
}

type CommandName = Command["name"];

const COMMAND_NAMES: readonly CommandName[] = ["add", "list", "total", "summary", "help"];

const FILTER_FLAGS: readonly string[] = ["category", "date", "from", "to"];

const ALLOWED_FLAGS: Record<CommandName, readonly string[]> = {
  add: ["amount", "category", "description", "date"],
  list: FILTER_FLAGS,
  total: FILTER_FLAGS,
  summary: FILTER_FLAGS,
  help: [],
};

/**
 * Розбирає аргументи командного рядка.
 * @param argv аргументи без шляху до node і скрипта
 * @param today дата за замовчуванням для add, РРРР-ММ-ДД
 * @throws {UsageError} якщо команду введено неправильно
 */
export function parseCommand(argv: string[], today: string): Command {
  const [name, ...rest] = argv;
  const available = COMMAND_NAMES.join(", ");

  if (name === undefined || name === "--help" || name === "-h") {
    return { name: "help" };
  }
  if (!isCommandName(name)) {
    throw new UsageError(`Невідома команда «${name}». Доступні команди: ${available}.`);
  }

  const flags = parseFlags(name, rest);

  if (name === "help") return { name };
  if (name === "add") {
    return {
      name,
      expense: {
        amountCents: parseAmount(requireFlag(flags, "amount")),
        category: requireFlag(flags, "category"),
        description: requireFlag(flags, "description"),
        date: parseDate(flags.get("date") ?? today, "date"),
      },
    };
  }

  return { name, filter: parseFilter(flags) };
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

/** Перетворює «120.50» або «120,50» на копійки без множення дробових чисел. */
function parseAmount(value: string): number {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value);

  if (match) {
    const [, hryvnias = "", kopiikas = ""] = match;
    const cents = Number(hryvnias) * 100 + Number(kopiikas.padEnd(2, "0"));
    if (Number.isSafeInteger(cents) && cents > 0) {
      return cents;
    }
  }

  throw new UsageError(
    `Неправильна сума «${value}». Вкажіть додатне число, не більше ніж два знаки після коми, наприклад 120.50.`,
  );
}

function parseDate(value: string, flag: string): string {
  if (isIsoDate(value)) return value;

  throw new UsageError(
    `Неправильна дата «${value}» у --${flag}. Потрібна дата, яка є в календарі, у форматі РРРР-ММ-ДД.`,
  );
}

function parseFilter(flags: ReadonlyMap<string, string>): ExpenseFilter {
  const filter: ExpenseFilter = {};

  const category = flags.get("category");
  if (category !== undefined) {
    filter.category = category;
  }

  for (const key of ["date", "from", "to"] as const) {
    const value = flags.get(key);
    if (value !== undefined) {
      filter[key] = parseDate(value, key);
    }
  }

  const { from, to } = filter;
  // Формат РРРР-ММ-ДД дозволяє порівнювати дати як рядки.
  if (from !== undefined && to !== undefined && from > to) {
    throw new UsageError(`Дата --from (${from}) пізніша за --to (${to}).`);
  }

  return filter;
}
~~~

Файл src/aggregate.ts
~~~ts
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
~~~

Файл src/storage.ts
~~~ts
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
    typeof value.date === "string" &&
    isIsoDate(value.date) &&
    typeof value.category === "string" &&
    typeof value.amountCents === "number" &&
    Number.isSafeInteger(value.amountCents) &&
    value.amountCents > 0 &&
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
~~~

Файл src/app.ts
~~~ts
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
~~~
~~~~

### Відповідь ШІ (без змін)

~~~~markdown
Провів code review усіх п'яти файлів. Загалом структура програми досить хороша: код розділений за відповідальністю, використовуються TypeScript-типи, є перевірка вхідних даних, обробка помилок і тимчасовий файл для безпечнішого збереження.

Однак я знайшов **6 зауважень**, серед яких є одна критична помилка, що може повністю перешкодити запуску програми.

## **Результати Code Review**

### **1. Критична помилка регулярного виразу для перевірки суми**



Критично

&#x20;src/args.ts · parseAmount()



**Проблема:**

У функції `parseAmount()` неправильно записаний регулярний вираз:

```typescript
const match = /^(\d+)(?:[.,]\(\d{1,2}))?$/.exec(value);
```

У ньому неправильно екрановані дужки. Через зайву закривальну дужку регулярний вираз некоректний, що може спричинити синтаксичну помилку під час завантаження модуля.

Крім того, у виразі відсутня друга група захоплення, хоча нижче код намагається отримати її через деструктуризацію.

**Приклад прояву:**

```bash
node dist/index.js add --amount 120.50 --category їжа --description "Обід"
```

Програма може взагалі не запуститися.

**Як виправити:**

Замінити регулярний вираз на:

```typescript
const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value);
```

Тоді правильно оброблятимуться обидва варіанти:

- `120.50` → 12050 копійок;
- `120,5` → 12050 копійок;
- `120` → 12000 копійок.

### **2. Недостатня перевірка цілісності даних у JSON-файлі**



Високий пріоритет

&#x20;src/storage.ts · isExpense() та isExpenseFile()



**Проблема:**

Функція `isExpense()` перевіряє типи полів і те, що `id` є безпечним цілим числом, але не перевіряє, чи є ідентифікатор додатним та унікальним.

Також не перевіряється, чи не є категорія порожнім рядком.

Це означає, що програма може прийняти некоректні дані з JSON-файлу.

**Приклад даних:**

```json
{
  "version": 1,
  "expenses": [
    {
      "id": -5,
      "date": "2026-12-27",
      "category": "",
      "amountCents": 15000,
      "description": "Обід"
    },
    {
      "id": -5,
      "date": "2026-12-27",
      "category": "Їжа",
      "amountCents": 20000,
      "description": "Вечеря"
    }
  ]
}
```

Такий файл пройде наявну перевірку, хоча містить два однакові від'ємні ідентифікатори та порожню категорію.

**Як виправити:**

Додати перевірки:

- `id` має бути додатним безпечним цілим числом;
- ідентифікатори витрат мають бути унікальними;
- категорія після `trim()` не повинна бути порожньою;
- бажано також перевіряти непорожній опис.

Перевірку унікальності ID варто реалізувати на рівні `isExpenseFile()`.

### **3. Відсутня перевірка переповнення під час обчислення загальної суми**



Середній пріоритет

&#x20;src/aggregate.ts · totalCents()



**Проблема:**

Функція `totalCents()` додає суми витрат звичайним арифметичним додаванням:

```typescript
return expenses.reduce((sum, expense) => sum + expense.amountCents, 0);
```

У JavaScript тип `number` не гарантує точного представлення всіх цілих чисел.

Хоча окрема сума перевіряється через `Number.isSafeInteger()`, загальна сума декількох витрат може перевищити `Number.MAX_SAFE_INTEGER`.

**Приклад даних:**

```typescript
const expenses = [
  { id: 1, date: "2026-12-27", category: "Їжа",
    amountCents: Number.MAX_SAFE_INTEGER, description: "Перша" },
  { id: 2, date: "2026-12-27", category: "Їжа",
    amountCents: 100, description: "Друга" }
];
```

У результаті загальна сума вже не буде точною.

**Як виправити:**

Перед додаванням перевіряти, чи не перевищить результат `Number.MAX_SAFE_INTEGER`. Якщо перевищить — повідомляти про помилку.

Таку саму перевірку варто передбачити у `totalsByCategory()`.

*Примітка: для звичайних особистих витрат ця ситуація малоймовірна, але технічно можлива.*

### **4. Можливе перевищення допустимого значення ідентифікатора**



Середній пріоритет

&#x20;src/app.ts · run()



**Проблема:**

Новий ID визначається таким чином:

```typescript
const id = all.reduce((max, expense) => Math.max(max, expense.id), 0) + 1;
```

Якщо найбільший ID уже дорівнює `Number.MAX_SAFE_INTEGER`, додавання одиниці призведе до втрати точності.

У результаті програма може зберегти некоректний ідентифікатор, який наступного разу не пройде перевірку `isExpense()`.

**Приклад даних:**

```json
{
  "id": 9007199254740991,
  "date": "2026-12-27",
  "category": "Їжа",
  "amountCents": 10000,
  "description": "Обід"
}
```

Після додавання нової витрати ID перевищить безпечну межу.

**Як виправити:**

Перед створенням нової витрати перевіряти:

```typescript
if (!Number.isSafeInteger(id) || id <= 0) {
  throw new StorageError("Неможливо створити новий ID.");
}
```

Це не дозволить зберегти некоректний ідентифікатор.

*Примітка: для навчальної програми це практично малоймовірна ситуація, але перевірка захистить від некоректних даних.*

### **5. Використання одного фіксованого тимчасового файлу може спричинити конфлікт запису**



Середній пріоритет

&#x20;src/storage.ts · saveExpenses()



**Проблема:**

Для тимчасового збереження завжди використовується однакова назва:

```typescript
const tempPath = `${filePath}.tmp`;
```

Якщо користувач випадково запустить дві команди додавання витрат одночасно, обидва процеси спробують записати дані в один тимчасовий файл.

Це може призвести до конфлікту запису, помилки перейменування або втрати однієї з витрат.

**Приклад прояву:**

Два одночасні запуски:

```bash
node dist/index.js add --amount 100 --category їжа --description "Обід"
```

```bash
node dist/index.js add --amount 200 --category транспорт --description "Таксі"
```

Обидва процеси можуть прочитати початковий файл і незалежно записати власні результати.

**Як виправити:**

Використовувати унікальні імена тимчасових файлів для кожного процесу, наприклад із залученням `process.pid`.

Також можна передбачити обробку конфліктів під час збереження.

*Примітка: проблема проявляється лише за одночасного запуску кількох екземплярів програми. За звичайного послідовного використання вона не виникає.*

### **6. Не перевіряється коректність дати за замовчуванням**



Низький пріоритет

&#x20;src/args.ts · parseCommand()



**Проблема:**

Функція `parseCommand()` приймає параметр `today`, який використовується як дата за замовчуванням для команди `add`.

Хоча дата, передана через `--date`, перевіряється функцією `parseDate()`, сама змінна `today` може містити некоректне значення.

**Приклад прояву:**

```typescript
parseCommand(
  ["add", "--amount", "120", "--category", "їжа", "--description", "Обід"],
  "2026-02-30"
);
```

Якщо дату за замовчуванням отримано неправильно, програма повідомить про помилку лише під час виконання команди додавання.

**Як виправити:**

Перевіряти `today` через `isIsoDate()` перед використанням як дати за замовчуванням.

Це дозволить виявляти помилки конфігурації середовища раніше.

## **Загальний висновок Code Review**

| № | Файл               | Пріоритет |
| - | ------------------ | --------- |
| 1 | `src/args.ts`      | Критичний |
| 2 | `src/storage.ts`   | Високий   |
| 3 | `src/aggregate.ts` | Середній  |
| 4 | `src/app.ts`       | Середній  |
| 5 | `src/storage.ts`   | Середній  |
| 6 | `src/args.ts`      | Низький   |

**Моя рекомендація:** насамперед виправити перше зауваження, оскільки воно може заблокувати запуск програми. Далі варто посилити перевірку JSON-файлу, а потім додати захист від переповнення чисел та ідентифікаторів.

Загалом архітектура програми вдала для навчального CLI-проєкту. Немає необхідності переписувати її повністю або використовувати сторонні бібліотеки. Достатньо внести точкові виправлення.
~~~~

### Перевірка зауважень

Кожне зауваження перевірено запуском програми на прикладі з відповіді або схожому.

| № | Зауваження | Що показала перевірка | Рішення |
|---|---|---|---|
| 1 | Неправильний регулярний вираз, програма не запуститься | Такого виразу в коді немає. У файлі із запитом і в `args.ts` стоїть саме той вираз, який ChatGPT радить як виправлення. `120.50` і `120,5` дають 12050 копійок | Відхилено: помилки не існує |
| 2 | Файл із від'ємними чи однаковими `id` і порожньою категорією проходить перевірку | Так, програма прийняла файл із прикладу | Прийнято. `id` має бути додатним і унікальним, категорія й опис непорожніми |
| 3 | Загальна сума може втратити точність | Так, але лише після 90 трильйонів гривень | Відхилено: для особистих витрат неможливо |
| 4 | Новий `id` може вийти за безпечну межу | Так. Витрата додається, але потім файл не відкривається взагалі | Прийнято в іншому вигляді: перед записом програма перевіряє всі дані й не псує файл |
| 5 | Дві команди одночасно можуть загубити витрату, порада: додати `process.pid` до назви тимчасового файлу | Проблема є: витрата загубилася у 24 з 60 одночасних запусків. З порадою ChatGPT губиться у 23 з 60, бо обидві команди все одно читають старий список | Пораду відхилено. Обмеження описано в README |
| 6 | Дата за замовчуванням не перевіряється | Перевіряється: `parseDate` отримує і введену дату, і `today`. Для `2026-02-30` з прикладу програма дає помилку | Відхилено: перевірка вже є |

Для зауважень 2 і 4 спершу написано п'ять тестів, які не проходили, а після виправлення пройшли.
