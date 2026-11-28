"use client";

import { useState, type ChangeEvent } from "react";
import { Button } from "./ui/button";
import type { State, Transaction } from "@/lib/domain";
import { parseQuickCapture } from "@/lib/quick-capture";

type Mutate = (
  action: Record<string, unknown>,
  update: (state: State) => State,
) => Promise<boolean>;

export default function ReceiptCapture({
  state,
  today,
  mutate,
}: {
  state: State;
  today: string;
  mutate: Mutate;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState("");
  const [capture, setCapture] = useState<ReturnType<typeof parseQuickCapture>>(null);

  async function recognize(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
      return setMessage("Use uma imagem JPG, PNG ou WebP.");
    if (file.size > 8 * 1024 * 1024)
      return setMessage("A imagem deve ter até 8 MB.");
    setPreview(URL.createObjectURL(file));
    setBusy(true);
    setMessage("Lendo o documento...");
    try {
      const { createWorker } = await import("tesseract.js");
      const worker = await createWorker("por");
      const result = await worker.recognize(file);
      await worker.terminate();
      const text = result.data.text;
      const total =
        text
          .split(/\r?\n/)
          .reverse()
          .find((line) =>
            /\b(total|valor|pagamento|a pagar)\b/i.test(line) &&
            /\d/.test(line),
          ) ?? text;
      const parsed = parseQuickCapture(total, today, state.rules);
      setCapture(parsed);
      setMessage(
        parsed
          ? "Dados encontrados. Confira antes de salvar."
          : "Não foi possível identificar o valor. Confira o texto ou cadastre manualmente.",
      );
    } catch {
      setMessage("Não foi possível ler esta imagem.");
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!capture) return;
    setBusy(true);
    const tx: Transaction = {
      id: crypto.randomUUID(),
      date: capture.date,
      description: capture.description,
      amount: capture.amount,
      category: capture.category,
      owner: "shared",
      account: "Conta principal",
    };
    if (
      await mutate(
        { action: "transactions", transactions: [tx] },
        (state) => ({ ...state, transactions: [tx, ...state.transactions] }),
      )
    )
      setMessage("Comprovante registrado como lançamento.");
    setBusy(false);
  }

  return (
    <section className="panel settings-card">
      <h2>Captura de comprovante</h2>
      <p>
        Leia uma nota ou recibo no navegador. O valor e a descrição são sempre
        apresentados para confirmação antes do salvamento.
      </p>
      <label>
        Imagem do comprovante
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={recognize}
          disabled={busy}
        />
      </label>
      {preview && (
        <img
          src={preview}
          alt="Prévia do comprovante"
          style={{ maxWidth: 280, maxHeight: 220, objectFit: "contain" }}
        />
      )}
      {capture && (
        <div className="inline-note">
          <strong>{capture.description}</strong>
          <p>
            {new Intl.NumberFormat("pt-BR", {
              style: "currency",
              currency: "BRL",
            }).format(capture.amount / 100)}
          </p>
          <Button disabled={busy} onClick={save}>
            Salvar lançamento
          </Button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
