"use client";
import { useEffect, useState } from "react";
import { Check, Copy, Send } from "lucide-react";
import { Button } from "./ui/button";
import Sheet from "./sheet";
import { brl } from "@/lib/money";
import {
  formatPixKey,
  pixPayload,
  pixTypeLabel,
  type PixKeyType,
} from "@/lib/pix";

/** The QR Code, always dark on white so any bank app can read it. */
export function PixQr({ code, label }: { code: string; label: string }) {
  const [shape, setShape] = useState<{ d: string; size: number } | null>(null);
  useEffect(() => {
    let alive = true;
    // The encoder loads only when a code is shown.
    void import("@/lib/qr").then(({ qrMatrix, qrPath }) => {
      if (!alive) return;
      const matrix = qrMatrix(code);
      setShape({ d: qrPath(matrix), size: matrix.length + 8 });
    });
    return () => {
      alive = false;
    };
  }, [code]);
  return (
    <div className="pix-qr">
      {shape ? (
        <svg
          viewBox={`0 0 ${shape.size} ${shape.size}`}
          role="img"
          aria-label={label}
          shapeRendering="crispEdges"
        >
          <rect width={shape.size} height={shape.size} fill="#ffffff" />
          <path d={shape.d} fill="#000000" />
        </svg>
      ) : (
        <span className="pix-qr-loading" aria-hidden="true" />
      )}
    </div>
  );
}

/**
 * "Pagar com Pix": the static BR Code for the exact amount of the settlement,
 * as a QR Code and as "Pix copia e cola". The person who owes pays in their
 * bank app and taps "Já paguei"; the one who receives can show the code and
 * tap "Já recebi". Either way only the settlement is noted here.
 */
export default function PixPaySheet({
  amount,
  receiver,
  payer,
  viewerPays,
  pix,
  busy,
  onDone,
  onClose,
  notify,
}: {
  amount: number;
  /** First name shown on screen and the full name carried in the code. */
  receiver: { label: string; fullName: string };
  payer: string;
  viewerPays: boolean;
  pix: { key: string; type: PixKeyType; city?: string };
  busy: boolean;
  onDone: () => void;
  onClose: () => void;
  notify: (text: string) => void;
}) {
  const code = pixPayload({
    key: pix.key,
    name: receiver.fullName,
    city: pix.city,
    amount,
  });
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      notify("Código Pix copiado. Cole no app do banco, em Pix copia e cola.");
    } catch {
      notify("Não deu para copiar. Toque no código e copie à mão.");
    }
  }
  async function send() {
    try {
      await navigator.share({ text: code });
    } catch (e) {
      if ((e as DOMException).name !== "AbortError") await copy();
    }
  }
  return (
    <Sheet
      title={viewerPays ? "Pagar com Pix" : "Receber com Pix"}
      onClose={onClose}
      className="pix-sheet"
    >
      <p className="pix-who">
        {viewerPays ? (
          <span>
            Para <strong>{receiver.label}</strong>
          </span>
        ) : (
          <span>
            De <strong>{payer}</strong> para você
          </span>
        )}
        <span className="pix-amount">{brl(amount)}</span>
      </p>
      <p className="pix-help">
        {viewerPays
          ? "No app do banco, escolha Pix e leia o QR Code ou use o Pix copia e cola. O valor já vai preenchido."
          : `Mostre o QR Code para ${payer} ou envie o código Pix.`}
      </p>
      <PixQr code={code} label={`QR Code do Pix para ${receiver.label}`} />
      <div className="pix-copy">
        <label htmlFor="pix-code">Pix copia e cola</label>
        <textarea
          id="pix-code"
          readOnly
          rows={3}
          value={code}
          onFocus={(e) => e.currentTarget.select()}
        />
        <div className="pix-copy-actions">
          <Button
            type="button"
            variant="outline"
            onClick={copy}
            data-initial-focus
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            {copied ? "Copiado" : "Copiar código"}
          </Button>
          {!viewerPays &&
            typeof navigator !== "undefined" &&
            "share" in navigator && (
              <Button type="button" variant="outline" onClick={send}>
                <Send size={15} /> Enviar código
              </Button>
            )}
        </div>
      </div>
      <p className="pix-key">
        {viewerPays ? `Chave de ${receiver.label}` : "Sua chave"} ·{" "}
        {pixTypeLabel[pix.type]}: <span>{formatPixKey(pix)}</span>
      </p>
      <Button className="pix-done" disabled={busy} onClick={onDone}>
        <Check size={16} /> {viewerPays ? "Já paguei" : "Já recebi"}
      </Button>
      <p className="pix-note">
        {viewerPays ? "“Já paguei”" : "“Já recebi”"} registra o acerto no Oika.
        O dinheiro só sai pelo app do banco.
      </p>
    </Sheet>
  );
}
