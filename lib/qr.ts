import { create } from "qrcode";

/**
 * A QR Code as rows of dark (true) and light modules, from the `qrcode`
 * package the app already uses for two-factor setup. Level M survives a
 * scratched screen and keeps a Pix code small.
 */
export function qrMatrix(text: string) {
  const { modules } = create(text, { errorCorrectionLevel: "M" });
  return Array.from({ length: modules.size }, (_, row) =>
    Array.from({ length: modules.size }, (_, col) =>
      Boolean(modules.get(row, col)),
    ),
  );
}

/** One SVG path for the dark modules, offset by the quiet zone, in module units. */
export function qrPath(matrix: boolean[][], margin = 4) {
  let d = "";
  matrix.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let run = 1;
      while (row[x + run]) run++;
      d += `M${x + margin} ${y + margin}h${run}v1h-${run}z`;
      x += run - 1;
    }
  });
  return d;
}
