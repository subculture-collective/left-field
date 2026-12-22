import { ordinalWord } from "../state-general/new-jersey";
import type { StateGeneralSource } from "../state-legislative-general-results";
import type { PrimaryOffice, RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * New Jersey Division of Elections, official primary results: the "Official
 * List" PDF per office, read from the pinned `pdftotext -layout` extract. The
 * June 2, 2026 lists (dated 07/27/2026) cover U.S. House and U.S. Senate; no
 * legislative seat is on the 2026 ballot. The legislative lists are the June
 * 6, 2023 State Senate primary (dated 07/31/2023) and the June 10, 2025
 * General Assembly primary (dated 07/17/2025), in which each party nominates
 * two candidates per district, plus the 2025 primary for the rest of the
 * Senate District 35 term.
 *
 * Each candidate block is a line naming the candidate (address and party in
 * their columns), county tally lines, and a "Total" line; the district's
 * "Total" follows the last candidate. "(w)" after a name marks the winner,
 * "*" the incumbent; both are removed from the name. A long name, or its
 * marks, wraps onto the next line, and "(bracketed with ...)" names the
 * candidate's slate partner. A block cut by a page break repeats the
 * candidate's name on the next page. Each candidate's county tallies must sum
 * to its Total and a district's Totals to the district Total, the candidate
 * count must match the file's "Total Candidates", and each contest must mark
 * one winner per seat, or every candidate when fewer ran.
 */
type Spec = StateGeneralSource & { readonly office: PrimaryOffice; readonly seats: number; readonly special?: true };
const RESULTS = "https://www.nj.gov/state/elections/assets/pdf/election-results";
const FEDERAL: readonly Spec[] = [
  { id: "nj-2026-primary-us-house-pdf", url: "https://www.nj.gov/state/elections/assets/pdf/election-results/2026/2026-official-primary-results-us-house.pdf", path: "data/source/rapid/state-primary/nj/2026-official-primary-results-us-house.pdf", cycleYear: 2026, electionDate: "2026-06-02", note: "Official list of U.S. House primary results, both parties, 12 districts.", pdfLayoutExtract: true, office: "us_house", seats: 1 },
  { id: "nj-2026-primary-us-senate-pdf", url: "https://www.nj.gov/state/elections/assets/pdf/election-results/2026/2026-official-primary-results-us-senate.pdf", path: "data/source/rapid/state-primary/nj/2026-official-primary-results-us-senate.pdf", cycleYear: 2026, electionDate: "2026-06-02", note: "Official list of U.S. Senate primary results, both parties.", pdfLayoutExtract: true, office: "us_senate", seats: 1 },
];
const LEGISLATIVE: readonly Spec[] = [
  { id: "nj-2023-primary-state-senate-pdf", url: `${RESULTS}/2023/2023-official-primary-results-state-senate.pdf`, path: "data/source/rapid/state-primary/nj/2023-official-primary-results-state-senate.pdf", cycleYear: 2023, electionDate: "2023-06-06", note: "Official list of State Senate primary results, both parties, 40 districts.", pdfLayoutExtract: true, withoutAddresses, office: "state_upper", seats: 1 },
  { id: "nj-2025-primary-general-assembly-pdf", url: `${RESULTS}/2025/2025-official-primary-results-general-assembly.pdf`, path: "data/source/rapid/state-primary/nj/2025-official-primary-results-general-assembly.pdf", cycleYear: 2025, electionDate: "2025-06-10", note: "Official list of General Assembly primary results, both parties, 40 districts, two nominees each.", pdfLayoutExtract: true, withoutAddresses, office: "state_lower", seats: 2 },
  { id: "nj-2025-primary-state-senate-pdf", url: `${RESULTS}/2025/2025-official-primary-results-state-senate.pdf`, path: "data/source/rapid/state-primary/nj/2025-official-primary-results-state-senate.pdf", cycleYear: 2025, electionDate: "2025-06-10", note: "Official list of the primary for the rest of the Senate District 35 term.", pdfLayoutExtract: true, withoutAddresses, office: "state_upper", seats: 1, special: true },
];

const fail = (code: string): never => { throw new Error(`NEW_JERSEY_PRIMARY_${code}`); };
const integer = (value: string): number => Number(value.replace(/,/g, ""));

/** The name before its marks. A long one pushes the address out of its column, so the first number after it is cut too. */
const nameOf = (label: string): string => label.replace(/\s*(?:\(w\)|\*|\s\d).*$/, "").replace(/\s+/g, " ").trim();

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
    const party = line.slice(columns.address).match(/(?:^|\s)([A-Z][a-z]+(?: [A-Z][a-z]+)*)$/)?.[1] ?? "";
    const label = line.slice(0, columns.address).replace(/\s\d.*$/, "").trimEnd();
    return feed + (party === "" ? label : label.padEnd(columns.party) + party);
  }).join("\n");
}

type Candidate = { district: string | null; party: string; name: string; winner: boolean; tallies: number; total: number | null };

function parse(bytes: Buffer, source: StateGeneralSource): RawPrimaryContest[] {
  const spec = [...FEDERAL, ...LEGISLATIVE].find((candidate) => candidate.id === source.id) ?? fail(`SOURCE_UNKNOWN:${source.id}`);
  const statewide = spec.office === "us_senate";
  const lines = bytes.toString("utf8").split("\n");
  const candidates: Candidate[] = [];
  let columns: { address: number; party: number; tally: number } | null = null;
  let district: string | null = null, current: Candidate | null = null, expected: number | null = null;
  /** Whether a line without a party can still belong to the current candidate's name, and whether a bracket is open. */
  let naming = false, bracket = false, totals = 0;
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]!.replace(/^\f/, "").replace(/\s+$/, "");
    if (/^Candidate Totals for Party/.test(line)) {
      for (const rest of lines.slice(index)) { const match = rest.match(/^Total Candidates\s+(\d+)$/); if (match) expected = Number(match[1]); }
      break;
    }
    const header = line.match(/^Name(\s+)Address\s+Party\s+County\s+Slogan\s+Tally$/);
    if (header) { columns = { address: line.indexOf("Address"), party: line.indexOf("Party"), tally: line.indexOf("Tally") }; continue; }
    const districtMatch = line.match(/^([A-Za-z]+(?:-[A-Za-z]+)?) (?:Congressional|Legislative) District:/);
    if (districtMatch) { district = String(ordinalWord(districtMatch[1]!)); naming = false; continue; }
    const total = line.match(/^\s+Total\s+([\d,]+)$/);
    if (total) {
      naming = false;
      if (current && current.total === null) current.total = integer(total[1]!);
      // A Total with no open candidate closes the district.
      else { const sum = candidates.filter((candidate) => candidate.district === district).reduce((acc, candidate) => acc + candidate.total!, 0); if (sum !== integer(total[1]!)) fail(`DISTRICT_TOTAL:${district}:${sum}:${total[1]}`); totals += 1; }
      continue;
    }
    if (!columns || line === "" || /^\d{2}\/\d{2}\/\d{4}\s/.test(line) || /^\s/.test(line) && !/\s[\d,]+$/.test(line)) continue;
    if (/^\S/.test(line)) {
      // A long address can run into the Party column; addresses are in capitals.
      const party = line.slice(columns.address).match(/(?:^|\s)([A-Z][a-z]+(?: [A-Z][a-z]+)*)$/)?.[1] ?? "", label = line.slice(0, columns.address).trim();
      if (party === "") {
        // The slate partner, on one line or several: "(bracketed with ANTWAN L." then "MCCLELLAN)".
        if (bracket || label.startsWith("(bracketed")) { bracket = !label.endsWith(")"); continue; }
        // The rest of a wrapped name or its marks: "VERLINA REYNOLDS-" then "JACKSON (w) *".
        if (current && naming) {
          const rest = nameOf(label);
          current.winner ||= /\(w\)/.test(label);
          if (rest !== "") current.name = current.name.endsWith("-") ? `${current.name}${rest}` : `${current.name} ${rest}`;
          continue;
        }
        if (/^\(part\)|Counties$|\(part\)$/.test(line)) continue;
        fail(`LINE:${index + 1}:${line}`);
      }
      if (!/^[A-Z][a-z]+( [A-Z][a-z]+)*$/.test(party)) fail(`PARTY:${index + 1}:${party}`);
      const winner = /\(w\)/.test(label);
      const name = nameOf(label);
      if (!statewide && district === null) fail(`DISTRICT_MISSING:${index + 1}`);
      bracket = false;
      // A block cut by a page break repeats the name, or its first line, on the next page.
      if (current && current.total === null && current.name.startsWith(name) && current.district === district) { naming = current.name.length === name.length; continue; }
      if (current && current.total === null) fail(`TOTAL_MISSING:${current.name}`);
      naming = true;
      current = { district: statewide ? null : district, party, name, winner, tallies: 0, total: null };
      candidates.push(current);
      continue;
    }
    // A county tally line: the count ends in the Tally column.
    const tally = line.match(/\s([\d,]+)$/);
    if (tally && current && line.length >= columns.tally) { naming = false; current.tallies += integer(tally[1]!); }
  }
  if (expected === null || candidates.length !== expected) fail(`CANDIDATE_COUNT:${candidates.length}:${expected}`);
  const districts = new Set(candidates.map((candidate) => candidate.district)).size;
  if (!statewide && totals !== districts) fail(`DISTRICT_TOTALS:${totals}:${districts}`);
  const contests = new Map<string, RawPrimaryContest & { candidates: { name: string; votes: number; winner?: boolean }[] }>();
  for (const candidate of candidates) {
    if (candidate.total === null || candidate.total !== candidate.tallies) fail(`TALLY_MISMATCH:${candidate.name}:${candidate.tallies}:${candidate.total}`);
    const key = `${candidate.district}|${candidate.party}`;
    const contest = contests.get(key) ?? { office: spec.office, district: candidate.district, rawParty: candidate.party, ...(spec.seats > 1 ? { seats: spec.seats } : {}), ...(spec.special ? { special: true } : {}), candidates: [] };
    contest.candidates.push({ name: candidate.name, votes: candidate.total!, ...(candidate.winner ? { winner: true } : {}) });
    contests.set(key, contest);
  }
  for (const [key, contest] of contests) if (contest.candidates.filter((candidate) => candidate.winner).length !== Math.min(spec.seats, contest.candidates.length)) fail(`WINNERS:${key}`);
  return [...contests.values()];
}

const adapter = (specs: readonly Spec[], expectedContests: Readonly<Record<string, number>>): StatePrimaryAdapter => ({
  stateCode: "NJ",
  authority: "New Jersey Division of Elections, official primary results",
  system: "partisan",
  sources: specs.map(({ id, url, path, cycleYear, electionDate, note, pdfLayoutExtract, withoutAddresses: filter }) => ({ id, url, path, cycleYear, electionDate, note, pdfLayoutExtract, ...(filter ? { withoutAddresses: filter } : {}) })),
  expectedContests,
  parse,
});

export const NEW_JERSEY_PRIMARY = adapter(FEDERAL, { "nj-2026-primary-us-house-pdf": 23, "nj-2026-primary-us-senate-pdf": 2 });
/** Read into `state-primary-results-2023-2025-v1`, never into the 2026 package. */
export const NEW_JERSEY_LEGISLATIVE_PRIMARY = adapter(LEGISLATIVE, { "nj-2023-primary-state-senate-pdf": 78, "nj-2025-primary-general-assembly-pdf": 78, "nj-2025-primary-state-senate-pdf": 2 });
