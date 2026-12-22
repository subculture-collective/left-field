import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * North Dakota Secretary of State, election results site
 * (results.sos.nd.gov), statewide legislative results page: every
 * legislative contest on one HTML page. Each contest opens with
 * `<h1>State Senator District 2</h1><h2>Vote For 1</h2>`, then one block per
 * candidate (name, party label, votes) and a "Total Votes" row; the page's
 * export buttons need a browser session, so the page itself is retained.
 * Parties read "Republican", "Democratic-NPL" and "independent nomination".
 * Write-ins appear as one aggregate "write-in" line; individual write-in
 * names load only on demand and are not retained.
 *
 * Each district elects a Senator and two Representatives together for
 * four-year terms, half the districts each cycle, except District 4, which
 * elects single-member subdistricts 4A and 4B. The 2024 file is the current
 * election on the site (no election id); 2022 is addressed by its id.
 * Redistricting put even-numbered districts on the 2022 ballot for
 * "Unexpired 2-Year Term" contests, superseded by 2024, and the 2023 court
 * remedial map merged 9A and 9B into a two-member District 9 and put
 * Districts 9 and 15 on the 2024 ballot the same way; the 2022 contests for
 * the old 9A and 9B have no current district. District 23's 2024 House
 * contest filled one of its two seats for an unexpired term; it is a
 * separate "unexpired" position so it does not replace the 2022 contest that
 * elected the other Representative. Every "Unexpired 2-Year Term" contest
 * carries that term, so District 23's ended with 2026, when both its seats
 * were on the ballot.
 *
 * 2026: the Secretary of State moved to a new results site (resultsnd.sos.nd.gov, linked from its election
 * results page as "General Election Official Results - November 3, 2026"); the old site still shows 2024. The
 * November 3, 2026 general is read from three JSON responses of the new site's own API, each flagged
 * `isOfficial`: legislative contest results (district and county votes per choice id), the contest list (contest
 * names, "vote for" counts and candidate names) and the election info (party table). Titles read
 * "State Senator District 09"; write-ins are still one aggregate "write-in" choice per contest. On the ballot:
 * the odd-numbered districts (including 9 and 15, back on the regular cycle), plus single-seat "Unexpired
 * 2-Year Term" House contests in Districts 20, 26 and 42, each a separate "unexpired" position like District
 * 23's in 2024. House District 41 carries the publisher's recount code 5, "Demand Recount Not Requested".
 */
const API = "https://api.resultsnd.sos.nd.gov", GENERAL_2026 = "348";
const RESULTS_2026 = "nd-2026-general-contest-results-json", LIST_2026 = "nd-2026-general-contest-list-json", INFO_2026 = "nd-2026-general-election-info-json";
const SOURCES: readonly StateGeneralSource[] = [
  { id: RESULTS_2026, url: `${API}/Contest/GetContestResults?cId=north-dakota&electionID=${GENERAL_2026}&contestType=LEG`, path: "data/source/rapid/state-general/nd/2026-general-contest-results.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Vote totals, flagged official by the publisher: 27 House and 24 Senate contests: odd-numbered districts plus unexpired two-year House terms in Districts 20, 26 and 42." },
  { id: LIST_2026, url: `${API}/Contest/GetContestSearchList?cid=north-dakota&electionID=${GENERAL_2026}`, path: "data/source/rapid/state-general/nd/2026-general-contest-list.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Same election: contest names, vote-for counts and candidate names for the results' ids." },
  { id: INFO_2026, url: `${API}/Election/GetElectionInfo?cId=north-dakota&electionID=${GENERAL_2026}`, path: "data/source/rapid/state-general/nd/2026-general-election-info.json", cycleYear: 2026, electionDate: "2026-11-03", note: "Same election: election info with the party table for the candidates' party ids." },
  {
    id: "nd-2024-general-legislative-results-html",
    url: "https://results.sos.nd.gov/ResultsSW.aspx?text=Race&type=LG&map=DIST",
    path: "data/source/rapid/state-general/nd/2024-general-legislative-results.html",
    cycleYear: 2024,
    electionDate: "2024-11-05",
    note: "27 House and 25 Senate contests: even-numbered districts plus the remedial-map Districts 9 and 15 and one District 23 House seat.",
  },
  {
    id: "nd-2022-general-legislative-results-html",
    url: "https://results.sos.nd.gov/ResultsSW.aspx?text=Race&type=LG&map=DIST&eid=vxUYQ0lrpP4.",
    path: "data/source/rapid/state-general/nd/2022-general-legislative-results.html",
    cycleYear: 2022,
    electionDate: "2022-11-08",
    note: "35 House and 32 Senate contests: odd-numbered districts plus unexpired two-year terms in even-numbered districts (superseded by 2024).",
  },
];

const fail = (code: string): never => { throw new Error(`NORTH_DAKOTA_GENERAL_${code}`); };
const votesOf = (value: string): number => /^\d{1,3}(,\d{3})*$/.test(value.trim()) ? Number(value.trim().replace(/,/g, "")) : fail(`INTEGER_INVALID:${value}`);
const text = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

/** "2" → "2"; "04a" → "4A", the roster's subdistrict label. */
const districtOf = (value: string): string => { const match = value.match(/^0*(\d+)([ab]?)$/i) ?? fail(`DISTRICT_INVALID:${value}`); return `${Number(match[1])}${match[2]!.toUpperCase()}`; };

function parse(bytes: Buffer): RawGeneralContest[] {
  const html = bytes.toString("utf8");
  const contests: RawGeneralContest[] = [];
  const blocks = html.split("<h1>").slice(1);
  for (const block of blocks) {
    const header = block.match(/^([^<]*)<\/h1>\s*<h2>Vote For (\d+)<\/h2>/);
    if (!header) continue;
    const title = header[1]!.replace(/\s+/g, " ").trim();
    const match = title.match(/^State (Senator|Representative)( Unexpired 2-Year Term)? District (\w+)$/);
    if (!match) fail(`CONTEST_UNRECOGNIZED:${title}`);
    const chamber = match![1] === "Senator" ? "upper" as const : "lower" as const, unexpired = match![2] !== undefined, district = districtOf(match![3]!), seats = Number(header[2]);
    const body = block.slice(0, block.indexOf("display-results-box-total") + 200);
    const candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] = [];
    for (const row of body.matchAll(/<div class="col display-results-box-d"[^>]*>\s*<h2>([\s\S]*?)<\/h2>[\s\S]*?<div class="display-results-box-e">\s*<div class="[^"]*"[^>]*>([^<]*)<\/div>[\s\S]*?<h2 class="display-results-box-g"[^>]*>([^<]*)<\/h2>/g)) {
      const name = text(row[1]!), writeIn = /^write-in( write-in)?$/i.test(name);
      candidates.push({ name: writeIn ? "Write-in" : name, rawParty: writeIn ? "" : row[2]!.trim(), votes: votesOf(row[3]!), writeIn });
    }
    const total = block.match(/display-results-box-total">([^<]*)</) ?? fail(`TOTAL_MISSING:${title}`);
    if (candidates.length === 0) fail(`NO_CANDIDATES:${title}`);
    if (candidates.reduce((sum, candidate) => sum + candidate.votes, 0) !== votesOf(total[1]!)) fail(`TOTAL_MISMATCH:${title}`);
    // A single-seat unexpired House contest in a two-member district fills one seat; the other seat keeps its earlier contest.
    const partial = chamber === "lower" && unexpired && seats === 1 && /^\d+$/.test(district);
    contests.push({ chamber, district, seats, ...(partial ? { position: "unexpired" } : {}), ...(unexpired ? { termYears: 2 } : {}), candidates });
  }
  return contests;
}

type Envelope<T> = { electionID: string; isOfficial: boolean; response: T };
type Choice = { choiceID: string; totalVotes: number; partyID: string };
type ResultContest = { totalVotes: number; choices: Choice[]; writeInChoices?: Choice[]; locations?: Record<string, { choices: Choice[]; writeinChoices?: Choice[] }> };
type ListContest = { contestName: string; contestTypeCode: string; voteFor: number; choices: Record<string, { name: string; partyID: string }> };

function parse2026(bytes: Buffer, readSource: (sourceId: string) => Buffer): RawGeneralContest[] {
  const results = JSON.parse(bytes.toString("utf8")) as Envelope<{ contests: Record<string, ResultContest> }>;
  const list = JSON.parse(readSource(LIST_2026).toString("utf8")) as Envelope<{ contests: Record<string, ListContest> }>;
  const info = JSON.parse(readSource(INFO_2026).toString("utf8")) as Envelope<{ id: string; date: string; parties: Record<string, { partyName: string }> }>;
  if (results.electionID !== GENERAL_2026 || list.electionID !== GENERAL_2026 || info.response.id !== GENERAL_2026 || !info.response.date.startsWith("2026-11-03")) fail("ELECTION:2026");
  if (!results.isOfficial || !list.isOfficial || !info.isOfficial) fail("NOT_OFFICIAL:2026");
  const contests = Object.entries(list.response.contests).flatMap(([contestId, contest]): RawGeneralContest[] => {
    if (contest.contestTypeCode !== "LEG") return [];
    const title = contest.contestName.replace(/\s+/g, " ").trim(), match = title.match(/^State (Senator|Representative)( Unexpired 2-Year Term)? District (\w+)$/) ?? fail(`CONTEST_UNRECOGNIZED:${title}`);
    const chamber = match[1] === "Senator" ? "upper" as const : "lower" as const, unexpired = match[2] !== undefined, district = districtOf(match[3]!), seats = contest.voteFor;
    if (!Number.isSafeInteger(seats) || seats < 1) fail(`VOTE_FOR:${title}`);
    const result = results.response.contests[contestId] ?? fail(`RESULTS_MISSING:${title}`);
    const counties = new Map<string, number>();
    for (const location of Object.values(result.locations ?? {})) for (const choice of [...location.choices, ...(location.writeinChoices ?? [])]) counties.set(choice.choiceID, (counties.get(choice.choiceID) ?? 0) + choice.totalVotes);
    const candidates = [...result.choices, ...(result.writeInChoices ?? [])].map((choice) => {
      const named = contest.choices[choice.choiceID] ?? fail(`CHOICE:${title}:${choice.choiceID}`);
      if (!Number.isSafeInteger(choice.totalVotes) || choice.totalVotes < 0) fail(`VOTES:${title}:${named.name}`);
      if (counties.size > 0 && counties.get(choice.choiceID) !== choice.totalVotes) fail(`COUNTY_RECONCILIATION:${title}:${named.name}`);
      const name = named.name.replace(/\s+/g, " ").trim(), writeIn = /^write-in$/i.test(name);
      if (writeIn !== (choice.choiceID === "9901")) fail(`WRITE_IN:${title}:${name}`);
      return { name: writeIn ? "Write-in" : name, rawParty: writeIn ? "" : info.response.parties[named.partyID]?.partyName ?? fail(`PARTY:${title}:${name}`), votes: choice.totalVotes, writeIn };
    });
    if (candidates.length === 0 || candidates.length !== Object.keys(contest.choices).length) fail(`CHOICE_COUNT:${title}`);
    if (candidates.reduce((sum, candidate) => sum + candidate.votes, 0) !== result.totalVotes) fail(`TOTAL_MISMATCH:${title}`);
    const partial = chamber === "lower" && unexpired && seats === 1 && /^\d+$/.test(district);
    return [{ chamber, district, seats, ...(partial ? { position: "unexpired" } : {}), ...(unexpired ? { termYears: 2 } : {}), candidates }];
  });
  if (contests.length !== Object.keys(results.response.contests).length) fail("CONTEST_COUNT:2026");
  return contests;
}

export const NORTH_DAKOTA_GENERAL: StateGeneralAdapter = {
  stateCode: "ND",
  authority: "North Dakota Secretary of State, official election results (results.sos.nd.gov through 2024, resultsnd.sos.nd.gov from 2026)",
  sources: SOURCES,
  expectedContests: { [RESULTS_2026]: 51, [LIST_2026]: 0, [INFO_2026]: 0, "nd-2024-general-legislative-results-html": 52, "nd-2022-general-legislative-results-html": 67 },
  parse: (bytes, source, readSource) => source.id === RESULTS_2026 ? parse2026(bytes, readSource) : source.id === LIST_2026 || source.id === INFO_2026 ? [] : parse(bytes),
};
