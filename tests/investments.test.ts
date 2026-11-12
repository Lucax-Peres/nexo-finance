import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cdiPercentToAnnual,
  compareProducts,
  incomeTaxRate,
  inflationPlus,
  monthlyRate,
  products,
  requiredMonthly,
  savingsAnnual,
  simulate,
  taxedEquivalent,
} from "../lib/investments";
import { latestReading } from "../lib/market";

const close = (a: number, b: number, digits = 2) =>
  assert.ok(Math.abs(a - b) < 10 ** -digits, `${a} ≈ ${b}`);

test("tabela regressiva do IR por prazo", () => {
  assert.equal(incomeTaxRate(180), 0.225);
  assert.equal(incomeTaxRate(181), 0.2);
  assert.equal(incomeTaxRate(360), 0.2);
  assert.equal(incomeTaxRate(361), 0.175);
  assert.equal(incomeTaxRate(720), 0.175);
  assert.equal(incomeTaxRate(721), 0.15);
});

test("conversão de taxas", () => {
  close(monthlyRate(12.682503013196977) * 100, 1, 6);
  close(cdiPercentToAnnual(13.65, 100), 13.65, 6);
  assert.ok(cdiPercentToAnnual(13.65, 90) < 13.65 * 0.9 + 0.01);
  close(inflationPlus(5, 6), 11.3, 6);
  // Selic above 8.5%: 0.5% a month (+ TR). Below: 70% of the Selic.
  close(savingsAnnual(13.75), 6.16778, 4);
  close(savingsAnnual(8), 5.6, 6);
  assert.ok(savingsAnnual(13.75, 0.17) > savingsAnnual(13.75));
});

test("simulação com IR: um ano paga 17,5% sobre o ganho", () => {
  const r = simulate({
    initial: 100000,
    monthly: 0,
    months: 12,
    annualRate: 12.682503013196977,
    taxed: true,
  });
  assert.equal(r.invested, 100000);
  assert.equal(r.gross, 112683);
  assert.equal(r.tax, Math.round(12682.5 * 0.175));
  assert.equal(r.net, r.gross - r.tax);
  assert.equal(r.series.length, 13);
  assert.equal(r.series[12].value, r.gross);
  // Exempt: no tax.
  assert.equal(
    simulate({
      initial: 100000,
      monthly: 0,
      months: 12,
      annualRate: 10,
      taxed: false,
    }).tax,
    0,
  );
});

test("aportes mensais entram no começo de cada mês", () => {
  const r = simulate({
    initial: 0,
    monthly: 10000,
    months: 3,
    annualRate: 0,
    taxed: true,
  });
  assert.equal(r.invested, 30000);
  assert.equal(r.net, 30000);
  assert.deepEqual(
    r.series.map((p) => p.invested),
    [10000, 10000, 20000, 30000],
  );
});

test("quanto guardar por mês para chegar à meta", () => {
  const input = { initial: 0, months: 24, annualRate: 12, taxed: true };
  const monthly = requiredMonthly(1000000, input)!;
  assert.ok(simulate({ ...input, monthly }).net >= 1000000);
  assert.ok(simulate({ ...input, monthly: monthly - 1 }).net < 1000000);
  assert.equal(requiredMonthly(1000, { ...input, initial: 5000 }), 0);
});

test("comparação ordena pelo resultado líquido e equivalência isento × tributado", () => {
  const list = products(
    { cdi: 13.65, selic: 13.65, selicTarget: 13.75, ipca: 4.63, tr: 0.17 },
    { cdbPercent: 100, lciPercent: 90, realRate: 6.5 },
  );
  const ranked = compareProducts(list, {
    initial: 1000000,
    monthly: 0,
    months: 24,
  });
  assert.equal(ranked.length, 5);
  for (let i = 1; i < ranked.length; i++)
    assert.ok(ranked[i - 1].net >= ranked[i].net);
  assert.ok(ranked.find((p) => p.id === "lci")!.tax === 0);
  // 90% exempt over 2 years (15% tax after 720 days) ≈ 105.9% taxed.
  close(taxedEquivalent(90, 25), 90 / 0.85, 6);
});

test("leitura das séries do Banco Central: ordena por data e ignora valores vazios", () => {
  assert.deepEqual(
    latestReading([
      { data: "11/11/2026", valor: "13.65" },
      { data: "10/11/2026", valor: "13.60" },
      { data: "12/11/2026", valor: "" },
    ]),
    { value: 13.65, date: "2026-11-11" },
  );
  assert.equal(latestReading({ erro: "x" }), null);
  assert.equal(latestReading([]), null);
});
