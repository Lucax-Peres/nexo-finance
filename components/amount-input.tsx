"use client";
import type { ComponentProps } from "react";
import {
  nextTyped,
  readAmount,
  typedFor,
  typedText,
} from "@/lib/amount-input";

type InputProps = Omit<
  ComponentProps<"input">,
  "value" | "defaultValue" | "onChange" | "type"
>;

/**
 * An amount typed like in a banking app (lib/amount-input): digits fill from
 * the cents, a comma closes the reais and a paste is read as written. The
 * form receives the formatted amount ("4.590,00"), which parseAmount reads.
 */
export function AmountInput({
  typed,
  onTyped,
  ...props
}: InputProps & { typed: string; onTyped: (typed: string) => void }) {
  const shown = typedText(typed);
  return (
    <input
      inputMode="decimal"
      autoComplete="off"
      placeholder="0,00"
      {...props}
      value={shown}
      onChange={(e) => onTyped(nextTyped(typed, shown, e.target.value))}
      onPaste={(e) => {
        const cents = readAmount(e.clipboardData.getData("text"));
        if (cents === null) return;
        e.preventDefault();
        onTyped(typedFor(cents));
      }}
    />
  );
}
