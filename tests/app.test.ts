import assert from "node:assert/strict";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { run } from "../src/app.js";

let dir: string;
let file: string;
let output: string[];
let errors: string[];

const cli = (...argv: string[]): Promise<number> =>
  run(argv, { file, today: "2026-12-27", print: (t) => output.push(t), printError: (t) => errors.push(t) });

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "expenses-"));
  file = join(dir, "data", "expenses.json");
  output = [];
  errors = [];
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe("програма цілком", () => {
  it("додає витрати, зберігає їх у файл і показує після нового запуску", async () => {
    assert.equal(await cli("add", "--amount", "120.50", "--category", "їжа", "--description", "Обід"), 0);
    assert.equal(await cli("add", "--amount", "1840,05", "--category", "Їжа", "--description", "Продукти", "--date", "2026-12-20"), 0);

    const saved = JSON.parse(await readFile(file, "utf8"));
    assert.deepEqual(saved.expenses.map((e: { id: number; amountCents: number }) => [e.id, e.amountCents]), [[1, 12_050], [2, 184_005]]);
    assert.deepEqual(await readdir(join(dir, "data")), ["expenses.json"]);

    output = [];
    await cli("list");
    assert.ok((output[0] ?? "").indexOf("Продукти") < (output[0] ?? "").indexOf("Обід"), "рядки йдуть за датою");
    await cli("total", "--category", "ЇЖА");
    assert.equal(output[1], "Загальна сума: 1 960,55 грн (витрат: 2)");
    await cli("summary", "--date", "2026-12-27");
    assert.match(output[2] ?? "", /їжа\s+1\s+120,50 грн/);
  });

  it("на порожніх даних повідомляє, що витрат немає", async () => {
    assert.equal(await cli("list"), 0);
    assert.deepEqual(output, ["Витрат не знайдено."]);
  });

  it("помилка введення: код 2, файл не створюється", async () => {
    assert.equal(await cli("add", "--amount", "нуль", "--category", "їжа", "--description", "Обід"), 2);
    assert.match(errors[0] ?? "", /^Помилка: Неправильна сума/);
    assert.deepEqual(await readdir(dir), []);
  });

  it("пошкоджений файл: код 1, вміст не перезаписується", async () => {
    file = join(dir, "broken.json");
    await writeFile(file, "{ це не JSON");
    assert.equal(await cli("add", "--amount", "5", "--category", "їжа", "--description", "Обід"), 1);
    assert.match(errors[0] ?? "", /некоректний JSON/);
    assert.equal(await readFile(file, "utf8"), "{ це не JSON");
  });

  it("файл з іншою структурою теж не чіпає", async () => {
    file = join(dir, "other.json");
    await writeFile(file, JSON.stringify({ version: 1, expenses: [{ id: "1", amountCents: 1.5 }] }));
    assert.equal(await cli("list"), 1);
    assert.match(errors[0] ?? "", /Неочікувана структура/);
  });

  // Зауваження 2 і 4 з перевірки ChatGPT, див. ai-session.md
  const stored = (changes: object) => ({
    id: 1, date: "2026-12-27", category: "їжа", amountCents: 100, description: "Обід", ...changes,
  });
  const invalidFiles: [name: string, expenses: object[]][] = [
    ["від'ємний id", [stored({ id: -5 })]],
    ["однакові id", [stored({}), stored({ category: "транспорт" })]],
    ["порожню категорію", [stored({ category: " " })]],
    ["порожній опис", [stored({ description: "" })]],
  ];
  for (const [name, expenses] of invalidFiles) {
    it(`не приймає файл, який має ${name}`, async () => {
      file = join(dir, "invalid.json");
      await writeFile(file, JSON.stringify({ version: 1, expenses }));
      assert.equal(await cli("list"), 1);
      assert.match(errors[0] ?? "", /Неочікувана структура/);
    });
  }

  it("не записує дані, які потім не зможе прочитати", async () => {
    file = join(dir, "max-id.json");
    const before = JSON.stringify({ version: 1, expenses: [stored({ id: Number.MAX_SAFE_INTEGER })] });
    await writeFile(file, before);
    assert.equal(await cli("add", "--amount", "5", "--category", "їжа", "--description", "Кава"), 1);
    assert.equal(await readFile(file, "utf8"), before);
  });
});
