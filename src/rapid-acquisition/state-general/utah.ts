import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Utah Lieutenant Governor's Office, general election results API
 * (electionresults.utah.gov, Civera ballot items). 2024 contests read "State
 * House 12", "State Senate 2 (Multi-County)" or "State Senate 12 (2 year
 * term)", with irregular trailing spaces; 2026 contests read "State House
 * District 12" or "State Senate District 1 (Multi-County)". All 75 House
 * districts were on the 2024 ballot, and 15 of the 29 Senate districts. The
 * 2026 ballot had all 75 House districts and the other 14 Senate districts,
 * plus Senate 12 again after its two-year term. The 2026 file carries no
 * party abbreviation, so the party's English name is the raw label, and its
 * write-in line has a party object with a null name. The State Board of
 * Canvassers certified the 2026 general on 2026-11-23; the API's own
 * `isOfficialResults` flag still read false on 2026-12-02, and its
 * multi-county totals equal the signed canvass.
 */
const SOURCES: readonly StateGeneralSource[] = [
  { id: "ut-2024-general-ballot-items-json", url: "https://electionresults.utah.gov/results/public/api/elections/utah/general11052024/ballot-items", path: "data/source/rapid/state-general/ut/2024-general-ballot-items.json", cycleYear: 2024, electionDate: "2024-11-05", note: "75 House and 15 Senate contests." },
  { id: "ut-2026-general-ballot-items-json", url: "https://electionresults.utah.gov/results/public/api/elections/utah/general11032026/ballot-items", path: "data/source/rapid/state-general/ut/2026-general-ballot-items.json", cycleYear: 2026, electionDate: "2026-11-03", note: "75 House and 15 Senate contests." },
];

type BallotItem = { name: { languageId: string; text: string }[]; voteTotal: number; summaryResults: { ballotOptions: { name: { languageId: string; text: string }[]; voteCount: number; party: { abbreviation: string | null; name: { languageId: string; text: string }[] | null } | null; isWriteIn: boolean }[] } };
const fail = (code: string): never => { throw new Error(`UTAH_GENERAL_${code}`); };
const english = (names: { languageId: string; text: string }[]): string => (names.find((name) => name.languageId === "en") ?? names[0] ?? fail("NAME_MISSING")).text;

function parse(bytes: Buffer): RawGeneralContest[] {
  const document = JSON.parse(bytes.toString("utf8")) as { data: BallotItem[]; totalRecordCount: number };
  if (document.data.length !== document.totalRecordCount) fail("PAGINATION_INCOMPLETE");
  return document.data.flatMap((item): RawGeneralContest[] => {
    const title = english(item.name).replace(/\s+/g, " ").trim();
    const match = title.match(/^State (House|Senate) (?:District )?(\d+)(?: \((?:Multi-County|2 year term)\))?$/);
    if (!match) return [];
    const candidates = item.summaryResults.ballotOptions.map((option) => ({ name: english(option.name).replace(/\s+/g, " ").trim(), rawParty: option.party?.abbreviation ?? (option.party?.name?.length ? english(option.party.name) : ""), votes: option.voteCount, writeIn: option.isWriteIn }));
    return [{ chamber: match[1] === "Senate" ? "upper" : "lower", district: match[2]!, candidates }];
  });
}

export const UTAH_GENERAL: StateGeneralAdapter = {
  stateCode: "UT",
  authority: "Utah Lieutenant Governor's Office, general election results",
  sources: SOURCES,
  expectedContests: { "ut-2024-general-ballot-items-json": 90, "ut-2026-general-ballot-items-json": 90 },
  parse: (bytes) => parse(bytes),
};
