"use client";

async function draw(file: Blob, maxSide: number) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height)),
    width = Math.max(1, Math.round(bitmap.width * scale)),
    height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { canvas, context, width, height };
}

/**
 * A receipt photo shrunk on the phone (longest side 1600 px, JPEG) so it
 * uploads fast and stays small in the database.
 */
export async function compressImage(file: Blob) {
  for (const [side, quality] of [
    [1600, 0.72],
    [1200, 0.6],
    [900, 0.5],
  ] as const) {
    const { canvas } = await draw(file, side);
    const url = canvas.toDataURL("image/jpeg", quality);
    // ~900 KB once decoded, the server's limit.
    if (url.length < 1_150_000) return url;
  }
  throw Error("A foto é grande demais.");
}

/** The text of a QR code in a photo, trying a few sizes; null if none found. */
export async function readQrCode(file: Blob) {
  const { default: jsQR } = await import("jsqr");
  for (const side of [1000, 1600, 700]) {
    const { context, width, height } = await draw(file, side);
    const found = jsQR(context.getImageData(0, 0, width, height).data, width, height, {
      inversionAttempts: "attemptBoth",
    });
    if (found?.data) return found.data;
  }
  return null;
}
