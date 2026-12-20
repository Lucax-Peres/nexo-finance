import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Stat, StatStrip } from "../components/stat";

test("Stat: rótulo, valor e meta, com os ganchos da página", () => {
  const html = renderToStaticMarkup(
    createElement(StatStrip, {
      label: "Resumo do mês",
      className: "calendar-summary",
      children: createElement(Stat, {
        className: "cal-stat expected",
        tone: "income",
        label: "A receber no mês",
        value: "R$ 850,00",
        valueClassName: "inflow",
        meta: "1 entrada prevista",
        icon: createElement("svg"),
      }),
    }),
  );
  assert.match(html, /^<section class="metric-strip calendar-summary" aria-label="Resumo do mês">/);
  assert.match(html, /<div class="metric metric-income cal-stat expected">/);
  assert.match(html, /<span class="metric-label"><span class="metric-icon" aria-hidden="true"><svg><\/svg><\/span>A receber no mês<\/span>/);
  assert.match(html, /<strong class="metric-value inflow">R\$ 850,00<\/strong>/);
  assert.match(html, /<small class="metric-meta">1 entrada prevista<\/small>/);
});

test("Stat: sem meta não deixa linha vazia; a faixa em div vira grupo", () => {
  const html = renderToStaticMarkup(
    createElement(StatStrip, {
      label: "Números",
      as: "div",
      children: createElement(Stat, { label: "Por ano", value: "R$ 1,00" }),
    }),
  );
  assert.match(html, /<div class="metric-strip" role="group" aria-label="Números">/);
  assert.doesNotMatch(html, /metric-meta/);
});
