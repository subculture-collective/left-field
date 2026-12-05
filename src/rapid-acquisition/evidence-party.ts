/** Kept apart from seat-outcome-evidence.ts so the primary-results layer can use it without importing the frozen snapshot. */
export type CountStatus = "certified" | "unofficial";
export type EvidenceParty = "Democratic" | "Republican";

export const evidencePartyOf = (raw: string | undefined): EvidenceParty | null => {
  const key = (raw ?? "").trim().toLowerCase();
  if (/^(d|dem|democrat|democratic|dfl)\b/.test(key) || key.startsWith("democratic")) return "Democratic";
  if (/^(r|rep|gop|republican)\b/.test(key)) return "Republican";
  return null;
};
