"use client";
import { useInk } from "@/lib/theme";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Tags, TrendingDown, TrendingUp } from "@/components/icons";
import type { Category, Transaction } from "@/lib/domain";
import { brl, brlCompact } from "@/lib/money";
import { categoryVsAverage, tagTotals, yearPortrait } from "@/lib/reports";
import { dailySpending, heatmapDays, yearSpendingMean } from "@/lib/chart-data";
import { realized } from "@/lib/planned";
import { SpendingHeatmap } from "./charts/spending-heatmap";

const monthNames = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const monthName = (month: string) => monthNames[Number(month.slice(5, 7)) - 1] ?? month;
const fullNames = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const shortDate = (date: string) =>
  `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(2, 4)}`;

/**
 * Each category group this month next to its usual (average of the three
 * months before). Tapping a row opens its entries.
 */
export function CategoryAverage({
  rows,
  categories,
  month,
  today,
  limit,
  onPick,
  onMore,
}: {
  rows: Transaction[];
  categories: Category[];
  month: string;
  today: string;
  limit?: number;
  onPick: (category: string) => void;
  onMore?: () => void;
}) {
  // Category colours come from the palette series (lib/chart-colors.ts).
  const ink = useInk();
  const all = categoryVsAverage(rows, categories, month, today),
    items = limit ? all.slice(0, limit) : all,
    scale = Math.max(1, ...items.map((c) => Math.max(c.current, c.average))),
    firstAverage = items.findIndex((c) => c.average > 0),
    current = month === today.slice(0, 7);
  return (
    <section className="panel compare-panel" aria-labelledby="compare-title">
      <div className="panel-heading">
        <div>
          <h2 id="compare-title">Comparado com o normal</h2>
          <p>
            {all[0]?.months
              ? `${current && all[0].upTo ? `Até o dia ${all[0].upTo}, ao lado da média ${all[0].months === 1 ? "do mês anterior" : `dos ${all[0].months} meses anteriores`} no mesmo período` : `O mês ao lado da média ${all[0].months === 1 ? "do mês anterior" : `dos ${all[0].months} meses anteriores`}`}`
              : "A média aparece quando houver meses anteriores com lançamentos"}
          </p>
        </div>
      </div>
      {items.length ? (
        <ul className="compare-list">
          {items.map((c, i) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => onPick(c.id)}
                aria-label={`${c.name}: ${brl(c.current)} no mês${c.change === null ? (c.months ? ", nada no mesmo período dos meses anteriores" : "") : `, ${Math.abs(c.change)}% ${c.change >= 0 ? "acima" : "abaixo"} da média de ${brl(c.average)}`}. Ver lançamentos`}
              >
                <span className="compare-name">
                  <i style={{ background: ink(c) }} />
                  {c.name}
                </span>
                <span className="compare-value">{brl(c.current)}</span>
                <span className="compare-bars" aria-hidden="true">
                  <i
                    className="now"
                    style={{
                      width: `${(c.current / scale) * 100}%`,
                      background: ink(c),
                    }}
                  />
                  {c.average > 0 && (
                    <i
                      className="avg"
                      style={{ left: `${(c.average / scale) * 100}%` }}
                    >
                      {/* The tick is named once, on the first row that has one. */}
                      {i === firstAverage && <span>média</span>}
                    </i>
                  )}
                </span>
                <span
                  className={
                    c.change === null
                      ? "compare-change"
                      : c.change > 10
                        ? "compare-change up"
                        : c.change < -10
                          ? "compare-change down"
                          : "compare-change even"
                  }
                >
                  <span className="compare-delta">
                    {c.change === null ? (
                      c.months ? "sem gasto até esta data" : "sem média"
                    ) : Math.abs(c.change) <= 10 ? (
                      "no normal"
                    ) : (
                      <>
                        {c.change > 0 ? (
                          <TrendingUp size={13} aria-hidden="true" />
                        ) : (
                          <TrendingDown size={13} aria-hidden="true" />
                        )}
                        {Math.abs(c.change)}% {c.change > 0 ? "acima" : "abaixo"}
                      </>
                    )}
                  </span>
                  {c.average > 0 && <small>média {brl(c.average)}</small>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">Sem despesas para comparar ainda.</p>
      )}
      {onMore && all.length > items.length && (
        <button type="button" className="panel-link" onClick={onMore}>
          Ver todas as categorias <ArrowRight size={14} />
        </button>
      )}
    </section>
  );
}

/**
 * What went out on each day of the month, as a calendar heatmap (entries that
 * already happened; planned ones are in the Calendário). A day opens there.
 */
export function DailySpending({
  rows,
  month,
  today,
  onPickDay,
}: {
  rows: Transaction[];
  month: string;
  today: string;
  onPickDay: (date: string) => void;
}) {
  const days = useMemo(
    () => heatmapDays(month, dailySpending(realized(rows, today))),
    [rows, month, today],
  );
  return <SpendingHeatmap days={days} today={today} onPickDay={onPickDay} />;
}

/** Compact signed amount for the chart: "+9,4 mil", "−1,2 mil". */
const signedCompact = (cents: number) =>
  `${cents >= 0 ? "+" : ""}${brlCompact(cents).replace(/^(−?)R\$\s?/, "$1")}`;

/**
 * The year as one bar chart: a pair of bars (in, out) per month on a shared
 * baseline, a light line at the usual spending, and the best and the worst
 * month named above their bars.
 */
export function YearPortrait({
  rows,
  year,
  today,
  onPickMonth,
}: {
  rows: Transaction[];
  year: number;
  today: string;
  onPickMonth: (month: string) => void;
}) {
  const y = yearPortrait(rows, year, today),
    scale = Math.max(1, ...y.months.map((m) => Math.max(m.income, m.expenses))),
    mean = yearSpendingMean(y.months, today.slice(0, 7));
  // The month under the pointer or focus shows its values under the chart. On
  // touch, the first tap shows them and the second opens the month.
  const [active, setActive] = useState<string | null>(null),
    pointer = useRef("mouse");
  // Only the stretch of the year with entries (up to this month).
  const firstUsed = y.months.findIndex((m) => !m.empty),
    lastUsed = Math.max(
      ...y.months.map((m, i) =>
        !m.empty || m.month === today.slice(0, 7) ? i : -1,
      ),
    ),
    shown =
      firstUsed < 0 ? y.months : y.months.slice(firstUsed, lastUsed + 1);
  return (
    <section className="panel year-panel" aria-labelledby="year-title">
      <div className="panel-heading">
        <div>
          <h2 id="year-title">Retrato de {year}</h2>
          <p>O que entrou e saiu em cada mês. Passe o mouse ou toque num mês para ver os valores e abri-lo.</p>
        </div>
        <span className="compare-key" aria-hidden="true">
          <span><i className="in" />Entradas</span>
          <span><i className="out" />Saídas</span>
        </span>
      </div>
      <div className="year-stats">
        <div>
          <span>Entrou</span>
          <strong className="pos">{brl(y.income)}</strong>
        </div>
        <div>
          <span>Saiu</span>
          <strong className="neg">{brl(y.expenses)}</strong>
        </div>
        <div>
          <span>Sobrou</span>
          <strong className={y.balance >= 0 ? "pos" : "neg"}>{brl(y.balance)}</strong>
          <small>{brl(y.averageLeft)} por mês, em média</small>
        </div>
      </div>
      <div
        className="year-plot"
        style={
          mean === null
            ? undefined
            : { ["--year-mean" as string]: `${(mean / scale) * 100}%` }
        }
      >
        <ul
          className={mean === null ? "year-chart" : "year-chart with-mean"}
          style={{ gridTemplateColumns: `repeat(${shown.length}, minmax(0, 1fr))` }}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") setActive(null);
          }}
          onKeyDown={() => (pointer.current = "keyboard")}
        >
          {shown.map((m) => {
            const flag =
              y.best?.month === m.month ? "melhor" : y.worst?.month === m.month ? "pior" : null;
            return (
              <li key={m.month}>
                <button
                  type="button"
                  className={[
                    "year-month",
                    m.empty && "empty",
                    flag === "melhor" && "best",
                    flag === "pior" && "worst",
                    m.month === today.slice(0, 7) && "current",
                    active === m.month && "active",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  disabled={m.empty}
                  aria-describedby={active === m.month ? "year-readout" : undefined}
                  onPointerDown={(e) => (pointer.current = e.pointerType)}
                  onPointerEnter={(e) => {
                    if (e.pointerType === "mouse") setActive(m.month);
                  }}
                  onFocus={() => {
                    if (pointer.current !== "touch") setActive(m.month);
                  }}
                  onClick={() => {
                    if (pointer.current === "touch" && active !== m.month) {
                      setActive(m.month);
                      return;
                    }
                    onPickMonth(m.month);
                  }}
                  aria-label={
                    m.empty
                      ? `${monthName(m.month)}: sem lançamentos`
                      : `${monthName(m.month)}: entrou ${brl(m.income)}, saiu ${brl(m.expenses)}, ${m.balance >= 0 ? "sobrou" : "faltou"} ${brl(Math.abs(m.balance))}`
                  }
                >
                  <span className="year-bars" aria-hidden="true">
                    {flag && (
                      <span
                        className={flag === "melhor" ? "year-flag pos" : "year-flag neg"}
                        style={{ bottom: `${(Math.max(m.income, m.expenses) / scale) * 100}%` }}
                      >
                        <b>{flag}</b>
                        <span> · {signedCompact(m.balance)}</span>
                      </span>
                    )}
                    {m.income > 0 && (
                      <i className="in" style={{ height: `${(m.income / scale) * 100}%` }} />
                    )}
                    {m.expenses > 0 && (
                      <i className="out" style={{ height: `${(m.expenses / scale) * 100}%` }} />
                    )}
                  </span>
                  <span className="year-label">
                    {monthName(m.month)}
                    {m.month === today.slice(0, 7) && <em> até hoje</em>}
                  </span>
                  {!m.empty && (
                    <small className={m.balance >= 0 ? "pos" : "neg"}>
                      {signedCompact(m.balance)}
                    </small>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
        {mean !== null && (
          <span className="year-axis" aria-hidden="true">
            <span>
              <b>{brlCompact(mean)}</b>
              <small>saída média</small>
            </span>
          </span>
        )}
      </div>
      <YearReadout
        month={shown.find((m) => m.month === active) ?? null}
        today={today}
        onOpen={onPickMonth}
      >
        {(y.best || y.worst) && (
          <>
            {y.best && (
              <span>
                <b className="pos">Melhor mês:</b> {monthName(y.best.month)}, sobraram{" "}
                {brl(y.best.balance)}
              </span>
            )}
            {y.worst && (
              <span>
                <b className="neg">Mês mais pesado:</b> {monthName(y.worst.month)},{" "}
                {y.worst.balance >= 0 ? "sobraram só" : "faltaram"}{" "}
                {brl(Math.abs(y.worst.balance))}
              </span>
            )}
          </>
        )}
      </YearReadout>
    </section>
  );
}

/**
 * The line under the year portrait: the values of the month picked or, with
 * none picked, the best and the worst month in words (`children`).
 */
function YearReadout({
  month: m,
  today,
  onOpen,
  children,
}: {
  month: ReturnType<typeof yearPortrait>["months"][number] | null;
  today: string;
  onOpen: (month: string) => void;
  children?: ReactNode;
}) {
  return (
    <div className={m ? "year-readout" : "year-readout idle"} id="year-readout">
      {m ? (
        <>
          <span className="year-readout-name">
            {fullNames[Number(m.month.slice(5, 7)) - 1]}
            {m.month === today.slice(0, 7) && <em> até hoje</em>}
          </span>
          <span>
            Entrou <b className="pos">{brl(m.income)}</b>
          </span>
          <span>
            Saiu <b className="neg">{brl(m.expenses)}</b>
          </span>
          <span>
            {m.balance >= 0 ? "Sobrou" : "Faltou"}{" "}
            <b className={m.balance >= 0 ? "pos" : "neg"}>
              {brl(Math.abs(m.balance))}
            </b>
          </span>
          <button
            type="button"
            className="text-button"
            onClick={() => onOpen(m.month)}
          >
            Abrir mês <ArrowRight size={13} aria-hidden="true" />
          </button>
        </>
      ) : (
        children
      )}
    </div>
  );
}

/** Totals per tag across all months; a tag opens its entries. */
export function TagReport({
  rows,
  categories,
  today,
  onOpen,
}: {
  rows: Transaction[];
  categories: Category[];
  today: string;
  onOpen: (t: Transaction) => void;
}) {
  const tags = tagTotals(rows, today),
    [open, setOpen] = useState<string | null>(null),
    names = new Map(categories.map((c) => [c.id, c.name]));
  return (
    <section className="panel tag-panel" aria-labelledby="tags-title">
      <div className="panel-heading">
        <div>
          <h2 id="tags-title">Etiquetas</h2>
          <p>Quanto custou cada viagem, obra ou projeto, somando todos os meses</p>
        </div>
      </div>
      {tags.length ? (
        <ul className="tag-list">
          {tags.map((t) => (
            <li key={t.tag} className={open === t.tag ? "open" : undefined}>
              <button
                type="button"
                className="tag-row"
                aria-expanded={open === t.tag}
                onClick={() => setOpen(open === t.tag ? null : t.tag)}
              >
                <span className="tag-chip">#{t.tag}</span>
                <span className="tag-meta">
                  {t.rows.length} {t.rows.length === 1 ? "lançamento" : "lançamentos"} ·{" "}
                  {t.first === t.last
                    ? shortDate(t.first)
                    : `${shortDate(t.first)} a ${shortDate(t.last)}`}
                </span>
                <strong>{brl(t.spent)}</strong>
                {t.received > 0 && <small className="pos">+{brl(t.received)}</small>}
              </button>
              {open === t.tag && (
                <ul className="tag-rows">
                  {t.rows.map((r) => (
                    <li key={r.id}>
                      <button type="button" onClick={() => onOpen(r)}>
                        <span>
                          <strong>{r.description}</strong>
                          <small>
                            {shortDate(r.date)} · {names.get(r.category) ?? "Outros"}
                          </small>
                        </span>
                        <b className={r.amount > 0 ? "pos" : undefined}>
                          {r.amount > 0 ? "+" : ""}
                          {brl(r.amount)}
                        </b>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="tag-empty">
          <span className="tag-empty-icon" aria-hidden="true">
            <Tags size={20} />
          </span>
          <p>
            <strong>Nenhuma etiqueta ainda.</strong> Ao lançar ou editar, abra <b>Etiquetas e
            observação</b> e escreva, por exemplo, <b>viagem-floripa</b>. Os
            lançamentos de vários meses e categorias se somam aqui.
          </p>
        </div>
      )}
    </section>
  );
}
