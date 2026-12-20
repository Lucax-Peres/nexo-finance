"use client";
import { useTheme } from "@/lib/theme";
import { chartColors } from "@/lib/chart-colors";
import { ChartTooltip } from "./charts/chart-tooltip";
import { useChartMotion } from "./charts/use-chart-motion";
import { investAxis } from "@/lib/chart-data";
import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Banknote,
  Calculator,
  Euro,
  Info,
  Landmark,
  Percent,
  RefreshCw,
  Scale,
  Target,
  TrendingUp,
  Trophy,
} from "@/components/icons";
import { cn } from "./ui/button";
import {
  cdiPercentToAnnual,
  compareProducts,
  inflationPlus,
  products,
  requiredMonthly,
  simulate,
  taxedEquivalent,
  type Rates,
} from "@/lib/investments";
import type { Indicator, MarketData, Reading } from "@/lib/market";
import { parseReais } from "@/lib/transaction-filters";
import { brl, moneyHidden } from "@/lib/money";

// Hidden as "R$ •••" in discreet mode.
const money = (n: number) => brl(n || 0);
const compact = (n: number) =>
  moneyHidden()
    ? "R$ •••"
    : new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL",
        notation: "compact",
        maximumFractionDigits: 1,
      }).format((n || 0) / 100);
const pct = (n: number, digits = 2) =>
  `${n.toLocaleString("pt-BR", { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;
const number = (text: string) => {
  const v = Number(text.replace(",", "."));
  return Number.isFinite(v) ? v : NaN;
};
const when = (reading?: Reading, monthly = false) => {
  if (!reading) return "";
  if (monthly)
    return new Date(`${reading.date}T12:00:00`)
      .toLocaleDateString("pt-BR", { month: "short", year: "numeric" })
      .replace(".", "");
  return reading.date.split("-").reverse().join("/");
};

// Used only when the Banco Central cannot be reached; every rate stays editable.
const fallback: Rates = {
  cdi: 13.65,
  selic: 13.65,
  selicTarget: 13.75,
  ipca: 4.6,
  tr: 0.17,
};

const indicatorCards: {
  key: Indicator;
  label: string;
  icon: typeof Landmark;
  format: (r: Reading) => string;
  note: (r: Reading) => string;
}[] = [
  {
    key: "selicTarget",
    label: "Selic",
    icon: Landmark,
    format: (r) => `${pct(r.value)} a.a.`,
    note: () => "Meta definida pelo Copom",
  },
  {
    key: "cdi",
    label: "CDI",
    icon: Percent,
    format: (r) => `${pct(r.value)} a.a.`,
    note: (r) => `Base de CDBs e LCIs · ${when(r)}`,
  },
  {
    key: "ipca",
    label: "Inflação (IPCA)",
    icon: TrendingUp,
    format: (r) => pct(r.value),
    note: (r) => `Acumulado em 12 meses · ${when(r, true)}`,
  },
  {
    key: "dollar",
    label: "Dólar",
    icon: Banknote,
    format: (r) =>
      r.value.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
        minimumFractionDigits: 4,
      }),
    note: (r) => `PTAX venda · ${when(r)}`,
  },
  {
    key: "euro",
    label: "Euro",
    icon: Euro,
    format: (r) =>
      r.value.toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
        minimumFractionDigits: 4,
      }),
    note: (r) => `Venda · ${when(r)}`,
  },
];

type Tab = "grow" | "compare" | "goal";
type RateKind = "cdi" | "fixed" | "ipca";

export default function InvestPage() {
  const palette = chartColors(useTheme());
  const chartMotion = useChartMotion();
  const [market, setMarket] = useState<MarketData | null>(null),
    [status, setStatus] = useState<"loading" | "ready" | "error">("loading"),
    [reload, setReload] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    setStatus("loading");
    fetch("/api/market", { signal: abort.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((data: MarketData) => {
        setMarket(data);
        setStatus(Object.keys(data.indicators).length ? "ready" : "error");
      })
      .catch(() => {
        if (!abort.signal.aborted) setStatus("error");
      });
    return () => abort.abort();
  }, [reload]);
  const live = useMemo(() => market?.indicators ?? {}, [market]);
  const rates: Rates = useMemo(
    () => ({
      cdi: live.cdi?.value ?? fallback.cdi,
      selic: live.selic?.value ?? live.cdi?.value ?? fallback.selic,
      selicTarget: live.selicTarget?.value ?? fallback.selicTarget,
      ipca: live.ipca?.value ?? fallback.ipca,
      tr: live.tr?.value ?? fallback.tr,
    }),
    [live],
  );

  // Shared inputs: same money and time in every simulator.
  const [tab, setTab] = useState<Tab>("grow"),
    [initial, setInitial] = useState("1.000,00"),
    [monthly, setMonthly] = useState("500,00"),
    [term, setTerm] = useState("3"),
    [unit, setUnit] = useState<"years" | "months">("years"),
    [rateKind, setRateKind] = useState<RateKind>("cdi"),
    [rateValue, setRateValue] = useState("100"),
    [taxed, setTaxed] = useState(true),
    [cdbPercent, setCdbPercent] = useState("100"),
    [lciPercent, setLciPercent] = useState("90"),
    [realRate, setRealRate] = useState("6,5"),
    [target, setTarget] = useState("50.000,00");

  const months = Math.min(
    600,
    Math.max(0, Math.round((number(term) || 0) * (unit === "years" ? 12 : 1))),
  );
  const initialCents = parseReais(initial) ?? 0,
    monthlyCents = parseReais(monthly) ?? 0,
    targetCents = parseReais(target) ?? 0;
  const value = number(rateValue);
  const annualRate =
    !Number.isFinite(value) || value < 0
      ? 0
      : rateKind === "cdi"
        ? cdiPercentToAnnual(rates.cdi, value)
        : rateKind === "ipca"
          ? inflationPlus(rates.ipca, value)
          : value;
  const valid = months > 0 && (initialCents > 0 || monthlyCents > 0);

  const growth = useMemo(
    () =>
      simulate({
        initial: initialCents,
        monthly: monthlyCents,
        months,
        annualRate,
        taxed,
      }),
    [initialCents, monthlyCents, months, annualRate, taxed],
  );
  const chart = useMemo(() => {
    const step = Math.max(1, Math.ceil(growth.series.length / 40));
    return growth.series
      .filter((p, i) => i % step === 0 || i === growth.series.length - 1)
      .map((p) => ({
        month: p.month,
        Investido: p.invested / 100,
        Bruto: p.value / 100,
      }));
  }, [growth]);
  // One unit on the time axis, evenly spaced: years with light quarter marks.
  const axis = useMemo(() => investAxis(months), [months]);

  const ranking = useMemo(
    () =>
      compareProducts(
        products(rates, {
          cdbPercent: number(cdbPercent) || 0,
          lciPercent: number(lciPercent) || 0,
          realRate: number(realRate) || 0,
        }),
        { initial: initialCents, monthly: monthlyCents, months },
      ),
    [
      rates,
      cdbPercent,
      lciPercent,
      realRate,
      initialCents,
      monthlyCents,
      months,
    ],
  );
  const needed = useMemo(
    () =>
      targetCents > 0 && months > 0
        ? requiredMonthly(targetCents, {
            initial: initialCents,
            months,
            annualRate,
            taxed,
          })
        : null,
    [targetCents, initialCents, months, annualRate, taxed],
  );

  const termLabel =
    unit === "years"
      ? `${number(term) || 0} ${number(term) === 1 ? "ano" : "anos"}`
      : `${months} ${months === 1 ? "mês" : "meses"}`;

  return (
    <div className="invest-page">
      <section className="indicator-grid" aria-label="Indicadores do mercado">
        {indicatorCards.map((card) => {
          const reading = live[card.key];
          // A rate the Banco Central did not return is left out, not shown empty.
          if (!reading && status === "ready") return null;
          return (
            <article
              key={card.key}
              className={cn("indicator", status === "loading" && "loading")}
            >
              <span className="indicator-label">
                <card.icon size={15} /> {card.label}
              </span>
              <strong>
                {reading
                  ? card.format(reading)
                  : status === "loading"
                    ? "…"
                    : "—"}
              </strong>
              <small>
                {reading
                  ? card.note(reading)
                  : status === "loading"
                    ? "Consultando o Banco Central"
                    : "Indisponível agora"}
              </small>
            </article>
          );
        })}
      </section>
      <p className="indicator-source">
        <Info size={13} />
        {status === "error"
          ? "Não foi possível consultar o Banco Central agora. Os simuladores usam taxas de referência que você pode ajustar."
          : "Fonte: Banco Central do Brasil (dados públicos). Atualiza algumas vezes por dia."}
        {status === "error" && (
          <button
            type="button"
            className="text-button"
            onClick={() => setReload((n) => n + 1)}
          >
            <RefreshCw size={13} /> Tentar de novo
          </button>
        )}
      </p>

      <section className="panel simulator">
        <div className="panel-heading">
          <div>
            <h2>
              <Calculator size={17} /> Simuladores
            </h2>
            <p>Simulações educativas, não são recomendação de investimento.</p>
          </div>
        </div>
        <div className="sim-tabs" role="tablist" aria-label="Simuladores">
          {(
            [
              ["grow", "Quanto vou ter", TrendingUp],
              ["compare", "Comparar aplicações", Scale],
              ["goal", "Quanto guardar por mês", Target],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              role="tab"
              type="button"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

        <div className="sim-body">
          <form className="sim-inputs" onSubmit={(e) => e.preventDefault()}>
            {tab === "goal" && (
              <label>
                Quero chegar a (R$)
                <input
                  inputMode="decimal"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                />
              </label>
            )}
            <label>
              {tab === "goal" ? "Já tenho (R$)" : "Valor inicial (R$)"}
              <input
                inputMode="decimal"
                value={initial}
                onChange={(e) => setInitial(e.target.value)}
              />
            </label>
            {tab !== "goal" && (
              <label>
                Aporte todo mês (R$)
                <input
                  inputMode="decimal"
                  value={monthly}
                  onChange={(e) => setMonthly(e.target.value)}
                />
              </label>
            )}
            <div className="sim-term">
              <label>
                Prazo
                <input
                  inputMode="numeric"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                />
              </label>
              <select
                aria-label="Unidade do prazo"
                value={unit}
                onChange={(e) => setUnit(e.target.value as typeof unit)}
              >
                <option value="years">anos</option>
                <option value="months">meses</option>
              </select>
            </div>
            {tab === "compare" ? (
              <>
                <label>
                  CDB (% do CDI)
                  <input
                    inputMode="decimal"
                    value={cdbPercent}
                    onChange={(e) => setCdbPercent(e.target.value)}
                  />
                </label>
                <label>
                  LCI / LCA (% do CDI)
                  <input
                    inputMode="decimal"
                    value={lciPercent}
                    onChange={(e) => setLciPercent(e.target.value)}
                  />
                </label>
                <label>
                  Tesouro IPCA+ (taxa real % a.a.)
                  <input
                    inputMode="decimal"
                    value={realRate}
                    onChange={(e) => setRealRate(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <>
                <div className="sim-rate">
                  <label>
                    Rendimento
                    <select
                      value={rateKind}
                      onChange={(e) => {
                        const kind = e.target.value as RateKind;
                        setRateKind(kind);
                        setRateValue(
                          kind === "cdi"
                            ? "100"
                            : kind === "ipca"
                              ? "6,5"
                              : "12",
                        );
                      }}
                    >
                      <option value="cdi">% do CDI</option>
                      <option value="fixed">Prefixado (% a.a.)</option>
                      <option value="ipca">IPCA + (% a.a.)</option>
                    </select>
                  </label>
                  <label>
                    <span className="sr-only">Taxa</span>
                    <input
                      aria-label="Taxa"
                      inputMode="decimal"
                      value={rateValue}
                      onChange={(e) => setRateValue(e.target.value)}
                    />
                  </label>
                </div>
                <div
                  className="sim-tax"
                  role="radiogroup"
                  aria-label="Imposto de renda"
                >
                  <button
                    type="button"
                    role="radio"
                    aria-checked={taxed}
                    onClick={() => setTaxed(true)}
                  >
                    Com IR
                    <small>CDB, Tesouro</small>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!taxed}
                    onClick={() => setTaxed(false)}
                  >
                    Isento
                    <small>LCI, LCA</small>
                  </button>
                </div>
                <p className="sim-rate-note">
                  Equivale a {pct(annualRate)} ao ano.
                </p>
              </>
            )}
          </form>

          <div className="sim-result" aria-live="polite">
            {!valid && tab !== "goal" ? (
              <p className="sim-empty">
                Informe um valor e um prazo para simular.
              </p>
            ) : tab === "grow" ? (
              <>
                <div className="sim-headline">
                  <span>Em {termLabel} você terá</span>
                  <strong>{money(growth.net)}</strong>
                  <small>líquido de imposto de renda</small>
                </div>
                <dl className="sim-figures">
                  <div>
                    <dt>Total investido</dt>
                    <dd>{money(growth.invested)}</dd>
                  </div>
                  <div>
                    <dt>Rendimento bruto</dt>
                    <dd className="pos">+{money(growth.gain)}</dd>
                  </div>
                  <div>
                    <dt>Imposto de renda</dt>
                    <dd className={growth.tax ? "neg" : undefined}>
                      {growth.tax ? `−${money(growth.tax)}` : "Isento"}
                    </dd>
                  </div>
                </dl>
                <div className="sim-chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={chart}
                      margin={{ top: 34, right: 12, left: 12, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="sim-fill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={palette.incomeFill} stopOpacity={0.16} />
                          <stop offset="100%" stopColor={palette.incomeFill} stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        stroke={palette.grid}
                        strokeDasharray="2 4"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="month"
                        type="number"
                        domain={[0, months]}
                        ticks={[...axis.major.map((t) => t.month), ...axis.minor]}
                        interval={0}
                        axisLine={{ stroke: palette.tick, strokeOpacity: 0.4 }}
                        tickLine={false}
                        tickSize={0}
                        tick={(p: { x: number | string; y: number | string; payload: { value: number } }) => {
                          const major = axis.major.find((t) => t.month === p.payload.value);
                          return (
                            <g transform={`translate(${p.x},${p.y})`}>
                              <line
                                y1={0}
                                y2={major ? 5 : 3}
                                stroke={palette.tick}
                                strokeOpacity={major ? 1 : 0.45}
                              />
                              {major && (
                                <text dy={18} textAnchor="middle" className="chart-tick">
                                  {major.label}
                                </text>
                              )}
                            </g>
                          );
                        }}
                      />
                      {/* No y axis: the end values are written on the lines. */}
                      <YAxis hide domain={[0, "auto"]} />
                      <Tooltip
                        cursor={{ stroke: palette.tick, strokeWidth: 1, strokeDasharray: "2 3" }}
                        isAnimationActive={false}
                        content={({ active, payload }) => {
                          const row = payload?.[0]?.payload as
                            | (typeof chart)[number]
                            | undefined;
                          if (!active || !row) return null;
                          const years = Math.floor(row.month / 12),
                            rest = row.month % 12;
                          return (
                            <ChartTooltip
                              title={
                                row.month === 0
                                  ? "Hoje"
                                  : [
                                      years && `${years} ${years === 1 ? "ano" : "anos"}`,
                                      rest && `${rest} ${rest === 1 ? "mês" : "meses"}`,
                                    ]
                                      .filter(Boolean)
                                      .join(" e ")
                              }
                              note={row.month ? `mês ${row.month}` : undefined}
                              rows={[
                                { label: "Com rendimento", value: money(row.Bruto * 100), color: palette.income },
                                { label: "Investido", value: money(row.Investido * 100), color: palette.tick, dashed: true },
                                { label: "Rendeu", value: money((row.Bruto - row.Investido) * 100), total: true },
                              ]}
                            />
                          );
                        }}
                      />
                      {(
                        [
                          ["Bruto", "Com rendimento", palette.income, "url(#sim-fill)", undefined, true],
                          ["Investido", "Investido", palette.tick, "none", "3 4", false],
                        ] as const
                      ).map(([key, label, color, fill, dash, above]) => (
                        <Area
                          key={key}
                          type="monotone"
                          dataKey={key}
                          stroke={color}
                          strokeWidth={1.5}
                          strokeDasharray={dash}
                          fill={fill}
                          isAnimationActive={chartMotion}
                          activeDot={{ r: 3.5, strokeWidth: 1.5, stroke: color, fill: palette.tooltip.background }}
                          dot={(d: { cx?: number; cy?: number; index?: number }) =>
                            d.index === chart.length - 1 && d.cx !== undefined && d.cy !== undefined ? (
                              <g key={`${key}-end`}>
                                <circle cx={d.cx} cy={d.cy} r={3.5} fill={palette.tooltip.background} stroke={color} strokeWidth={1.5} />
                                <text
                                  className="chart-end-label"
                                  x={d.cx - 8}
                                  y={d.cy + (above ? -22 : 24)}
                                  textAnchor="end"
                                >
                                  <tspan className="chart-end-name">{label}</tspan>
                                  <tspan className="num chart-end-value" x={d.cx - 8} dy={13}>
                                    {compact(chart[chart.length - 1][key] * 100)}
                                  </tspan>
                                </text>
                              </g>
                            ) : (
                              <g key={`${key}-${d.index}`} />
                            )
                          }
                        />
                      ))}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : tab === "compare" ? (
              <>
                <div className="sim-headline">
                  <span>Melhor resultado em {termLabel}</span>
                  <strong>
                    <Trophy size={20} /> {ranking[0].name}
                  </strong>
                  <small>
                    {money(ranking[0].net)} líquido ·{" "}
                    {money(ranking[0].netGain)} de rendimento
                  </small>
                </div>
                <ol className="sim-ranking">
                  {ranking.map((p, i) => (
                    <li key={p.id} className={cn(i === 0 && "best")}>
                      <span className="sim-rank">{i + 1}</span>
                      <span className="sim-product">
                        <strong>{p.name}</strong>
                        <small>
                          {p.detail} · {pct(p.annualRate)} a.a.
                        </small>
                      </span>
                      <span className="sim-net">
                        <strong>{money(p.net)}</strong>
                        <small>
                          +{money(p.netGain)}
                          {p.tax ? ` · IR ${money(p.tax)}` : " · sem IR"}
                        </small>
                      </span>
                      <i
                        className="sim-bar"
                        style={{
                          width: `${Math.max(4, (p.netGain / Math.max(1, ranking[0].netGain)) * 100)}%`,
                        }}
                        aria-hidden="true"
                      />
                    </li>
                  ))}
                </ol>
                <p className="sim-note">
                  Neste prazo, uma LCI/LCA de {pct(number(lciPercent) || 0, 0)}{" "}
                  do CDI rende o mesmo que um CDB de{" "}
                  {pct(taxedEquivalent(number(lciPercent) || 0, months), 1)} do
                  CDI.
                </p>
              </>
            ) : needed === null || months === 0 ? (
              <p className="sim-empty">
                Informe a meta e um prazo para calcular.
              </p>
            ) : (
              <>
                <div className="sim-headline">
                  <span>
                    Para ter {money(targetCents)} em {termLabel}
                  </span>
                  <strong>
                    {needed === 0 ? "Você já chega lá" : `${money(needed)}/mês`}
                  </strong>
                  <small>
                    {needed === 0
                      ? "Só com o valor que já tem, rendendo nessa taxa."
                      : `Rendendo ${pct(annualRate)} ao ano${taxed ? ", já descontado o IR" : ", isento de IR"}.`}
                  </small>
                </div>
                {needed > 0 &&
                  (() => {
                    const plan = simulate({
                      initial: initialCents,
                      monthly: needed,
                      months,
                      annualRate,
                      taxed,
                    });
                    return (
                      <dl className="sim-figures">
                        <div>
                          <dt>Você deposita</dt>
                          <dd>{money(plan.invested)}</dd>
                        </div>
                        <div>
                          <dt>Os juros fazem</dt>
                          <dd className="pos">+{money(plan.netGain)}</dd>
                        </div>
                        <div>
                          <dt>Imposto de renda</dt>
                          <dd className={plan.tax ? "neg" : undefined}>
                            {plan.tax ? `−${money(plan.tax)}` : "Isento"}
                          </dd>
                        </div>
                      </dl>
                    );
                  })()}
              </>
            )}
          </div>
        </div>
        <p className="sim-disclaimer">
          <Info size={13} /> Taxas atuais aplicadas ao prazo todo; na prática
          elas mudam. IR pela tabela regressiva (22,5% até 6 meses → 15% após 2
          anos). Não considera IOF de resgates em menos de 30 dias, taxa de
          custódia do Tesouro nem a carência de LCI/LCA. CDI usado:{" "}
          {pct(rates.cdi)} · IPCA usado: {pct(rates.ipca)}.
        </p>
      </section>
    </div>
  );
}
