import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseCommand, UsageError } from "../src/args.js";

const TODAY = "2026-12-27";
const parse = (...argv: string[]) => parseCommand(argv, TODAY);
const add = (...rest: string[]) => parse("add", "--category", "їжа", "--description", "Обід", ...rest);
const fails = (pattern: RegExp, action: () => unknown): void => {
  assert.throws(action, (error) => error instanceof UsageError && pattern.test(error.message));
};

describe("parseCommand: add", () => {
  it("підставляє сьогоднішню дату", () => {
    assert.deepEqual(add("--amount", "120.50"), {
      name: "add",
      expense: { amountCents: 12_050, category: "їжа", description: "Обід", date: TODAY },
    });
  });
  for (const [input, cents] of [["120,50", 12_050], ["120.5", 12_050], ["7", 700], ["0.01", 1], ["1.15", 115]] as const) {
    it(`сума ${input} — це ${cents} копійок`, () => {
      const command = add("--amount", input);
      assert.equal(command.name === "add" && command.expense.amountCents, cents);
    });
  }
  for (const input of ["0", "0,00", "-5", "abc", "1.234", "1 000", "1e3", "99999999999999999"]) {
    it(`відхиляє суму «${input}»`, () => fails(/Неправильна сума/, () => add("--amount", input)));
  }
  it("вимагає обовʼязкові прапорці", () => {
    fails(/--category/, () => parse("add", "--amount", "5", "--description", "Обід"));
  });
});

describe("parseCommand: фільтри й помилки", () => {
  it("розбирає фільтри", () => {
    assert.deepEqual(parse("list", "--category", "їжа", "--from", "2026-12-01", "--to", "2026-12-01"), {
      name: "list",
      filter: { category: "їжа", from: "2026-12-01", to: "2026-12-01" },
    });
  });
  it("без команди показує довідку", () => {
    assert.deepEqual(parse(), { name: "help" });
    assert.deepEqual(parse("--help"), { name: "help" });
  });
  it("відхиляє неправильне введення зі зрозумілим поясненням", () => {
    fails(/Невідома команда «delete»/, () => parse("delete"));
    fails(/Невідомий прапорець --sum/, () => parse("list", "--sum", "5"));
    fails(/--category не вказано значення/, () => parse("list", "--category"));
    fails(/--category не вказано значення/, () => parse("list", "--category", "--date", TODAY));
    fails(/більше одного разу/, () => parse("list", "--date", TODAY, "--date", TODAY));
    fails(/Неправильна дата «2026-02-30»/, () => parse("list", "--date", "2026-02-30"));
    fails(/Неправильна дата «27.12.2026»/, () => parse("list", "--from", "27.12.2026"));
    fails(/пізніша за --to/, () => parse("list", "--from", "2026-12-31", "--to", "2026-12-01"));
  });
});
