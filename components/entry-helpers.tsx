"use client";
import { useRef, useState } from "react";
import { Camera, Paperclip, QrCode, X } from "@/components/icons";
import type { FrequentEntry } from "@/lib/quick-entry";
import { compressImage, readQrCode } from "@/lib/image-tools";
import { apiRequest } from "@/lib/api-client";
import { brl } from "@/lib/money";

/** Shrinks the photo on the phone and stores it; returns the receipt id. */
async function uploadReceipt(file: File) {
  const image = await compressImage(file);
  const { id } = await apiRequest<{ id: string }>("/api/receipts", {
    method: "POST",
    body: JSON.stringify({ image }),
  });
  return id;
}

export type ScannedReceipt = {
  store?: string;
  amount?: number;
  date?: string;
  month?: string;
};

/**
 * The top of "Novo lançamento" on the phone: the usual entries as one-tap
 * shortcuts, reading a store receipt's QR code, and attaching a photo of it.
 */
export default function EntryHelpers({
  frequent,
  online,
  receiptId,
  onPick,
  onScan,
  onReceipt,
  onError,
}: {
  frequent: FrequentEntry[];
  /** Signed in: the QR lookup and receipt photos need the server. */
  online: boolean;
  receiptId?: string;
  onPick: (entry: FrequentEntry) => void;
  onScan: (receipt: ScannedReceipt) => void;
  onReceipt: (id: string | undefined) => void;
  onError: (message: string) => void;
}) {
  const qrInput = useRef<HTMLInputElement>(null),
    photoInput = useRef<HTMLInputElement>(null),
    [working, setWorking] = useState<"" | "qr" | "photo">("");

  async function scan(file?: File) {
    if (!file) return;
    setWorking("qr");
    try {
      const text = await readQrCode(file);
      if (!text)
        throw Error(
          "Não encontrei o QR code. Tire a foto mais de perto, com a nota reta e bem iluminada.",
        );
      onScan(
        await apiRequest<ScannedReceipt>("/api/nfce", {
          method: "POST",
          body: JSON.stringify({ text }),
        }),
      );
    } catch (error) {
      onError(error instanceof Error ? error.message : "Não foi possível ler a nota.");
    } finally {
      setWorking("");
      if (qrInput.current) qrInput.current.value = "";
    }
  }
  async function attach(file?: File) {
    if (!file) return;
    setWorking("photo");
    try {
      onReceipt(await uploadReceipt(file));
    } catch (error) {
      onError(
        error instanceof Error ? error.message : "Não foi possível anexar a foto.",
      );
    } finally {
      setWorking("");
      if (photoInput.current) photoInput.current.value = "";
    }
  }

  return (
    <div className="entry-helpers">
      {frequent.length > 0 && (
        <div className="entry-frequent" aria-label="Lançamentos frequentes">
          <span>Frequentes</span>
          <div className="entry-chips">
            {frequent.map((f) => (
              <button
                key={`${f.description}-${f.type}`}
                type="button"
                className={f.type === "income" ? "in" : undefined}
                onClick={() => onPick(f)}
              >
                <strong>{f.description}</strong>
                <small>
                  {f.type === "income" ? "+" : ""}
                  {brl(f.amount)}
                </small>
              </button>
            ))}
          </div>
        </div>
      )}
      {online && (
        <div className="entry-capture">
          <button
            type="button"
            disabled={Boolean(working)}
            onClick={() => qrInput.current?.click()}
          >
            <QrCode size={16} aria-hidden="true" />
            {working === "qr" ? "Lendo a nota…" : "Ler QR da nota"}
          </button>
          {receiptId ? (
            <span className="entry-attached">
              <Paperclip size={15} aria-hidden="true" />
              Comprovante anexado
              <button
                type="button"
                aria-label="Tirar o comprovante"
                onClick={() => onReceipt(undefined)}
              >
                <X size={14} />
              </button>
            </span>
          ) : (
            <button
              type="button"
              disabled={Boolean(working)}
              onClick={() => photoInput.current?.click()}
            >
              <Camera size={16} aria-hidden="true" />
              {working === "photo" ? "Enviando…" : "Foto do comprovante"}
            </button>
          )}
          <input
            ref={qrInput}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            aria-label="Foto do QR code da nota"
            onChange={(e) => scan(e.target.files?.[0])}
          />
          <input
            ref={photoInput}
            type="file"
            accept="image/*"
            capture="environment"
            hidden
            aria-label="Foto do comprovante"
            onChange={(e) => attach(e.target.files?.[0])}
          />
        </div>
      )}
    </div>
  );
}

/** "Anexar comprovante" on a saved entry: photo, shrink, upload. */
export function ReceiptButton({
  onUploaded,
  onError,
}: {
  onUploaded: (id: string) => void;
  onError: (message: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null),
    [busy, setBusy] = useState(false);
  async function attach(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      onUploaded(await uploadReceipt(file));
    } catch (error) {
      onError(
        error instanceof Error ? error.message : "Não foi possível anexar a foto.",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <Camera size={15} aria-hidden="true" />
        {busy ? "Enviando…" : "Anexar comprovante"}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        aria-label="Foto do comprovante"
        onChange={(e) => attach(e.target.files?.[0])}
      />
    </>
  );
}
