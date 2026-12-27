#!/usr/bin/env node
import { run } from "./app.js";

/** Сьогоднішня дата за місцевим часом: toISOString() після півночі дав би вчорашню. */
function localToday(now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

process.exitCode = await run(process.argv.slice(2), {
  file: process.env["EXPENSES_FILE"] ?? "expenses.json",
  today: localToday(),
  print: (text) => console.log(text),
  printError: (text) => console.error(text),
});
