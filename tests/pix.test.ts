import { test } from "node:test";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import {
  crc16,
  formatPixKey,
  parsePixKey,
  pixKeyOf,
  pixKeysSchema,
  pixPayload,
  pixText,
} from "../lib/pix";
import { qrMatrix, qrPath } from "../lib/qr";

// Static BR Code from the Banco Central's "Manual de Padrões para Iniciação do Pix".
const manualExample =
  "00020126580014br.gov.bcb.pix0136123e4567-e12b-12d1-a456-4266554400005204000053039865802BR5913Fulano de Tal6008BRASILIA62070503***63041D3D";

test("pix: CRC16-CCITT confere com o valor de referência e com o exemplo do manual", () => {
  assert.equal(crc16("123456789"), "29B1");
  assert.equal(
    pixPayload({
      key: "123e4567-e12b-12d1-a456-426655440000",
      name: "Fulano de Tal",
      city: "BRASILIA",
    }),
    manualExample,
  );
});

test("pix: copia e cola com o valor exato, nome e cidade sem acento e no tamanho", () => {
  const code = pixPayload({
    key: "ana@example.com",
    name: "Ana Luíza de Souza Conceição Ferreira",
    city: "São José dos Campos",
    amount: 50250,
  });
  assert.match(code, /^000201/);
  assert.ok(code.includes("26370014br.gov.bcb.pix0115ana@example.com"));
  assert.ok(code.includes("5406502.50"));
  // 25 characters for the name, 15 for the city, no accents.
  assert.ok(code.includes("5925Ana Luiza de Souza Concei"));
  assert.ok(code.includes("6015Sao Jose dos Ca"));
  assert.ok(code.includes("62070503***6304"));
  assert.equal(code.slice(-4), crc16(code.slice(0, -4)));
  assert.equal(pixText("D'Ávila & Cia. Ltda.", 25), "D Avila Cia Ltda");
  assert.match(
    pixPayload({ key: "+5565999998888", name: "", amount: 1 }),
    /5909Recebedor6006BRASIL/,
  );
  assert.throws(() => pixPayload({ key: "x", name: "A", amount: 0 }));
  assert.throws(() => pixPayload({ key: "x", name: "A", amount: 10.5 }));
});

test("pix: o QR Code desenhado lê de volta o mesmo código", () => {
  const code = pixPayload({
    key: "52998224725",
    name: "Lucas",
    city: "Cuiabá",
    amount: 12345,
  });
  const matrix = qrMatrix(code),
    margin = 4,
    scale = 4,
    side = (matrix.length + margin * 2) * scale,
    pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  matrix.forEach((row, y) =>
    row.forEach((dark, x) => {
      if (!dark) return;
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) {
          const at =
            (((y + margin) * scale + dy) * side + (x + margin) * scale + dx) *
            4;
          pixels[at] = pixels[at + 1] = pixels[at + 2] = 0;
        }
    }),
  );
  assert.equal(jsQR(pixels, side, side)?.data, code);
  // The SVG path draws runs of dark modules inside the quiet zone.
  assert.match(
    qrPath([[true, true, false, true]]),
    /^M4 4h2v1h-2zM7 4h1v1h-1z$/,
  );
});

test("pix: chaves CPF, CNPJ, celular +55, e-mail e aleatória; o resto é recusado", () => {
  assert.deepEqual(parsePixKey("529.982.247-25"), {
    type: "cpf",
    key: "52998224725",
  });
  assert.deepEqual(parsePixKey("11.222.333/0001-81"), {
    type: "cnpj",
    key: "11222333000181",
  });
  // Alphanumeric CNPJ (from July 2026): letters count as their code minus 48.
  assert.deepEqual(parsePixKey("12.ABC.345/01DE-35"), {
    type: "cnpj",
    key: "12ABC34501DE35",
  });
  assert.deepEqual(parsePixKey("+55 (65) 99999-8888"), {
    type: "phone",
    key: "+5565999998888",
  });
  assert.deepEqual(parsePixKey("5565999998888"), {
    type: "phone",
    key: "+5565999998888",
  });
  assert.deepEqual(parsePixKey(" Ana.Souza@Example.COM "), {
    type: "email",
    key: "ana.souza@example.com",
  });
  assert.deepEqual(parsePixKey("123E4567-E89B-42D3-A456-426614174000"), {
    type: "evp",
    key: "123e4567-e89b-42d3-a456-426614174000",
  });
  for (const bad of [
    "111.111.111-11",
    "529.982.247-26",
    "11.222.333/0001-82",
    "(65) 99999-8888",
    "+1 202 555 0100",
    "ana@",
    "chave qualquer",
    "",
  ])
    assert.ok("error" in parsePixKey(bad), bad);
  assert.match(
    (parsePixKey("(65) 99999-8888") as { error: string }).error,
    /\+55/,
  );
  assert.equal(
    formatPixKey({ type: "cpf", key: "52998224725" }),
    "529.982.247-25",
  );
  assert.equal(
    formatPixKey({ type: "cnpj", key: "11222333000181" }),
    "11.222.333/0001-81",
  );
  assert.equal(
    formatPixKey({ type: "phone", key: "+5565999998888" }),
    "+55 (65) 99999-8888",
  );
});

test("pix: só chaves já normalizadas, uma por pessoa", () => {
  assert.ok(
    pixKeysSchema.safeParse([
      { slot: 1, key: "52998224725" },
      { slot: 2, key: "ana@example.com", city: "Cuiabá" },
    ]).success,
  );
  assert.ok(
    !pixKeysSchema.safeParse([{ slot: 1, key: "529.982.247-25" }]).success,
  );
  assert.ok(
    !pixKeysSchema.safeParse([
      { slot: 1, key: "52998224725" },
      { slot: 1, key: "ana@example.com" },
    ]).success,
  );
  assert.ok(
    !pixKeysSchema.safeParse([{ slot: 3, key: "52998224725" }]).success,
  );
  assert.deepEqual(pixKeyOf([{ slot: 2, key: "ana@example.com" }], 2), {
    slot: 2,
    key: "ana@example.com",
    type: "email",
  });
  assert.equal(pixKeyOf([{ slot: 2, key: "ana@example.com" }], 1), null);
});
