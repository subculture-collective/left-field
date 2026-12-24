import { FLORIDA_LIST } from "../candidate-contacts";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { FLORIDA_CANDIDATE_LIST_2026 } from "../state-primary/florida";

/**
 * Florida Division of Elections, official results extract (tab-delimited,
 * Latin-1, one row per candidate per county). RaceCode STR is the House and
 * STS the Senate; Juris1num holds the district. Multi-county districts are
 * summed. Write-in candidates carry party WRI.
 *
 * Florida does not put unopposed races on the ballot, so the extract has no
 * row for them. The Division's candidate list marks each of those candidates
 * "Unopposed"; such a seat is read from the list as a contest without a count.
 * After the election the mark becomes "Elected", so on the 2024 list a candidate
 * elected to a seat with no race in the results is the unopposed one.
 * A district in neither file stays unscored. An older contest must
 * never stand in for a newer uncontested one: the 2022 file is read only
 * for the even-numbered Senate districts, which were elected in 2022 and not
 * in 2024. The extract is fetched by a form POST; the retained bytes are the
 * response to the body recorded below.
 *
 * 2026: the extract site did not list the November 3, 2026 general on
 * 2026-12-03, so the Division's results file is retained instead. It has the
 * same layout (RaceName in place of OfficeDesc, UTF-8) and was last updated
 * 2026-11-16 from the counties' official returns, which the Elections
 * Canvassing Commission certified on 2026-11-17. In 2024 the final file and
 * the official extract gave identical legislative totals. Its host sends a
 * GoDaddy TLS Root CA - R1 chain that Node does not trust; download it with
 * NODE_EXTRA_CA_CERTS set to that root (certs.godaddy.com/repository). The
 * even-numbered Senate seats are up in 2026, so an odd-numbered Senate
 * district in that file is a special election. The 2024 House and 2022
 * Senate contests still stand in for districts unopposed in 2026; narrowing
 * them would change their pinned contest counts.
 */
const SOURCES: readonly (StateGeneralSource & { include: (office: string, district: number) => boolean; special?: (office: string, district: number) => boolean; encoding?: "utf8" })[] = [
  {
    id: "florida-general-2026-results-txt",
    url: "https://flelectionfiles.floridados.gov/enightfilespublic/20261103_ElecResultsFL.txt",
    path: "data/source/rapid/state-general/fl/2026-general-results.txt",
    cycleYear: 2026,
    electionDate: "2026-11-03",
    note: "91 contested House and 19 contested Senate districts (18 even-numbered seats and the District 21 special); unopposed races are not on the ballot. Results file as updated 2026-11-16 with the official county returns certified 2026-11-17.",
    include: (office) => office === "STR" || office === "STS",
    special: (office, district) => office === "STS" && district % 2 === 1,
    encoding: "utf8",
  },
  {
    id: "florida-general-2024-results-extract-txt",
    url: "https://results.elections.myflorida.com/ResultsExtract.Asp",
    postBody: "ElectionDate=11/5/2024&OfficialResults=Y&PartyRaces=N&DataMode=&FormsButton2=Download",
    path: "data/source/rapid/state-general/fl/2024-general-results-extract.txt",
    cycleYear: 2024,
    electionDate: "2024-11-05",
    note: "105 contested House and 18 contested odd-numbered Senate districts; unopposed races are not on the ballot.",
    include: (office) => office === "STR" || office === "STS",
  },
  {
    id: "florida-general-2022-results-extract-txt",
    url: "https://results.elections.myflorida.com/ResultsExtract.Asp",
    postBody: "ElectionDate=11/8/2022&OfficialResults=Y&PartyRaces=N&DataMode=&FormsButton2=Download",
    path: "data/source/rapid/state-general/fl/2022-general-results-extract.txt",
    cycleYear: 2022,
    electionDate: "2022-11-08",
    note: "Read only for contested even-numbered Senate districts.",
    include: (office, district) => office === "STS" && district % 2 === 0,
  },
];

/** The Division's candidate lists. The 2024 one is read for the Senate only, whose odd-numbered seats were filled then. */
const LISTS: readonly (StateGeneralSource & { election: string; offices: readonly string[]; elected?: string })[] = [
  { ...FLORIDA_CANDIDATE_LIST_2026, electionDate: "2026-11-03", election: "20261103-GEN", offices: ["STR", "STS"] },
  { id: "fl-2024-general-candidate-list-txt", withoutAddresses: FLORIDA_LIST.blank, url: "https://dos.elections.myflorida.com/candidates/extractCanList.asp", postBody: "elecID=20241105-GEN&office=All&status=All&cantype=STA&FormSubmit=Download+Candidate+List", userAgent: "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36", path: "data/source/rapid/state-general/fl/2024-general-candidate-list.txt", cycleYear: 2024, electionDate: "2024-11-05", note: "Division of Elections state candidate list for the 2024 election, every status; the Senate candidates elected without a race.", election: "20241105-GEN", offices: ["STS"], elected: "florida-general-2024-results-extract-txt" },
];

const fail = (code: string): never => { throw new Error(`FLORIDA_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);

function parse(bytes: Buffer, source: StateGeneralSource): RawGeneralContest[] {
  const spec = SOURCES.find((candidate) => candidate.id === source.id) ?? fail(`SOURCE_UNKNOWN:${source.id}`);
  const lines = bytes.toString(spec.encoding ?? "latin1").split(/\r?\n/).filter((line) => line.trim() !== "");
  const header = lines[0]!.split("\t").map((cell) => cell.trim());
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const raceCol = column("RaceCode"), districtCol = column("Juris1num"), partyCol = column("PartyCode"), lastCol = column("CanNameLast"), firstCol = column("CanNameFirst"), middleCol = column("CanNameMiddle"), votesCol = column("CanVotes");
  const contests = new Map<string, { chamber: "upper" | "lower"; district: string; electionKind?: "special_general"; candidates: Map<string, { name: string; rawParty: string; votes: number; writeIn: boolean }> }>();
  for (const line of lines.slice(1)) {
    const cells = line.split("\t");
    const office = cells[raceCol]!.trim();
    if (office !== "STR" && office !== "STS") continue;
    const district = integer(cells[districtCol]!.trim());
    if (!spec.include(office, district)) continue;
    const key = `${office}|${district}`;
    const entry = contests.get(key) ?? { chamber: office === "STS" ? "upper" as const : "lower" as const, district: String(district), ...(spec.special?.(office, district) ? { electionKind: "special_general" as const } : {}), candidates: new Map() };
    const party = cells[partyCol]!.trim();
    const name = [cells[firstCol], cells[middleCol], cells[lastCol]].map((part) => (part ?? "").trim()).filter(Boolean).join(" ");
    const candidate = entry.candidates.get(`${name}|${party}`) ?? { name, rawParty: party, votes: 0, writeIn: party === "WRI" };
    candidate.votes += integer(cells[votesCol]!.trim());
    entry.candidates.set(`${name}|${party}`, candidate);
    contests.set(key, entry);
  }
  return [...contests.values()].map((entry) => ({ chamber: entry.chamber, district: entry.district, ...(entry.electionKind ? { electionKind: entry.electionKind } : {}), candidates: [...entry.candidates.values()] }));
}

function parseUnopposed(bytes: Buffer, { election, offices, elected }: (typeof LISTS)[number], readSource: (sourceId: string) => Buffer): RawGeneralContest[] {
  const held = new Set(elected ? parse(readSource(elected), SOURCES.find((source) => source.id === elected)!).map((contest) => `${contest.chamber}|${contest.district}`) : []);
  const [header = [], ...rows] = bytes.toString("latin1").split(/\r?\n/).filter((line) => line.trim() !== "").map((line) => line.split("\t").map((cell) => cell.trim()));
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const electionCol = column("ElectionID"), officeCol = column("OfficeCode"), districtCol = column("Juris1num"), statusCol = column("StatusCode"), partyCol = column("PartyCode"), names = [column("NameFirst"), column("NameMiddle"), column("NameLast")];
  return rows.filter((row) => row[statusCol] === (elected ? "ELE" : "UNO") && offices.includes(row[officeCol]!)).map((row) => {
    if (row[electionCol] !== election) fail(`LIST_ELECTION:${row[electionCol]}`);
    return { chamber: row[officeCol] === "STS" ? "upper" as const : "lower" as const, district: String(integer(row[districtCol]!)), candidates: [{ name: names.map((index) => row[index]!).filter(Boolean).join(" "), rawParty: row[partyCol]!, votes: null }] };
  }).filter((contest) => !held.has(`${contest.chamber}|${contest.district}`));
}

export const FLORIDA_GENERAL: StateGeneralAdapter = {
  stateCode: "FL",
  authority: "Florida Division of Elections, official results extract and candidate list",
  sources: [...SOURCES.map(({ id, url, path, cycleYear, electionDate, note, postBody }) => ({ id, url, path, cycleYear, electionDate, note, ...(postBody !== undefined ? { postBody } : {}) })), ...LISTS],
  expectedContests: { "florida-general-2026-results-txt": 110, "florida-general-2024-results-extract-txt": 123, "florida-general-2022-results-extract-txt": 13, "fl-2026-general-candidate-list-txt": 31, "fl-2024-general-candidate-list-txt": 2 },
  parse: (bytes, source, readSource) => { const list = LISTS.find((candidate) => candidate.id === source.id); return list ? parseUnopposed(bytes, list, readSource) : parse(bytes, source); },
};
