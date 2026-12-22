import { readFecCandidateSummary } from "./fec-candidate-summary";
import { congressHolderName, holderMatches } from "./holder-name-match";
import { DISTRICT_SOURCE_ID } from "./house-district-presidential-2026-lines";
import { CONGRESS_120, type Legislator } from "./house-score-v12";
import { parseDelimited } from "./intake/table";
import { readRetainedSource, type SourceLock } from "./intake/source-lock";
import { congressBeforeNewTerm, inputsBeforeNewTerm } from "./roster-before-new-term";

/**
 * A stand-in roster for the 120th Congress, for tests and previews only.
 *
 * The seated roster exists from January 2027. Until then this takes the member
 * The Downballot's retained sheet names in each district, keeps the 119th
 * Congress record of anyone already serving from that state, and makes a bare
 * record for everyone else, with an FEC id found by name and district. It starts
 * from the last rosters of the old term, so it stays the same after January.
 * The sheet is not a certified result, so no published artifact may read this.
 */
export function provisionalRoster120(root: string, lock: SourceLock): Legislator[] {
  const serving = congressBeforeNewTerm(root, lock).filter((person) => person.terms?.at(-1)?.type === "rep");
  const finance = [...readFecCandidateSummary(lock, inputsBeforeNewTerm(root, lock).fecCandidateSummaryId, root).values()].filter((row) => row.candidateId.startsWith("H"));
  return parseDelimited(readRetainedSource(lock, DISTRICT_SOURCE_ID, root).bytes.toString("utf8")).filter((row) => /^[A-Z]{2}-(?:AL|\d{2})$/.test(row[0]!)).map((row): Legislator => {
    const [label, member] = row as [string, string], state = label.slice(0, 2), code = label.slice(3) === "AL" ? "00" : label.slice(3);
    const party = row[2] === "(D)" ? "Democrat" : row[2] === "(R)" ? "Republican" : undefined;
    const term = { type: "rep", state, district: Number(code), party, start: "2027-01-03", end: CONGRESS_120.termEnd };
    const known = serving.filter((person) => person.terms!.at(-1)!.state === state && holderMatches(congressHolderName(person.name), member));
    if (known.length === 1) return { ...known[0], terms: [...known[0]!.terms!, term] };
    const words = member.split(" "), name = { first: words[0]!, last: words.at(-1)!, official_full: member };
    const filings = finance.filter((candidate) => candidate.officeState === state && candidate.officeDistrict === code && holderMatches({ familyName: name.last, givenName: name.first }, candidate.candidateName));
    return { id: { bioguide: `PROVISIONAL-${label}`, fec: filings.map((filing) => filing.candidateId) }, name, terms: [term] };
  });
}
