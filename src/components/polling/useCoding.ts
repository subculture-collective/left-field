"use client";

import { useState } from "react";

import type { HandCodes } from "@/lib/polling/coding";

/** Which open-ended column is being coded, plus hand codes and the blind second-coder sample. Memory only. */
export function useCoding() {
  const [column, setColumn] = useState("");
  const [hand, setHand] = useState<Record<number, readonly string[]>>({});
  const [blind, setBlind] = useState<Record<number, string>>({});
  return {
    column, hand: hand as HandCodes, blind,
    chooseColumn(next: string) { setColumn(next); setHand({}); setBlind({}); },
    setHandCodes(index: number, codes: readonly string[] | null) { setHand((current) => { const { [index]: removed, ...rest } = current; void removed; return codes === null ? rest : { ...rest, [index]: codes }; }); },
    setBlindCode(index: number, code: string) { setBlind((current) => ({ ...current, [index]: code })); },
    resetHand() { setHand({}); },
  };
}
export type Coding = ReturnType<typeof useCoding>;
