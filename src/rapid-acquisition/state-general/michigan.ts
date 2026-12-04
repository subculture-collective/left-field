import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Michigan Secretary of State, 2022 general election official results page
 * (2022GEN_CENR.html, "Official Updated: 12/22/2022", recounts completed).
 * mielections.us refuses this project's network (Cloudflare), so the page
 * is retained from an Internet Archive capture of January 2024, byte for
 * byte.
 *
 * Each office opens with a header row ("1st District State Senator 4 Year
 * Term (1) Position Files In WAYNE County") and lists one row per candidate:
 * party abbreviation (DEM, REP, LIB, UST, WCP, GRN; W-I for a write-in),
 * name, votes. Only the Senate is read. All 38 Senate districts were elected
 * in 2022 to terms ending in 2026. The House was re-elected in 2024, and
 * those results are not retained: Michigan publishes them through
 * mvic.sos.state.mi.us, which refuses this network and which the Internet
 * Archive captured only as a challenge page. The 2022 House contests are
 * not read, so no representative is scored on a superseded election.
 *
 * 2026: the Board of State Canvassers certified the November 3, 2026 general
 * on November 23, 2026. The certified statewide page on mvic.sos.state.mi.us
 * (votehistory Index, county results, "Type: STATE GENERAL, OFFICIAL",
 * "Updated: 11/23/2026") is retained from an Internet Archive capture of
 * December 1, 2026, since mvic still refuses this network. It carries all 38
 * Senate and all 110 House districts, so both chambers are read and the 2026
 * Senate contests replace the 2022 ones seat by seat. Each office is a header
 * row, then one row per candidate (party name in words, name, votes) and a
 * "Total Votes" row, which must equal the sum of the rows. Write-ins and
 * no-party ballot candidates both have an empty party cell; write-in names
 * carry a leading space. Three legislative candidates were on the ballot
 * with no party affiliation (MIRS list of independent filers; Branch and
 * Ballotpedia): Cicchini (Senate 9), Cambensy (Senate 38) and McHugh (House
 * 68). MIRS also named Debra Davis for House 3, who is not on the certified
 * page. Any other empty-party name without the leading space fails the parse.
 */
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "mi-2026-general-mvic-html",
    url: "https://web.archive.org/web/20261201023848id_/https://mvic.sos.state.mi.us/votehistory/Index?type=C&electionDate=11-3-2026",
    path: "data/source/rapid/state-general/mi/2026-general-mvic.html",
    cycleYear: 2026,
    electionDate: "2026-11-03",
    note: "38 Senate and 110 House contests from the certified statewide results page (official, updated 11/23/2026).",
  },
  {
    id: "mi-2022-general-cenr-html",
    url: "https://web.archive.org/web/20240111203233id_/https://mielections.us/election/results/2022GEN_CENR.html",
    path: "data/source/rapid/state-general/mi/2022-general-cenr.html",
    cycleYear: 2022,
    electionDate: "2022-11-08",
    note: "38 Senate contests; the House contests on the page are not read.",
  },
];

const fail = (code: string): never => { throw new Error(`MICHIGAN_GENERAL_${code}`); };
const HEADER = /<TD class="offhdr" COLSPAN=6><div class="anchor" id="\d+"><\/div>([^<]*)<\/TD>/g;
const SENATE = /^(\d+)(?:st|nd|rd|th) District State Senator 4 Year Term \(1\) Position(?: Files In [A-Z. ]+ County)?$/;
const ROW = /<TR class="trow[^"]*"><TD><div class="abbr">(?:<nobr>)?([^<]*)(?:<\/nobr>)?<\/div>[\s\S]*?<\/TD><TD>([^<]+)<\/TD><TD class="votes">([\d,]+)<\/TD>/g;
const MVIC_HEADER = /<div class="row" style="font-weight: 500; font-size: 1em; color: white; background: #28807c">([^<]*)<\/div>/g;
const MVIC_OFFICE = /^(\d+)(?:ST|ND|RD|TH) DISTRICT (STATE SENATOR 4|REPRESENTATIVE IN STATE LEGISLATURE 2) YEAR TERM \(1\) POSITION$/;
const MVIC_ROW = /<div class="row" style="border-bottom: 1px solid black; margin-top: 2px">\s*<div class="col-md-2"(?: style="")?>([^<]*)<\/div>\s*<div class="col-md-4" style="">([^<]*)<\/div>\s*<div class="col-md-2 text-right" style="">([\d,]+)<\/div>/g;
const MVIC_TOTAL = /Total Votes:<\/div>\s*<div class="col-md-2 text-right">([\d,]+)<\/div>/;
const MVIC_PARTIES = new Set(["DEMOCRATIC", "REPUBLICAN", "LIBERTARIAN", "GREEN", "U.S. TAXPAYERS", "WORKING CLASS PARTY", "NATURAL LAW"]);
/** Legislative ballot candidates with no party affiliation in 2026; every other empty-party row must be a write-in. */
const MVIC_NO_PARTY = new Set(["upper|9|CICCHINI, PHILIPPE M.", "upper|38|Cambensy, Sara", "lower|68|McHugh, Joe"]);
const votesOf = (text: string): number => Number(text.replace(/,/g, ""));

function parse(bytes: Buffer): RawGeneralContest[] {
  const html = bytes.toString("latin1");
  if (!/2022 Michigan Official General Election Results/.test(html)) fail("NOT_OFFICIAL");
  const headers = [...html.matchAll(HEADER)];
  const contests: RawGeneralContest[] = [];
  headers.forEach((header, index) => {
    const title = header[1]!.replace(/\s+/g, " ").trim();
    if (!/State Senator/.test(title)) return;
    const match = title.match(SENATE) ?? fail(`TITLE:${title}`);
    const body = html.slice(header.index! + header[0].length, headers[index + 1]?.index ?? html.length);
    const candidates = [...body.matchAll(ROW)].map((row) => {
      const party = row[1]!.trim(), writeIn = party === "W-I";
      if (!writeIn && !/^(?:DEM|REP|LIB|UST|WCP|GRN|NLP)$/.test(party)) fail(`PARTY:${title}:${party}`);
      return { name: row[2]!.trim(), rawParty: writeIn ? "" : party, votes: Number(row[3]!.replace(/,/g, "")), writeIn };
    });
    if (candidates.length === 0) fail(`NO_CANDIDATES:${title}`);
    contests.push({ chamber: "upper", district: match[1]!, candidates });
  });
  return contests;
}

function parseMvic(bytes: Buffer): RawGeneralContest[] {
  const html = bytes.toString("utf8");
  if (!/<b>Date: <\/b>11\/3\/2026 <b>Type:<\/b> STATE GENERAL, OFFICIAL </.test(html)) fail("NOT_OFFICIAL");
  const headers = [...html.matchAll(MVIC_HEADER)];
  const contests: RawGeneralContest[] = [];
  headers.forEach((header, index) => {
    const title = header[1]!.trim();
    if (!/STATE SENATOR|STATE LEGISLATURE/.test(title)) return;
    const match = title.match(MVIC_OFFICE) ?? fail(`TITLE:${title}`);
    const chamber = match[2]!.startsWith("STATE SENATOR") ? "upper" : "lower", district = match[1]!;
    const body = html.slice(header.index! + header[0].length, headers[index + 1]?.index ?? html.length);
    const rows = [...body.matchAll(MVIC_ROW)];
    if (rows.length === 0 || rows.length !== body.split("border-bottom: 1px solid black").length - 1) fail(`ROWS:${title}`);
    const candidates = rows.map((row) => {
      const party = row[1]!.trim(), name = row[2]!.replace(/&#39;/g, "'").replace(/&amp;/g, "&");
      if (party !== "" && !MVIC_PARTIES.has(party)) fail(`PARTY:${title}:${party}`);
      const writeIn = party === "" && /^\s/.test(name);
      if (party === "" && !writeIn && !MVIC_NO_PARTY.has(`${chamber}|${district}|${name.trim()}`)) fail(`NO_PARTY_UNKNOWN:${title}:${name}`);
      return { name: name.trim(), rawParty: party, votes: votesOf(row[3]!), writeIn };
    });
    const total = body.match(MVIC_TOTAL) ?? fail(`TOTAL:${title}`);
    if (candidates.reduce((sum, candidate) => sum + candidate.votes, 0) !== votesOf(total[1]!)) fail(`TOTAL_MISMATCH:${title}`);
    contests.push({ chamber, district, candidates });
  });
  return contests;
}

export const MICHIGAN_GENERAL: StateGeneralAdapter = {
  stateCode: "MI",
  authority: "Michigan Secretary of State, official general election results (2022 and 2026)",
  sources: SOURCES,
  expectedContests: { "mi-2026-general-mvic-html": 148, "mi-2022-general-cenr-html": 38 },
  parse: (bytes, source) => source.cycleYear === 2022 ? parse(bytes) : parseMvic(bytes),
};
