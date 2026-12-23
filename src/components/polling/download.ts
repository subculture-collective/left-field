"use client";

/** Saves a file from this page. Nothing is sent anywhere. */
export function saveFile(filename: string, content: Blob): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export const downloadText = (filename: string, text: string, type = "text/plain"): void => saveFile(filename, new Blob([text], { type: `${type};charset=utf-8` }));

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

/** Percent with at most one decimal; NaN and null show as a dash, never as zero. */
export const pct = (value: number | null | undefined, digits = 1): string => (value == null || !Number.isFinite(value) ? "—" : `${value.toFixed(digits)}%`);
export const count = (value: number): string => new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
export const num = (text: string): number => (text.trim() === "" ? NaN : Number(text));
