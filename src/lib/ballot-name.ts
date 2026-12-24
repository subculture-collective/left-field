const SUFFIX = "(?:Jr|Sr|II|III|IV)\\.?";
const FLIPPED = new RegExp(`^([^,]+), (?!${SUFFIX}$)(?:(${SUFFIX}), )?(.+)$`, "i"), LAST = new RegExp(`(?<= )Mc([a-z])(?=[a-z]*(?:,? ${SUFFIX})?$)`);
const titled = (name: string): string => name.toLowerCase().replace(/(^|[\s.\-'’"“(])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
  .replace(/\bMc([a-z])/g, (_, letter: string) => `Mc${letter.toUpperCase()}`).replace(/\b(Ii|Iii|Iv)\b/g, (numeral) => numeral.toUpperCase());

/** A name as people write it. States print some in capitals and some with the last name first. */
export function ballotName(printed: string): string {
  const flipped = FLIPPED.exec(printed.trim()), name = (flipped ? [flipped[3], flipped[1], flipped[2]].filter(Boolean).join(" ") : printed).replace(/\s+/g, " ").trim();
  return /[a-z]{2}/.test(name) ? name.replace(/\b(?![IVX]+\b)[A-Z][A-Z'’-]{3,}\b/g, titled).replace(LAST, (_, letter: string) => `Mc${letter.toUpperCase()}`) : titled(name);
}
