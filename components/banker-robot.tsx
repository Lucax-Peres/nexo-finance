"use client";
import { useEffect, useRef, type CSSProperties } from "react";

export type BankerMood = "idle" | "typing" | "shy" | "busy" | "nope";

const vars = (values: Record<string, string | number>) =>
  values as CSSProperties;

// Scattered around the stage; the robot stays clear in the middle.
const coins = [
  { x: "8%", y: "15%", s: 34, d: "3.4s", delay: "-0.6s" },
  { x: "84%", y: "10%", s: 26, d: "4.2s", delay: "-1.8s", far: true },
  { x: "6%", y: "57%", s: 22, d: "3.8s", delay: "-2.4s", far: true },
  { x: "86%", y: "52%", s: 38, d: "4.6s", delay: "-0.2s" },
  { x: "73%", y: "85%", s: 24, d: "3.6s", delay: "-1.2s", far: true },
  { x: "16%", y: "86%", s: 30, d: "4s", delay: "-3s" },
];
const bills = [
  { x: "3%", s: 58, r: "-12deg", d: "15s", delay: "-2s", rest: "34cqh" },
  {
    x: "23%",
    s: 42,
    r: "18deg",
    d: "19s",
    delay: "-11s",
    rest: "6cqh",
    far: true,
  },
  {
    x: "68%",
    s: 46,
    r: "-24deg",
    d: "17s",
    delay: "-7s",
    rest: "72cqh",
    far: true,
  },
  { x: "86%", s: 62, r: "10deg", d: "14s", delay: "-9s", rest: "28cqh" },
];

function Coin() {
  return (
    <svg viewBox="0 0 40 40">
      <circle
        cx="20"
        cy="20"
        r="19"
        fill="url(#bk-gold)"
        stroke="#c47f1c"
        strokeWidth="1.5"
      />
      <circle
        cx="20"
        cy="20"
        r="14"
        fill="none"
        stroke="#fff6d8"
        strokeOpacity="0.55"
        strokeWidth="1.2"
      />
      <text
        x="20"
        y="24.6"
        textAnchor="middle"
        fontSize="12.5"
        fontWeight="800"
        fill="#8a5410"
      >
        R$
      </text>
    </svg>
  );
}
function Bill() {
  return (
    <svg viewBox="0 0 72 40">
      <rect
        x="1"
        y="1"
        width="70"
        height="38"
        rx="6"
        fill="url(#bk-mint)"
        stroke="#0e8a5f"
        strokeWidth="1.5"
      />
      <rect
        x="6"
        y="6"
        width="60"
        height="28"
        rx="3"
        fill="none"
        stroke="#0e8a5f"
        strokeOpacity="0.45"
      />
      <circle
        cx="36"
        cy="20"
        r="9.5"
        fill="#0e8a5f"
        fillOpacity="0.2"
        stroke="#0e8a5f"
        strokeOpacity="0.6"
      />
      <text
        x="36"
        y="24"
        textAnchor="middle"
        fontSize="10.5"
        fontWeight="800"
        fill="#0b6748"
      >
        R$
      </text>
      <circle cx="12" cy="20" r="2" fill="#0e8a5f" fillOpacity="0.5" />
      <circle cx="60" cy="20" r="2" fill="#0e8a5f" fillOpacity="0.5" />
    </svg>
  );
}

/**
 * Decorative animated stage for the login screen: "Nex", the household's
 * banker robot. Eyes follow the pointer, the hat drops over them while a
 * password is typed, and money drifts around. Purely visual (aria-hidden).
 */
export default function BankerStage({
  mood,
  line,
}: {
  mood: BankerMood;
  line: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = root.current;
    if (!node || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    let frame = 0;
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    const move = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = node.getBoundingClientRect(),
          x = box.left + box.width / 2,
          y = box.top + box.height * 0.42;
        node.style.setProperty(
          "--lx",
          clamp((event.clientX - x) / (window.innerWidth / 2)).toFixed(3),
        );
        node.style.setProperty(
          "--ly",
          clamp((event.clientY - y) / (window.innerHeight / 2)).toFixed(3),
        );
        node.dataset.tracking = "1";
      });
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => {
      window.removeEventListener("pointermove", move);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div ref={root} className={`banker ${mood}`} aria-hidden="true">
      <svg width="0" height="0" className="banker-defs">
        <defs>
          <linearGradient id="bk-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#ffe9a8" />
            <stop offset="1" stopColor="#f2a437" />
          </linearGradient>
          <linearGradient id="bk-mint" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#8af5c8" />
            <stop offset="1" stopColor="#2fbf86" />
          </linearGradient>
          <linearGradient id="bk-head" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#86f6e9" />
            <stop offset="1" stopColor="#25bdb0" />
          </linearGradient>
          <linearGradient id="bk-body" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5fe9da" />
            <stop offset="1" stopColor="#1aa79c" />
          </linearGradient>
          <linearGradient id="bk-dark" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#17283d" />
            <stop offset="1" stopColor="#0a1423" />
          </linearGradient>
          <linearGradient id="bk-hat" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#2a3d5c" />
            <stop offset="1" stopColor="#0d1728" />
          </linearGradient>
          <radialGradient id="bk-jet">
            <stop offset="0" stopColor="#d9fffb" />
            <stop offset="0.5" stopColor="#31d7cb" />
            <stop offset="1" stopColor="#31d7cb" stopOpacity="0" />
          </radialGradient>
          <clipPath id="bk-eye-l">
            <circle cx="166" cy="182" r="22" />
          </clipPath>
          <clipPath id="bk-eye-r">
            <circle cx="234" cy="182" r="22" />
          </clipPath>
        </defs>
      </svg>
      <div className="banker-grid" />
      <div className="banker-glow" />
      <div className="banker-ring" />
      <div className="banker-ring second" />
      <div className="banker-money">
        {bills.map((b, i) => (
          <span
            key={`bill-${i}`}
            className={b.far ? "bk-bill far" : "bk-bill"}
            style={vars({
              "--x": b.x,
              "--s": `${b.s}px`,
              "--r": b.r,
              "--d": b.d,
              "--delay": b.delay,
              "--rest": b.rest,
            })}
          >
            <Bill />
          </span>
        ))}
        {coins.map((c, i) => (
          <span
            key={`coin-${i}`}
            className={c.far ? "bk-coin far" : "bk-coin"}
            style={vars({
              "--x": c.x,
              "--y": c.y,
              "--s": `${c.s}px`,
              "--d": c.d,
              "--delay": c.delay,
            })}
          >
            <Coin />
          </span>
        ))}
      </div>
      <p key={line} className="banker-bubble">
        {line}
      </p>
      <div className="banker-figure">
        <svg className="banker-svg" viewBox="0 0 400 470">
          <ellipse className="bk-shadow" cx="200" cy="452" rx="86" ry="10" />
          <g className="bk-bot">
            <ellipse
              className="bk-jet"
              cx="200"
              cy="420"
              rx="34"
              ry="10"
              fill="url(#bk-jet)"
            />
            <path d="M174 392h52l-9 16h-34z" fill="#12798a" />

            <g className="bk-arm-left">
              <path
                d="M132 296Q90 300 80 342"
                fill="none"
                stroke="url(#bk-body)"
                strokeWidth="24"
                strokeLinecap="round"
              />
              <g className="bk-fan">
                {["-30deg", "0deg", "30deg"].map((angle) => (
                  <g
                    key={angle}
                    className="bk-note"
                    style={vars({ "--a": angle })}
                  >
                    <rect
                      x="62"
                      y="268"
                      width="36"
                      height="70"
                      rx="5"
                      fill="url(#bk-mint)"
                      stroke="#0e8a5f"
                      strokeWidth="1.5"
                    />
                    <rect
                      x="67"
                      y="273"
                      width="26"
                      height="60"
                      rx="3"
                      fill="none"
                      stroke="#0e8a5f"
                      strokeOpacity="0.45"
                    />
                    <circle
                      cx="80"
                      cy="298"
                      r="9"
                      fill="#0e8a5f"
                      fillOpacity="0.2"
                      stroke="#0e8a5f"
                      strokeOpacity="0.6"
                    />
                    <text
                      x="80"
                      y="302"
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight="800"
                      fill="#0b6748"
                    >
                      R$
                    </text>
                  </g>
                ))}
              </g>
              <circle
                cx="80"
                cy="346"
                r="17"
                fill="#f1fffd"
                stroke="#12798a"
                strokeWidth="3"
              />
            </g>

            <g className="bk-arm-right">
              <path
                d="M268 296Q316 292 320 248"
                fill="none"
                stroke="url(#bk-body)"
                strokeWidth="24"
                strokeLinecap="round"
              />
              <circle
                cx="320"
                cy="244"
                r="17"
                fill="#f1fffd"
                stroke="#12798a"
                strokeWidth="3"
              />
            </g>
            <g className="bk-toss">
              <g className="bk-toss-coin">
                <circle
                  cx="320"
                  cy="213"
                  r="13"
                  fill="url(#bk-gold)"
                  stroke="#c47f1c"
                  strokeWidth="1.5"
                />
                <text
                  x="320"
                  y="217"
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="800"
                  fill="#8a5410"
                >
                  R$
                </text>
              </g>
            </g>

            <rect x="182" y="248" width="36" height="20" fill="#12798a" />
            <rect
              x="120"
              y="262"
              width="160"
              height="134"
              rx="44"
              fill="url(#bk-body)"
              stroke="#12798a"
              strokeWidth="3"
            />
            <rect
              x="144"
              y="298"
              width="112"
              height="76"
              rx="18"
              fill="url(#bk-dark)"
            />
            <circle
              cx="200"
              cy="336"
              r="25"
              fill="#0a1423"
              stroke="#f8b86c"
              strokeWidth="3"
            />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
              <line
                key={angle}
                x1="200"
                y1="315"
                x2="200"
                y2="319"
                stroke="#f8b86c"
                strokeOpacity="0.7"
                strokeWidth="2"
                strokeLinecap="round"
                transform={`rotate(${angle} 200 336)`}
              />
            ))}
            <g className="bk-dial">
              {[0, 120, 240].map((angle) => (
                <line
                  key={angle}
                  x1="200"
                  y1="336"
                  x2="200"
                  y2="321"
                  stroke="#ffd98a"
                  strokeWidth="4"
                  strokeLinecap="round"
                  transform={`rotate(${angle} 200 336)`}
                />
              ))}
              <circle cx="200" cy="336" r="7" fill="#f8b86c" />
            </g>
            <circle
              className="bk-led one"
              cx="176"
              cy="385"
              r="4"
              fill="#0a1423"
            />
            <circle
              className="bk-led two"
              cx="200"
              cy="385"
              r="4"
              fill="#0a1423"
            />
            <circle
              className="bk-led three"
              cx="224"
              cy="385"
              r="4"
              fill="#0a1423"
            />

            <g className="bk-tie">
              <path
                d="M200 272l-28-15v30z"
                fill="#a69aef"
                stroke="#6f61cf"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M200 272l28-15v30z"
                fill="#a69aef"
                stroke="#6f61cf"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <circle
                cx="200"
                cy="272"
                r="7"
                fill="#8577e0"
                stroke="#6f61cf"
                strokeWidth="2"
              />
            </g>

            <g className="bk-head">
              <circle
                cx="106"
                cy="186"
                r="15"
                fill="#1aa79c"
                stroke="#12798a"
                strokeWidth="3"
              />
              <circle
                cx="294"
                cy="186"
                r="15"
                fill="#1aa79c"
                stroke="#12798a"
                strokeWidth="3"
              />
              <rect
                x="108"
                y="116"
                width="184"
                height="138"
                rx="54"
                fill="url(#bk-head)"
                stroke="#12798a"
                strokeWidth="3"
              />
              <rect
                x="126"
                y="138"
                width="148"
                height="94"
                rx="38"
                fill="url(#bk-dark)"
              />

              <circle cx="166" cy="182" r="22" fill="#f4fbff" />
              <circle cx="234" cy="182" r="22" fill="#f4fbff" />
              <g className="bk-pupils">
                <circle cx="166" cy="182" r="12" fill="#0a1423" />
                <circle cx="170" cy="177" r="4" fill="#fff" />
                <circle cx="234" cy="182" r="12" fill="#0a1423" />
                <circle cx="238" cy="177" r="4" fill="#fff" />
              </g>
              <g clipPath="url(#bk-eye-l)">
                <rect
                  className="bk-lid"
                  x="144"
                  y="160"
                  width="44"
                  height="44"
                  fill="#25bdb0"
                />
              </g>
              <g clipPath="url(#bk-eye-r)">
                <rect
                  className="bk-lid"
                  x="212"
                  y="160"
                  width="44"
                  height="44"
                  fill="#25bdb0"
                />
              </g>

              <circle
                cx="234"
                cy="182"
                r="26"
                fill="#fff"
                fillOpacity="0.06"
                stroke="#f8b86c"
                strokeWidth="3"
              />
              <path
                d="M257 196q20 22 8 58"
                fill="none"
                stroke="#f8b86c"
                strokeWidth="2"
                strokeLinecap="round"
                strokeDasharray="1 5"
              />

              <ellipse
                cx="141"
                cy="210"
                rx="7"
                ry="4"
                fill="#f47ba0"
                fillOpacity="0.55"
              />
              <ellipse
                cx="259"
                cy="210"
                rx="7"
                ry="4"
                fill="#f47ba0"
                fillOpacity="0.55"
              />
              <path
                className="bk-smile"
                d="M187 214q13 10 26 0"
                fill="none"
                stroke="#63ecdc"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <path
                className="bk-frown"
                d="M188 221q12-9 24 0"
                fill="none"
                stroke="#63ecdc"
                strokeWidth="4"
                strokeLinecap="round"
              />

              <g className="bk-hat">
                <rect
                  x="142"
                  y="46"
                  width="116"
                  height="74"
                  rx="10"
                  fill="url(#bk-hat)"
                  stroke="#07101d"
                  strokeWidth="2"
                />
                <rect
                  x="153"
                  y="56"
                  width="8"
                  height="34"
                  rx="4"
                  fill="#fff"
                  fillOpacity="0.1"
                />
                <rect x="142" y="97" width="116" height="15" fill="#f8b86c" />
                <circle
                  cx="236"
                  cy="104.5"
                  r="9"
                  fill="url(#bk-gold)"
                  stroke="#c47f1c"
                  strokeWidth="1.5"
                />
                <rect
                  x="112"
                  y="112"
                  width="176"
                  height="14"
                  rx="7"
                  fill="url(#bk-hat)"
                  stroke="#07101d"
                  strokeWidth="2"
                />
              </g>
            </g>
          </g>
        </svg>
      </div>
    </div>
  );
}
