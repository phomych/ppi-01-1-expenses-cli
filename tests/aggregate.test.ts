import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { filterExpenses, totalCents, totalsByCategory } from "../src/aggregate.js";
import type { Expense } from "../src/types.js";

const make = (id: number, date: string, category: string, amountCents: number): Expense =>
  Object.freeze({ id, date, category, amountCents, description: `витрата ${id}` });

const EXPENSES: readonly Expense[] = Object.freeze([
  make(1, "2026-11-30", "Їжа", 10_000),
  make(2, "2026-12-01", " їжа", 2_550),
  make(3, "2026-12-15", "Транспорт", 3_200),
  make(4, "2026-12-31", "ЇЖА ", 5_000),
  make(5, "2027-01-01", "Книги", 45_000),
]);
const ids = (expenses: readonly Expense[]): number[] => expenses.map((e) => e.id);

describe("filterExpenses", () => {
  it("без умов повертає всі витрати новим масивом", () => {
    const found = filterExpenses(EXPENSES, {});
    assert.deepEqual(ids(found), [1, 2, 3, 4, 5]);
    assert.notEqual(found, EXPENSES);
  });
  it("категорію порівнює без регістру та пробілів по краях", () => {
    assert.deepEqual(ids(filterExpenses(EXPENSES, { category: " їЖа " })), [1, 2, 4]);
  });
  it("межі діапазону включні, також на переході між місяцями й роками", () => {
    assert.deepEqual(ids(filterExpenses(EXPENSES, { from: "2026-12-01", to: "2026-12-31" })), [2, 3, 4]);
  });
  it("працює лише з однією межею", () => {
    assert.deepEqual(ids(filterExpenses(EXPENSES, { from: "2026-12-31" })), [4, 5]);
    assert.deepEqual(ids(filterExpenses(EXPENSES, { to: "2026-11-30" })), [1]);
  });
  it("поєднує умови через «і»", () => {
    assert.deepEqual(ids(filterExpenses(EXPENSES, { category: "їжа", date: "2026-12-31" })), [4]);
    assert.deepEqual(filterExpenses(EXPENSES, { category: "книги", date: "2026-12-31" }), []);
  });
});

describe("totalCents і totalsByCategory", () => {
  it("порожній список дає нуль і порожній підсумок", () => {
    assert.equal(totalCents([]), 0);
    assert.deepEqual(totalsByCategory([]), []);
  });
  it("0,10 + 0,20 грн — рівно 0,30 грн", () => {
    assert.equal(totalCents([make(1, "2026-12-01", "а", 10), make(2, "2026-12-01", "а", 20)]), 30);
  });
  it("обʼєднує різне написання категорії й сортує за сумою", () => {
    assert.deepEqual(totalsByCategory(EXPENSES), [
      { category: "Книги", totalCents: 45_000, count: 1 },
      { category: "Їжа", totalCents: 17_550, count: 3 },
      { category: "Транспорт", totalCents: 3_200, count: 1 },
    ]);
  });
  it("однакові суми впорядковує за українською абеткою", () => {
    const same = ["Їжа", "Одяг", "Ігри"].map((name, i) => make(i, "2026-12-01", name, 100));
    assert.deepEqual(totalsByCategory(same).map((t) => t.category), ["Ігри", "Їжа", "Одяг"]);
  });
});
