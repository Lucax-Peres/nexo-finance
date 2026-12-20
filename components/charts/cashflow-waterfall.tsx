"use client";
import { useState } from "react";
import {
  Bar,
  BarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type BarShapeProps,
} from "recharts";
import { BarChart3 } from "@/components/icons";
import EmptyState from "../empty-state";
import { ChartTooltip, type TooltipRow } from "./chart-tooltip";
import { useChartMotion } from "./use-chart-motion";
import { chartColors } from "@/lib/chart-colors";
import { fullMonth, type WaterfallStep } from "@/lib/chart-data";
import { brl, brlCompact, brlWhole, moneyHidden } from "@/lib/money";
import { useTheme } from "@/lib/theme";

const ROW = 32;
const BAR = 12;
const PAD = 4;

type Row = WaterfallStep & { range: [number, number]; index: number };

/**
 * The month as a cascade, read top to bottom like a statement: what came in,
 * what each group of spending took from it (one bar per group, each starting
 * where the one above ended) and, under a rule, what was left. Bars run
 * horizontally so the names and values fit on a phone. Income is green and
 * every spending bar is the expense colour (they are all money going out; the
 * category colours stay in "Para onde vai seu dinheiro"); the result is green
 * when something was left and terracotta, past the zero line, when not.
 */
export function CashflowWaterfall({
  steps,
  month,
  planned = false,
}: {
  steps: WaterfallStep[];
  /** "YYYY-MM", written out in the tooltip. */
  month?: string;
  /**
   * Some of the month's entries are still to come (dated after today). With
   * no step to draw, the empty state then says nothing happened yet instead
   * of nothing being entered.
   */
  planned?: boolean;
}) {
  const palette = chartColors(useTheme());
  const animate = useChartMotion();
  const [width, setWidth] = useState(0);
  if (!steps.length)
    return (
      <EmptyState
        icon={BarChart3}
        title={planned ? "Nada aconteceu ainda neste mês" : "Nada lançado neste mês"}
        className="flow-empty"
      >
        {planned
          ? "Os lançamentos do mês ainda estão por vir. Quando a data de cada um chegar, o fluxo do mês aparece aqui: do que entrou ao que sobrou, categoria por categoria."
          : "Quando houver entradas e saídas, o fluxo do mês aparece aqui: do que entrou ao que sobrou, categoria por categoria."}
      </EmptyState>
    );

  // Narrow (a phone): shorter names column and short values: whole reais
  // under a thousand ("R$ 557"), compact above ("R$ 3,2 mil").
  const narrow = width > 0 && width < 520;
  const labelWidth = narrow ? 92 : 132;
  const valueWidth = narrow ? 88 : 108;
  const value = (cents: number) =>
    !narrow ? brl(cents) : Math.abs(cents) < 100000 ? brlWhole(Math.round(cents / 100) * 100) : brlCompact(cents);
  const income = steps.find((s) => s.kind === "income")?.end ?? 0;
  const share = (cents: number) =>
    income > 0 && !moneyHidden()
      ? `${Math.round((Math.abs(cents) / income) * 100)}%`
      : null;
  const rows: Row[] = steps.map((s, index) => ({
    ...s,
    index,
    range: [Math.min(s.start, s.end), Math.max(s.start, s.end)],
  }));
  const lo = Math.min(0, ...steps.map((s) => s.end));
  const hi = Math.max(1, ...steps.flatMap((s) => [s.start, s.end]));
  const fill = (s: WaterfallStep) =>
    s.kind === "income" || (s.kind === "total" && s.end >= 0)
      ? palette.income
      : palette.expense;
  const written = (s: WaterfallStep) =>
    s.kind === "expense" ? `−${value(s.start - s.end)}` : value(s.end);

  function drawBar(p: BarShapeProps) {
    const row = p.payload as Row;
    // parentViewBox is the whole chart, margins included: the rows share
    // its height less the top and bottom margins, and the values sit in the
    // right margin, ending at its edge.
    const band = (p.parentViewBox.height - 2 * PAD) / rows.length;
    const left = p.parentViewBox.x;
    const right = p.parentViewBox.x + p.parentViewBox.width;
    // Where this bar ends (the level the next one starts from).
    const edge = row.end >= row.start ? p.x + p.width : p.x;
    const next = rows[row.index + 1];
    const top = p.y - (band - p.height) / 2;
    return (
      <g>
        {row.kind === "total" && (
          <line
            x1={left}
            x2={right}
            y1={top}
            y2={top}
            stroke={palette.grid}
          />
        )}
        <rect
          x={p.x}
          y={p.y}
          width={Math.max(p.width, 1.5)}
          height={p.height}
          rx={2}
          fill={fill(row)}
        />
        {next && (
          <line
            x1={edge}
            x2={edge}
            y1={p.y + p.height}
            y2={p.y + band}
            stroke={palette.tick}
            strokeDasharray="2 3"
          />
        )}
        <text
          className={row.kind === "total" ? "num chart-value total" : "num chart-value"}
          x={right}
          y={p.y + p.height / 2}
          textAnchor="end"
          dominantBaseline="central"
        >
          {written(row)}
        </text>
      </g>
    );
  }

  const tip = (s: WaterfallStep): TooltipRow[] => {
    const pct = share(s.kind === "income" ? 0 : s.end - s.start);
    if (s.kind === "income")
      return [{ label: "Entrou", value: brl(s.end), color: palette.income }];
    if (s.kind === "expense")
      return [
        { label: "Saiu", value: brl(s.start - s.end), color: palette.expense },
        ...(pct ? [{ label: "Parte do que entrou", value: pct }] : []),
        { label: s.end < 0 ? "Faltava depois" : "Restava depois", value: brl(s.end), total: true },
      ];
    return [
      { label: s.label, value: brl(s.end), color: fill(s), total: true },
      ...(pct && s.end > 0 ? [{ label: "Do que entrou", value: pct }] : []),
    ];
  };

  return (
    <section className="panel flow-panel" aria-labelledby="flow-title">
      <div className="panel-heading">
        <div>
          <h2 id="flow-title">Fluxo do mês</h2>
          <p>Do que entrou ao que sobrou, categoria por categoria</p>
        </div>
      </div>
      <figure className="flow-chart">
        <figcaption className="sr-only">
          {steps.map((s) => `${s.label}: ${written(s)}`).join("; ")}
        </figcaption>
        <div style={{ height: rows.length * ROW + 2 * PAD }} aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%" onResize={(w) => setWidth(w)}>
            <BarChart
              data={rows}
              layout="vertical"
              margin={{ top: PAD, right: valueWidth, bottom: PAD, left: 0 }}
              barSize={BAR}
            >
              <XAxis type="number" hide domain={[lo, hi]} />
              <YAxis
                type="category"
                dataKey="label"
                width={labelWidth}
                axisLine={false}
                tickLine={false}
                interval={0}
                tick={(t: { x: number | string; y: number | string; index: number; payload: { value: string } }) => {
                  const label = t.payload.value;
                  const short =
                    label.length > (narrow ? 12 : 18)
                      ? `${label.slice(0, narrow ? 11 : 17)}…`
                      : label;
                  return (
                    <text
                      x={0}
                      y={t.y}
                      className={rows[t.index]?.kind === "total" ? "chart-label total" : "chart-label"}
                      dominantBaseline="central"
                    >
                      <title>{label}</title>
                      {short}
                    </text>
                  );
                }}
              />
              <ReferenceLine x={0} stroke={palette.tick} strokeWidth={1} />
              <Tooltip
                cursor={{ fill: palette.grid, fillOpacity: 0.45 }}
                isAnimationActive={false}
                content={({ active, payload }) => {
                  const s = payload?.[0]?.payload as Row | undefined;
                  if (!active || !s) return null;
                  return (
                    <ChartTooltip
                      title={s.kind === "income" ? "O que entrou" : s.kind === "total" ? "Resultado do mês" : s.label}
                      note={month ? fullMonth(month) : undefined}
                      rows={tip(s)}
                    />
                  );
                }}
              />
              <Bar
                dataKey="range"
                shape={drawBar}
                isAnimationActive={animate}
                animationDuration={520}
                animationEasing="ease-out"
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </figure>
    </section>
  );
}

export default CashflowWaterfall;
