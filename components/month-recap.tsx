"use client";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  PartyPopper,
  Receipt,
  Send,
  Sparkles,
  Target,
  Wallet,
  X,
} from "lucide-react";
import { Button } from "./ui/button";
import type { State } from "@/lib/domain";
import {
  monthRecap,
  recapMonthName,
  recapMonths,
  recapText,
  recapToOffer,
  type MonthRecap,
} from "@/lib/recap";
import { brl, moneyHidden } from "@/lib/money";
import { useInk, useTheme, type Theme } from "@/lib/theme";

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const DISMISSED = "nexo-recap-dismissed";
const reducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** An amount that counts up when its card appears (at once with reduced motion). */
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(() => (reducedMotion() ? value : 0));
  useEffect(() => {
    if (reducedMotion() || moneyHidden()) {
      setShown(value);
      return;
    }
    let frame = 0;
    const start = performance.now(),
      step = (now: number) => {
        const t = Math.min(1, (now - start) / 750);
        setShown(Math.round(value * (1 - (1 - t) ** 3)));
        if (t < 1) frame = requestAnimationFrame(step);
      };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>{brl(shown)}</>;
}

/** Each line of a card rises in a little after the one before. */
const rise = (order: number): CSSProperties =>
  ({ "--rise": `${order * 90}ms` }) as CSSProperties;

type Slide = { id: string; label: string; tone: string; body: ReactNode };

function slidesOf(recap: MonthRecap, ink: (color?: string) => string): Slide[] {
  const name = recapMonthName(recap.month),
    before = recapMonthName(recap.previousMonth),
    top = Math.max(recap.income, recap.expenses, 1),
    left = recap.balance >= 0;
  return [
    {
      id: "cover",
      label: `Seu ${name}`,
      tone: "cyan",
      body: (
        <div className="recap-cover">
          <span className="recap-orb" aria-hidden="true">
            <Sparkles size={34} />
          </span>
          <small style={rise(1)}>Retrospectiva do mês</small>
          <h2 style={rise(2)}>Seu {name}</h2>
          <p style={rise(3)}>
            Como foi o mês que passou, em seis cartões. Toque ou deslize para
            seguir.
          </p>
        </div>
      ),
    },
    {
      id: "totals",
      label: "Entrou, saiu e sobrou",
      tone: "green",
      body: (
        <div className="recap-totals">
          <small style={rise(0)}>Entrou, saiu e sobrou</small>
          {(
            [
              ["Entrou", recap.income, "in"],
              ["Saiu", recap.expenses, "out"],
            ] as const
          ).map(([label, value, kind], i) => (
            <div
              key={label}
              className={`recap-total ${kind}`}
              style={rise(i + 1)}
            >
              <span>{label}</span>
              <strong>
                <CountUp value={value} />
              </strong>
              <i
                aria-hidden="true"
                style={{ width: `${(value / top) * 100}%` }}
              />
            </div>
          ))}
          <div
            className={`recap-result ${left ? "pos" : "neg"}`}
            style={rise(3)}
          >
            <span>{left ? "Sobrou" : "Faltou"}</span>
            <strong>
              <CountUp value={Math.abs(recap.balance)} />
            </strong>
          </div>
          <p style={rise(4)}>
            {recap.entries} {recap.entries === 1 ? "lançamento" : "lançamentos"}{" "}
            em {name}.
          </p>
        </div>
      ),
    },
    {
      id: "biggest",
      label: "Maior gasto",
      tone: "amber",
      body: recap.biggest ? (
        <div className="recap-biggest">
          <span className="recap-orb" aria-hidden="true">
            <Receipt size={30} />
          </span>
          <small style={rise(1)}>Maior gasto</small>
          <strong className="recap-big-number" style={rise(2)}>
            <CountUp value={recap.biggest.amount} />
          </strong>
          <h3 style={rise(3)}>{recap.biggest.description}</h3>
          <p style={rise(4)}>
            <i
              className="recap-dot"
              aria-hidden="true"
              style={{ background: ink(recap.biggest.color) }}
            />
            {recap.biggest.categoryName} · dia{" "}
            {Number(recap.biggest.date.slice(8, 10))}
          </p>
        </div>
      ) : (
        <div className="recap-biggest">
          <small>Maior gasto</small>
          <h3>Nenhum gasto anotado em {name}.</h3>
        </div>
      ),
    },
    {
      id: "categories",
      label: "Categorias que mais mudaram",
      tone: "purple",
      body: (
        <div className="recap-moves">
          <small style={rise(0)}>Comparado com {before}</small>
          {!recap.comparable ? (
            <h3 style={rise(1)}>
              Ainda não dá para comparar: {before} não tem gastos anotados.
            </h3>
          ) : !recap.up && !recap.down ? (
            <h3 style={rise(1)}>Os gastos ficaram iguais aos de {before}.</h3>
          ) : (
            <>
              {recap.up && (
                <div className="recap-move up" style={rise(1)}>
                  <span className="recap-move-icon" aria-hidden="true">
                    <ArrowUpRight size={22} />
                  </span>
                  <div>
                    <span>Mais subiu</span>
                    <strong>{recap.up.name}</strong>
                    <b>
                      +{brl(recap.up.change)}
                      {recap.up.percent !== null
                        ? ` (+${recap.up.percent}%)`
                        : ""}
                    </b>
                  </div>
                </div>
              )}
              {recap.down && (
                <div className="recap-move down" style={rise(2)}>
                  <span className="recap-move-icon" aria-hidden="true">
                    <ArrowDownRight size={22} />
                  </span>
                  <div>
                    <span>Mais caiu</span>
                    <strong>{recap.down.name}</strong>
                    <b>
                      −{brl(-recap.down.change)}
                      {recap.down.percent !== null
                        ? ` (−${Math.abs(recap.down.percent)}%)`
                        : ""}
                    </b>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      ),
    },
    {
      id: "nearest",
      label: "Mais perto de chegar lá",
      tone: "blue",
      body: recap.nearest ? (
        <div className="recap-nearest">
          <small style={rise(0)}>Mais perto de chegar lá</small>
          <div
            className="recap-ring"
            style={
              { ...rise(1), "--p": recap.nearest.progress } as CSSProperties
            }
            role="img"
            aria-label={`${recap.nearest.progress}% guardado`}
          >
            <svg viewBox="0 0 120 120" aria-hidden="true">
              <circle cx="60" cy="60" r="52" />
              <circle cx="60" cy="60" r="52" pathLength={100} />
            </svg>
            <strong>{recap.nearest.progress}%</strong>
          </div>
          <h3 style={rise(2)}>{recap.nearest.name}</h3>
          <p style={rise(3)}>
            {recap.nearest.kind === "goal" ? "Meta" : "Plano de compra"} ·
            faltam {brl(recap.nearest.missing)}
          </p>
        </div>
      ) : (
        <div className="recap-nearest">
          <span className="recap-orb" aria-hidden="true">
            <Target size={30} />
          </span>
          <small>Mais perto de chegar lá</small>
          <h3>
            Que tal criar uma meta ou um plano de compra para o próximo mês?
          </h3>
        </div>
      ),
    },
    {
      id: "end",
      label: "Fechamento",
      tone: "rose",
      body: (
        <div className="recap-end">
          <span className="recap-orb" aria-hidden="true">
            <PartyPopper size={32} />
          </span>
          <h2 style={rise(1)}>{recap.line}</h2>
        </div>
      ),
    },
  ];
}

/** A PNG of the month for sharing, drawn in the theme on screen. */
async function recapImage(recap: MonthRecap, theme: Theme) {
  const W = 1080,
    H = 1350,
    canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d");
  if (!g) throw Error("Sem canvas.");
  const p =
    theme === "light"
      ? {
          bg: "#f4f6f9",
          text: "#1b2027",
          muted: "#5b6677",
          accent: "#0f8a7f",
          income: "#0b7a61",
          expense: "#a45868",
          glow2: "#6e61b1",
          rule: "#d9e0e8",
        }
      : {
          bg: "#0b1220",
          text: "#eaf0fa",
          muted: "#8191a9",
          accent: "#31d7cb",
          income: "#6fe0bd",
          expense: "#f47b91",
          glow2: "#a69aef",
          rule: "#223044",
        };
  const rgba = (hex: string, a: number) =>
    `rgba(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)}, ${a})`;
  const glow = (x: number, y: number, r: number, color: string, a: number) => {
    const gradient = g.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, rgba(color, a));
    gradient.addColorStop(1, rgba(color, 0));
    g.fillStyle = gradient;
    g.fillRect(0, 0, W, H);
  };
  g.fillStyle = p.bg;
  g.fillRect(0, 0, W, H);
  glow(W * 0.92, 40, 760, p.accent, 0.28);
  glow(60, H - 40, 760, p.glow2, 0.2);
  const font = getComputedStyle(document.body).fontFamily || "sans-serif";
  const text = (
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    weight = 600,
    align: CanvasTextAlign = "left",
  ) => {
    g.font = `${weight} ${size}px ${font}`;
    g.fillStyle = color;
    g.textAlign = align;
    g.fillText(value, x, y);
  };
  const name = recapMonthName(recap.month);
  text("RETROSPECTIVA DO MÊS", 96, 170, 32, p.accent, 700);
  text(`Meu ${name}`, 96, 280, 104, p.text, 750);
  const rows: [string, string, string][] = [
    ["Entrou", brl(recap.income), p.income],
    ["Saiu", brl(recap.expenses), p.expense],
    [
      recap.balance >= 0 ? "Sobrou" : "Faltou",
      brl(Math.abs(recap.balance)),
      p.text,
    ],
  ];
  rows.forEach(([label, value, color], i) => {
    const y = 450 + i * 130;
    text(label, 96, y, 40, p.muted, 500);
    text(value, W - 96, y, 64, color, 700, "right");
  });
  g.fillStyle = p.rule;
  g.fillRect(96, 780, W - 192, 3);
  if (recap.biggest) {
    text("Maior gasto", 96, 870, 36, p.muted, 500);
    text(brl(recap.biggest.amount), W - 96, 870, 44, p.text, 700, "right");
    text(recap.biggest.description.slice(0, 34), 96, 930, 40, p.text, 600);
  }
  // The closing line, wrapped to the card's width.
  g.font = `600 46px ${font}`;
  const lines: string[] = [];
  for (const word of recap.line.split(" ")) {
    const last = lines[lines.length - 1];
    if (last && g.measureText(`${last} ${word}`).width < W - 192)
      lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  lines
    .slice(0, 3)
    .forEach((line, i) => text(line, 96, 1070 + i * 62, 46, p.accent, 650));
  text("Oika · finanças da casa", 96, H - 90, 30, p.muted, 500);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(Error("Sem imagem."))),
      "image/png",
    ),
  );
}

/**
 * The story: full screen on the phone, a tall card on the computer. Tap the
 * right side or swipe left for the next card, the left side or swipe right to
 * go back, swipe down or Esc to close. Arrow keys and the buttons below work
 * too, and motion stops when the system asks for less of it.
 */
export function RecapStories({
  recap,
  onClose,
}: {
  recap: MonthRecap;
  onClose: () => void;
}) {
  const ink = useInk(),
    theme = useTheme(),
    slides = slidesOf(recap, ink),
    [index, setIndex] = useState(0),
    [direction, setDirection] = useState<"next" | "prev">("next"),
    [notice, setNotice] = useState(""),
    [sharing, setSharing] = useState(false),
    dialog = useRef<HTMLDivElement>(null),
    close = useRef(onClose),
    touch = useRef<{ x: number; y: number } | null>(null);
  const name = recapMonthName(recap.month),
    last = index === slides.length - 1;
  const go = (to: number) => {
    const next = Math.max(0, Math.min(slides.length - 1, to));
    if (next === index) return;
    setDirection(next > index ? "next" : "prev");
    setIndex(next);
    setNotice("");
  };
  // The keyboard listener lives for the whole story: it reads the latest ones.
  const step = useRef(go),
    indexRef = useRef(index);
  useEffect(() => {
    close.current = onClose;
    step.current = go;
    indexRef.current = index;
  });
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.current?.querySelector<HTMLElement>("[data-initial-focus]")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
      else if (e.key === "ArrowRight") step.current(indexRef.current + 1);
      else if (e.key === "ArrowLeft") step.current(indexRef.current - 1);
      else if (e.key === "Tab" && dialog.current) {
        const items = dialog.current.querySelectorAll<HTMLElement>(
          "button:not(:disabled)",
        );
        const first = items[0],
          end = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          end?.focus();
        } else if (!e.shiftKey && document.activeElement === end) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      document.body.style.overflow = overflow;
      previous?.focus?.();
    };
  }, []);

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a, select")) return;
    touch.current = { x: e.clientX, y: e.clientY };
  };
  const up = (e: ReactPointerEvent<HTMLDivElement>) => {
    const start = touch.current;
    touch.current = null;
    if (!start) return;
    const dx = e.clientX - start.x,
      dy = e.clientY - start.y;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy))
      go(index + (dx < 0 ? 1 : -1));
    else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) onClose();
    else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
      const box = e.currentTarget.getBoundingClientRect();
      go(index + (e.clientX - box.left < box.width * 0.3 ? -1 : 1));
    }
  };

  async function shareImage() {
    setSharing(true);
    try {
      const blob = await recapImage(recap, theme),
        file = new File([blob], `oika-${recap.month}.png`, {
          type: "image/png",
        });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `Meu ${name} no Oika` });
        return;
      }
      // No sharing of files here: the image is saved instead.
      const url = URL.createObjectURL(blob),
        link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice("Imagem salva no aparelho.");
    } catch (e) {
      if ((e as DOMException).name !== "AbortError")
        setNotice("Não deu para gerar a imagem agora.");
    } finally {
      setSharing(false);
    }
  }
  async function shareText() {
    const text = recapText(recap);
    if (typeof navigator.share === "function")
      try {
        await navigator.share({ title: `Meu ${name} no Oika`, text });
        return;
      } catch (e) {
        if ((e as DOMException).name === "AbortError") return;
      }
    try {
      await navigator.clipboard.writeText(text);
      setNotice("Texto copiado. É só colar na conversa.");
    } catch {
      setNotice("Não foi possível copiar o texto.");
    }
  }

  const slide = slides[index];
  return createPortal(
    <div
      className="recap-stories"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialog}
        className="recap-frame"
        data-tone={slide.tone}
        role="dialog"
        aria-modal="true"
        aria-label={`Retrospectiva de ${name}`}
      >
        <div className="recap-top">
          <div className="recap-progress" aria-hidden="true">
            {slides.map((s, i) => (
              <i
                key={s.id}
                className={i < index ? "done" : i === index ? "now" : ""}
              />
            ))}
          </div>
          <div className="recap-top-row">
            <span>Oika · {capital(name)}</span>
            <button
              type="button"
              className="recap-close"
              aria-label="Fechar a retrospectiva"
              onClick={onClose}
            >
              <X size={20} />
            </button>
          </div>
        </div>
        <p className="sr-only" aria-live="polite">
          Cartão {index + 1} de {slides.length}: {slide.label}
        </p>
        <div
          key={slide.id}
          className="recap-slide"
          data-direction={direction}
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={() => (touch.current = null)}
        >
          {slide.body}
          {last && (
            <div className="recap-share" style={rise(3)}>
              <Button onClick={shareImage} disabled={sharing}>
                <ImageIcon size={16} aria-hidden="true" /> Compartilhar imagem
              </Button>
              <Button variant="outline" onClick={shareText}>
                <Send size={16} aria-hidden="true" /> Compartilhar texto
              </Button>
              {notice && (
                <p className="recap-notice" role="status">
                  {notice}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="recap-nav">
          <button
            type="button"
            aria-label="Cartão anterior"
            disabled={index === 0}
            onClick={() => go(index - 1)}
          >
            <ChevronLeft size={22} />
          </button>
          <span aria-hidden="true">
            {index + 1} / {slides.length}
          </span>
          {last ? (
            <button type="button" className="recap-done" onClick={onClose}>
              Fechar
            </button>
          ) : (
            <button
              type="button"
              aria-label="Próximo cartão"
              data-initial-focus
              onClick={() => go(index + 1)}
            >
              <ChevronRight size={22} />
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * On the overview, in the first seven days of a month: "Seu novembro", which
 * opens the story. Dismissing it hides it on this device until next month.
 */
export function MonthRecapCard({
  state,
  today,
}: {
  state: State;
  today: string;
}) {
  const month = recapToOffer(state, today),
    [hidden, setHidden] = useState<string | null | undefined>(undefined),
    [open, setOpen] = useState(false);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem(DISMISSED));
    } catch {
      setHidden(null);
    }
  }, []);
  if (!month || hidden === undefined || hidden === month) return null;
  const name = recapMonthName(month);
  return (
    <section className="panel recap-card" aria-labelledby="recap-card-title">
      <span className="recap-card-icon" aria-hidden="true">
        <Sparkles size={22} />
      </span>
      <div className="recap-card-text">
        <small>Retrospectiva do mês</small>
        <h2 id="recap-card-title">Seu {name}</h2>
        <p>Quanto entrou, saiu e sobrou, o maior gasto e a meta mais perto.</p>
      </div>
      <Button onClick={() => setOpen(true)}>
        Ver retrospectiva <ArrowRight size={15} aria-hidden="true" />
      </Button>
      <button
        type="button"
        className="recap-card-close"
        aria-label={`Dispensar a retrospectiva de ${name}`}
        onClick={() => {
          setHidden(month);
          try {
            localStorage.setItem(DISMISSED, month);
          } catch {}
        }}
      >
        <X size={16} />
      </button>
      {open && (
        <RecapStories
          recap={monthRecap(state, month, today)}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}

/** In Relatórios: the story of any past month. */
export function MonthRecapLauncher({
  state,
  month,
  today,
}: {
  state: State;
  month: string;
  today: string;
}) {
  const months = recapMonths(state, today),
    [picked, setPicked] = useState<string | null>(null),
    [open, setOpen] = useState(false);
  if (!months.length) return null;
  // The month chosen on the page when it is a past one, the last one otherwise.
  const chosen =
    picked && months.includes(picked)
      ? picked
      : months.includes(month)
        ? month
        : months[0];
  return (
    <section
      className="panel recap-launcher"
      aria-labelledby="recap-launcher-title"
    >
      <div className="recap-launcher-text">
        <h2 id="recap-launcher-title">
          <Wallet size={16} aria-hidden="true" /> Retrospectiva do mês
        </h2>
        <p>
          Entrou, saiu e sobrou, o maior gasto, as categorias que mais mudaram e
          a meta mais perto.
        </p>
      </div>
      <label className="recap-launcher-month">
        Mês
        <select value={chosen} onChange={(e) => setPicked(e.target.value)}>
          {months.map((m) => (
            <option key={m} value={m}>
              {capital(recapMonthName(m))} de {m.slice(0, 4)}
            </option>
          ))}
        </select>
      </label>
      <Button onClick={() => setOpen(true)}>Ver retrospectiva</Button>
      {open && (
        <RecapStories
          recap={monthRecap(state, chosen, today)}
          onClose={() => setOpen(false)}
        />
      )}
    </section>
  );
}
