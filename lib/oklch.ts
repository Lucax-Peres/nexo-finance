/**
 * sRGB ⇄ OKLCH (Björn Ottosson's OKLab), used to derive the light theme from
 * the dark one in a perceptually even way, and to check contrast.
 */
export type Rgb = [number, number, number];
export type Oklch = { l: number; c: number; h: number };

const toLinear = (v: number) => {
  const x = v / 255;
  return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const x = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, x)) * 255);
};

export function rgbToOklch([r, g, b]: Rgb): Oklch {
  const lr = toLinear(r),
    lg = toLinear(g),
    lb = toLinear(b);
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb),
    m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb),
    s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    l: L,
    c: Math.sqrt(A * A + B * B),
    h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360,
  };
}

function oklchToLinear({ l: L, c, h }: Oklch): [number, number, number] {
  const A = c * Math.cos((h * Math.PI) / 180),
    B = c * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3,
    m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3,
    s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** Back to sRGB, lowering the chroma until the colour fits the gamut. */
export function oklchToRgb(color: Oklch): Rgb {
  let c = color.c;
  for (let i = 0; i < 40; i++) {
    const lin = oklchToLinear({ ...color, c });
    if (lin.every((v) => v >= -0.0005 && v <= 1.0005))
      return lin.map(fromLinear) as Rgb;
    c *= 0.92;
  }
  return oklchToLinear({ ...color, c: 0 }).map(fromLinear) as Rgb;
}

/** WCAG relative luminance and contrast ratio. */
export function luminance([r, g, b]: Rgb) {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}
export function contrast(a: Rgb, b: Rgb) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Piecewise-linear interpolation through [x, y] points (x ascending). */
function curve(points: [number, number][], x: number) {
  if (x <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i];
    if (x <= x1) {
      const [x0, y0] = points[i - 1];
      return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  return points[points.length - 1][1];
}

/**
 * Dark-theme lightness → light-theme lightness for neutral colours. The very
 * dark range (page and card backgrounds) becomes the very light range, keeping
 * cards a touch lighter than the page; from borders up to text, the scale is
 * inverted.
 */
const NEUTRAL: [number, number][] = [
  [0.0, 0.94],
  [0.12, 0.955],
  [0.17, 0.968],
  [0.2, 0.985],
  [0.235, 0.999],
  [0.27, 0.955],
  [0.31, 0.915],
  [0.36, 0.865],
  [0.43, 0.78],
  [0.5, 0.68],
  [0.58, 0.585],
  [0.66, 0.5],
  [0.74, 0.43],
  [0.82, 0.36],
  [0.9, 0.29],
  [0.96, 0.235],
  [1.0, 0.205],
];

/** The light-theme counterpart of a dark-theme colour. */
export function lightCounterpart(rgb: Rgb): Rgb {
  const { l, c, h } = rgbToOklch(rgb);
  if (c >= 0.07) {
    // Vivid colours: bright ones (text, lines, buttons) get darker to read on
    // white; deep ones (tinted backgrounds) become soft tints of the same hue.
    if (l >= 0.5)
      return oklchToRgb({ l: 0.5 + (l - 0.5) * 0.18, c: Math.min(c, 0.17), h });
    return oklchToRgb({ l: 0.94 - (0.5 - l) * 0.12, c: Math.min(c * 0.55, 0.07), h });
  }
  // Near white, even a little chroma reads as blue: keep surfaces almost grey.
  // Tints of another hue than the navy base (a teal "selected" state, a rose
  // warning) keep their colour so they still read as tints.
  const L = curve(NEUTRAL, l),
    tint = c >= 0.025 && (h < 225 || h > 290),
    cap = tint
      ? L > 0.93 ? 0.03 : 0.05
      : L > 0.93 ? 0.007 : L > 0.8 ? 0.016 : 0.03;
  return oklchToRgb({ l: L, c: Math.min(c, cap), h });
}

export const hex = ([r, g, b]: Rgb) =>
  "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
export function parseHex(text: string): { rgb: Rgb; alpha: number } {
  let h = text.replace("#", "");
  if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
  const alpha = h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
  return { rgb, alpha };
}
