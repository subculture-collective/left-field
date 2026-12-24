import { LOUISIANA_OCTOBER_CANDIDATES, LOUISIANA_OCTOBER_WORKBOOK, louisianaContest, louisianaOctoberContests, louisianaSheetRows } from "../louisiana-october-2023";
import type { StateGeneralSource } from "../state-legislative-general-results";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Louisiana Secretary of State, results workbooks of the first closed party primary (May 16, 2026) and the second
 * party primary (June 27, 2026), from the Secretary of State's results bucket; the workbooks were published after
 * each canvass. Louisiana's closed party primaries cover only U.S. Senate in 2026: the Governor suspended the
 * May 16 U.S. House party primaries so the Legislature could redraw the congressional map, and the House races
 * moved to the November open primary. No legislative or governor seat was up.
 *
 * The first sheet (Multi-Parish(Parish)) is read as `louisiana-october-2023.ts` reads the same workbook for 2023:
 * parish rows are summed and must equal the printed totals.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "la-2026-primary-results-workbook", url: "https://s3-us-west-2.amazonaws.com/mediaresults.sos.la.gov/HumanReadableElectionResults/20260516/Election+Results+(05-16-2026).xlsx", path: "data/source/rapid/state-primary/la/2026-primary-results.xlsx", cycleYear: 2026, electionDate: "2026-05-16", note: "First party primary: U.S. Senate, Democratic and Republican." },
  { id: "la-2026-primary-runoff-results-workbook", url: "https://s3-us-west-2.amazonaws.com/mediaresults.sos.la.gov/HumanReadableElectionResults/20260627/Election+Results+(06-27-2026).xlsx", path: "data/source/rapid/state-primary/la/2026-primary-runoff-results.xlsx", cycleYear: 2026, electionDate: "2026-06-27", note: "Second party primary: U.S. Senate, Democratic and Republican." },
];

function parse(bytes: Buffer, source: StateGeneralSource): RawPrimaryContest[] {
  const rows = louisianaSheetRows(bytes), contests: RawPrimaryContest[] = [];
  for (let index = 0; index < rows.length; index++) {
    const heading = rows[index]![0]?.match(/^U\. S\. Senator -- (Democratic|Republican) Party$/);
    if (!heading) continue;
    const candidates = louisianaContest(rows, index).map(({ name, votes }) => ({ name, votes }));
    contests.push({ office: "us_senate", district: null, rawParty: heading[1]!, ...(source.id.includes("runoff") ? { stage: "runoff" as const } : {}), candidates });
  }
  return contests;
}

export const LOUISIANA_PRIMARY: StatePrimaryAdapter = {
  stateCode: "LA",
  authority: "Louisiana Secretary of State, 2026 closed party primary results",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { "la-2026-primary-results-workbook": 2, "la-2026-primary-runoff-results-workbook": 2 },
  parse: (bytes, source) => parse(bytes, source),
};

/**
 * The October 14, 2023 legislative ballot, which every party shares. Where nobody had a majority, two went on to
 * November. Everywhere else it filled the seat, by a majority or because one candidate filed, and there was no other
 * round. `state-general/louisiana.ts` reads those same contests as the election that filled the seat.
 */
export const LOUISIANA_LEGISLATIVE_PRIMARY: StatePrimaryAdapter = {
  stateCode: "LA",
  authority: "Louisiana Secretary of State, October 14, 2023 results and candidate list",
  system: "top_two",
  sources: [LOUISIANA_OCTOBER_WORKBOOK, LOUISIANA_OCTOBER_CANDIDATES],
  expectedContests: { [LOUISIANA_OCTOBER_WORKBOOK.id]: 76, [LOUISIANA_OCTOBER_CANDIDATES.id]: 68 },
  parse: (_bytes, source, readSource) => louisianaOctoberContests(readSource(LOUISIANA_OCTOBER_WORKBOOK.id), readSource(LOUISIANA_OCTOBER_CANDIDATES.id))
    .filter(({ outcome }) => (outcome === "unopposed") === (source.id === LOUISIANA_OCTOBER_CANDIDATES.id))
    .map(({ chamber, district, outcome, candidates }) => ({
      office: `state_${chamber}` as const, district, rawParty: null, ...(outcome === "runoff" ? {} : { decidedHere: true as const }),
      candidates: candidates.map(({ name, party, votes }) => ({ name, party, votes, ...(votes === null ? { winner: true } : {}) })),
    })),
};
