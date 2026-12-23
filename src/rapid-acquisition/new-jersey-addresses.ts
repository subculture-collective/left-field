/**
 * New Jersey's official candidate lists print each candidate's postal address, sometimes a home address, in a column
 * beside the name. Every retained layout extract of such a list goes through the filter below, so the repository
 * keeps names, parties and votes but no address. It lives apart from the parsers so both the general and the
 * primary adapters can name it without importing each other.
 */

/**
 * The party printed at the end of a candidate's first line. Most are in the usual case ("Democratic"). A party in
 * capitals ("WE THE PEOPLE") is read the way the general-election parser reads the line's last segment: all of it
 * when it stands in the Party column after a gap, and only its last word when the address runs into it, which is
 * how its published results have always read it.
 */
function partyOf(line: string, columns: { address: number; party: number }): string {
  const titled = line.slice(columns.address).match(/(?:^|\s)([A-Z][a-z]+(?: [A-Z][a-z]+)*)$/)?.[1];
  if (titled) return titled;
  const segments = line.trim().split(/\s{2,}/), tail = segments[segments.length - 1]!;
  if (segments.length < 2) return "";
  if (/^\d/.test(tail)) return tail.match(/\b([A-Z]+)$/)?.[1] ?? "";
  return line.trimEnd().length - tail.length >= columns.party - 1 && /^[A-Z][A-Z ]*[A-Z]$/.test(tail) ? tail : "";
}

/**
 * The layout extract without the Address column. A long name pushes the address right, to the first number after
 * it, and a long address runs into the Party column; its later lines sit alone between the name and the county.
 */
export function withoutAddresses(extract: string): string {
  let columns: { address: number; party: number; county: number } | null = null;
  return extract.split("\n").map((raw) => {
    const line = raw.replace(/^\f/, ""), feed = raw.slice(0, raw.length - line.length);
    if (/^Name\s+Address\s+Party\s+County\s/.test(line)) { columns = { address: line.indexOf("Address"), party: line.indexOf("Party"), county: line.indexOf("County") }; return raw; }
    if (!columns || line.trim() === "") return raw;
    if (/^\s/.test(line)) {
      if (line.search(/\S/) >= columns.county) return raw;
      const rest = line.slice(columns.county);
      return feed + (/\s$/.test(line.slice(0, columns.county)) && rest !== "" ? " ".repeat(columns.county) + rest : "");
    }
    if (/^\d{2}\/\d{2}\/\d{4}\s|^Candidate Totals|^Total Candidates|District:|\(part\)|Counties$/.test(line) || line.length <= columns.address) return raw;
    const party = partyOf(line, columns);
    const label = line.slice(0, columns.address).replace(/\s\d.*$/, "").trimEnd();
    return feed + (party === "" ? label : label.padEnd(columns.party) + party);
  }).join("\n");
}

const STREET_WORDS = /\b(?:ST|STREET|AVE|AVENUE|RD|ROAD|DR|DRIVE|LN|LANE|BLVD|BOULEVARD|CT|COURT|PL|PLACE|WAY|TER|TERR|TERRACE|PKWY|PARKWAY|HWY|HIGHWAY|CIR|CIRCLE|SQ|SQUARE|APT|UNIT|SUITE|STE|FLOOR|ROUTE|RTE|BOX|TRL|TRAIL|PIKE|PLAZA|POST OFFICE)\b/;

/**
 * Where an address, or a trace of one, is left in a layout extract: the line number and the rule that fired, never
 * the text. After a page's column header, nothing left of the County column may hold a digit, a ", NJ", a P.O. box or
 * a street word, and the Address column must be empty on every line but a contest's heading.
 * Page headings, which come before the column header, are not looked at. The names, parties and votes pass.
 */
export function addressLeaks(extract: string): { line: number; rule: "digit" | "state" | "box" | "street" | "column" }[] {
  const leaks: { line: number; rule: "digit" | "state" | "box" | "street" | "column" }[] = [];
  let line = 0;
  for (const page of extract.split("\f")) {
    let columns: { address: number; party: number; county: number } | null = null;
    for (const text of page.split("\n")) {
      line += 1;
      if (/^Name\s+Address\s+Party\s+County\s/.test(text)) { columns = { address: text.indexOf("Address"), party: text.indexOf("Party"), county: text.indexOf("County") }; continue; }
      if (!columns || /^(?:\d{2}\/\d{2}\/\d{4}\s|Candidate Totals|Total Candidates)/.test(text)) continue;
      const left = text.slice(0, columns.county);
      if (/\d/.test(left)) leaks.push({ line, rule: "digit" });
      else if (/,\s*(?:NJ|N\.J\.)(?!\w)/.test(left)) leaks.push({ line, rule: "state" });
      else if (/\bP\.?\s?O\.?\s*BOX\b/i.test(left)) leaks.push({ line, rule: "box" });
      else if (STREET_WORDS.test(left)) leaks.push({ line, rule: "street" });
      else if (!/District:|\(part\)|Counties$/.test(text) && text.slice(columns.address, columns.party).trim() !== "") leaks.push({ line, rule: "column" });
    }
  }
  return leaks;
}
