import type { StateGeneralSource } from "../state-legislative-general-results";
import type { RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * North Dakota Secretary of State, results of the June 9, 2026 primary from
 * the Secretary of State's election night reporting site
 * (resultsnd.sos.nd.gov, election 346). The site's "Full Data File" download
 * is one JSON document with every contest, its county and precinct
 * breakdowns, and `ElectionData.IsOfficial`, true in the retained file. The
 * Secretary of State's election results page lists this primary as
 * "Official results".
 *
 * Each party's primary is its own contest ("State Representative District 07
 * Republican"). Unopposed candidates are printed, so every party with a filed
 * candidate has a contest; a party with only write-in votes has no named
 * candidate and is skipped. Each odd-numbered district (and, after the 2023
 * remedial map, Districts 9 and 15) elects a Senator and two Representatives;
 * the House primary is vote for two. "Unexpired 2-Year Term" House contests
 * fill one seat in a two-member district and are kept as a separate
 * `unexpired` position. Write-in votes are one aggregate "write-in" choice
 * (named write-ins are listed apart and not counted in the contest). The
 * file marks each nominee with `IsWinner`. A choice with no votes omits
 * `TotalVotes`.
 *
 * The June 11, 2024 primary is read for the state Senate only, from the
 * Secretary of State's earlier results site (results.sos.nd.gov), the page
 * "Official 2024 Primary Election Results" (results last updated September 9,
 * 2024) for legislative races. It prints each party's contest apart ("State
 * Senator District 2 Republican"), unopposed candidates included, and the
 * nominee with a winner icon. District 9 elects a Senator for the two-year
 * unexpired term left by the 2023 remedial map. The page's House contests are
 * left out, and so is the precinct detail; the printed contest total must
 * equal the sum of the lines.
 */
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "nd-2026-primary-full-data-file-json",
    url: "https://resultsnd.sos.nd.gov/results/north-dakota/346/FullDataFile.json",
    path: "data/source/rapid/state-primary/nd/2026-primary-full-data-file.json",
    cycleYear: 2026,
    electionDate: "2026-06-09",
    note: "Every contest of the June 9, 2026 primary; the file is marked official (IsOfficial) after the state canvass.",
  },
];

const SOURCES_2024: readonly StateGeneralSource[] = [
  {
    id: "nd-2024-primary-legislative-results-html",
    url: "https://results.sos.nd.gov/ResultsSW.aspx?eid=OhimOTJtayc.&text=Race&type=LG&map=DIST",
    path: "data/source/rapid/state-primary/nd/2024-primary-legislative-results.html",
    cycleYear: 2024,
    electionDate: "2024-06-11",
    note: "The Secretary of State's official page of every legislative contest of the June 11, 2024 primary; the state Senate contests are read.",
  },
];

type Choice = { Name: string; TotalVotes?: number; IsWinner?: boolean };
type Contest = { ContestName: string; TotalVotes?: number; Choices: Choice[] };
type FullDataFile = { ElectionData: { ElectionID: string; IsOfficial: boolean }; ContestData: Contest[] };

const fail = (code: string): never => { throw new Error(`NORTH_DAKOTA_PRIMARY_${code}`); };
const tidy = (value: string): string => value.replace(/\s+/g, " ").trim();
const CONTEST = /^(Representative in Congress|State Senator|State Representative)( Unexpired 2-Year Term)?(?: District (\d+))? (Democratic-NPL|Republican|Libertarian|Constitution|Green)$/;

function parse(bytes: Buffer): RawPrimaryContest[] {
  const file = JSON.parse(bytes.toString("utf8")) as FullDataFile;
  if (file.ElectionData.ElectionID !== "346") fail(`ELECTION:${file.ElectionData.ElectionID}`);
  if (file.ElectionData.IsOfficial !== true) fail("NOT_OFFICIAL");
  const contests: RawPrimaryContest[] = [];
  for (const contest of file.ContestData) {
    const title = tidy(contest.ContestName);
    const match = title.match(CONTEST);
    if (!match) {
      if (/^(State Senator|State Representative|Representative in Congress|United States Senator|Governor)\b/.test(title)) fail(`CONTEST_UNRECOGNIZED:${title}`);
      continue;
    }
    const [, office, unexpired, district, party] = match;
    if ((office === "Representative in Congress") !== (district === undefined)) fail(`DISTRICT:${title}`);
    const candidates = contest.Choices.map((choice) => {
      const name = tidy(choice.Name), writeIn = /^write-in$/i.test(name);
      return { name: writeIn ? "Write-in" : name, votes: choice.TotalVotes ?? 0, ...(choice.IsWinner === true ? { winner: true } : {}), ...(writeIn ? { writeIn: true } : {}) };
    });
    if (candidates.reduce((sum, candidate) => sum + candidate.votes, 0) !== (contest.TotalVotes ?? 0)) fail(`TOTAL_MISMATCH:${title}`);
    if (candidates.every((candidate) => candidate.writeIn === true)) continue;
    const house = office === "State Representative";
    contests.push({
      office: office === "Representative in Congress" ? "us_house" : house ? "state_lower" : "state_upper",
      district: district === undefined ? "AL" : String(Number(district)),
      rawParty: party!,
      ...(house ? (unexpired ? { position: "unexpired" } : { seats: 2 }) : {}),
      candidates,
    });
  }
  return contests;
}

const text = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const votesOf = (value: string): number => /^\d{1,3}(,\d{3})*$/.test(value.trim()) ? Number(value.trim().replace(/,/g, "")) : fail(`INTEGER_INVALID:${value}`);

/** The 2024 page: one block per contest, opened by an h1 that holds the title, a line break and the party. */
function parse2024(bytes: Buffer): RawPrimaryContest[] {
  const contests: RawPrimaryContest[] = [];
  for (const block of bytes.toString("utf8").split("<h1>").slice(1)) {
    const header = block.match(/^([^<]*)<br\/>([^<]*)<\/h1>\s*<h2>Vote For (\d+)<\/h2>/);
    if (!header) continue;
    const title = tidy(header[1]!), party = tidy(header[2]!);
    if (!/^State Senator\b/.test(title)) continue;
    const match = title.match(/^State Senator( Unexpired 2-Year Term)? District (\d+)$/) ?? fail(`CONTEST_UNRECOGNIZED:${title}`);
    if (party !== "Republican" && party !== "Democratic-NPL") fail(`PARTY:${title} ${party}`);
    const total = block.match(/display-results-box-total">([^<]*)</) ?? fail(`TOTAL_MISSING:${title}`);
    const body = block.slice(0, block.indexOf("display-results-box-total") + 200);
    const candidates: RawPrimaryContest["candidates"][number][] = [];
    for (const row of body.matchAll(/<div class="section group( winner)?">\s*<div class="col display-results-box-d"[^>]*>\s*<h2>([\s\S]*?)<\/h2>[\s\S]*?<h2 class="display-results-box-g"[^>]*>([^<]*)<\/h2>/g)) {
      const name = text(row[2]!), writeIn = /^write-in( write-in)?$/i.test(name);
      candidates.push({ name: writeIn ? "Write-in" : name, votes: votesOf(row[3]!), ...(row[1] ? { winner: true } : {}), ...(writeIn ? { writeIn: true } : {}) });
    }
    if (candidates.length === 0) fail(`NO_CANDIDATES:${title}`);
    if (candidates.reduce((sum, candidate) => sum + (candidate.votes ?? 0), 0) !== votesOf(total[1]!)) fail(`TOTAL_MISMATCH:${title}`);
    if (candidates.every((candidate) => candidate.writeIn === true)) continue;
    contests.push({ office: "state_upper", district: String(Number(match[2])), rawParty: party, candidates });
  }
  return contests;
}

export const NORTH_DAKOTA_SENATE_2024_PRIMARY: StatePrimaryAdapter = {
  stateCode: "ND",
  authority: "North Dakota Secretary of State, official primary results",
  system: "partisan",
  sources: SOURCES_2024,
  expectedContests: { "nd-2024-primary-legislative-results-html": 39 },
  parse: (bytes) => parse2024(bytes),
};

export const NORTH_DAKOTA_PRIMARY: StatePrimaryAdapter = {
  stateCode: "ND",
  authority: "North Dakota Secretary of State, official primary results",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { "nd-2026-primary-full-data-file-json": 88 },
  parse: (bytes) => parse(bytes),
};
