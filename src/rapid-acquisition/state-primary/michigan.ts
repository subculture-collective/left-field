import type { StateGeneralSource } from "../state-legislative-general-results";
import type { PrimaryOffice, RawPrimaryContest, StatePrimaryAdapter } from "../state-primary-results-2026";

/**
 * Michigan Secretary of State, statewide results page for the August 4, 2026
 * primary (votehistory Index, "Type: STATE PRIMARY, OFFICIAL", "Updated:
 * 8/24/2026", 83 of 83 counties). The Board of State Canvassers certified the
 * primary on August 24, 2026. mvic.sos.state.mi.us refuses this project's
 * network, so the page is retained from an Internet Archive capture of
 * December 1, 2026, byte for byte, as the general election page is.
 *
 * Each office is a header row, then for each party one row per candidate
 * (party name in words, name, votes) and a "Party Votes" row, and last a
 * "Total Votes" row. Both must equal the sums of the rows. A party with no
 * candidate has no rows. Eight lines are named only "WRITE-IN": unnamed
 * write-ins, kept as such. The page marks no winners. Read: U.S. Senate, U.S.
 * House (13), governor, state Senate (38) and state House (110). The judicial
 * primaries, which are nonpartisan, are not read.
 */
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "mi-2026-primary-mvic-html",
    url: "https://web.archive.org/web/20261201023626id_/https://mvic.sos.state.mi.us/votehistory/Index?type=C&electionDate=8-4-2026",
    path: "data/source/rapid/state-primary/mi/2026-primary-mvic.html",
    cycleYear: 2026,
    electionDate: "2026-08-04",
    note: "U.S. Senate, U.S. House, governor and legislative primaries from the certified statewide results page (official, updated 8/24/2026).",
  },
];

const fail = (code: string): never => { throw new Error(`MICHIGAN_PRIMARY_${code}`); };
const HEADER = /<div class="row" style="font-weight: 500; font-size: 1em; color: white; background: #28807c">([^<]*)<\/div>/g;
const OFFICE = /^(?:(\d+)(?:ST|ND|RD|TH) DISTRICT )?(UNITED STATES SENATOR 6|GOVERNOR 4|REPRESENTATIVE IN CONGRESS 2|STATE SENATOR 4|REPRESENTATIVE IN STATE LEGISLATURE 2) YEAR TERM \(1\) POSITION$/;
const OFFICES: Readonly<Record<string, PrimaryOffice>> = {
  "UNITED STATES SENATOR 6": "us_senate", "GOVERNOR 4": "governor", "REPRESENTATIVE IN CONGRESS 2": "us_house",
  "STATE SENATOR 4": "state_upper", "REPRESENTATIVE IN STATE LEGISLATURE 2": "state_lower",
};
const ROW = /<div class="row" style="border-bottom: 1px solid black; margin-top: 2px">\s*<div class="col-md-2"(?: style="")?>([^<]*)<\/div>\s*<div class="col-md-4" style="">([^<]*)<\/div>\s*<div class="col-md-2 text-right" style="">([\d,]+)<\/div>/g;
const totals = (label: string): RegExp => new RegExp(`${label} Votes:</div>\\s*<div class="col-md-2 text-right">([\\d,]+)</div>`, "g");
const votesOf = (text: string): number => Number(text.replace(/,/g, ""));
const sum = (candidates: readonly { votes: number }[]): number => candidates.reduce((total, candidate) => total + candidate.votes, 0);

function parse(bytes: Buffer): RawPrimaryContest[] {
  const html = bytes.toString("utf8");
  if (!/<b>Date: <\/b>8\/4\/2026 <b>Type:<\/b> STATE PRIMARY, OFFICIAL </.test(html)) fail("NOT_OFFICIAL");
  const headers = [...html.matchAll(HEADER)];
  return headers.flatMap((header, index): RawPrimaryContest[] => {
    const title = header[1]!.trim();
    if (/ COURT /.test(title)) return [];
    const match = title.match(OFFICE) ?? fail(`TITLE:${title}`);
    const office = OFFICES[match[2]!]!, district = match[1] ?? null;
    if ((district === null) !== (office === "us_senate" || office === "governor")) fail(`DISTRICT:${title}`);
    const body = html.slice(header.index! + header[0].length, headers[index + 1]?.index ?? html.length);
    const rows = [...body.matchAll(ROW)];
    if (rows.length === 0 || rows.length !== body.split("border-bottom: 1px solid black").length - 1) fail(`ROWS:${title}`);
    const parties = new Map<string, { name: string; votes: number; writeIn?: true }[]>();
    for (const row of rows) {
      const party = row[1]!.trim();
      if (party !== "DEMOCRATIC" && party !== "REPUBLICAN") fail(`PARTY:${title}:${party}`);
      const candidates = parties.get(party) ?? [];
      const name = row[2]!.replace(/&#39;/g, "'").replace(/&amp;/g, "&").trim();
      candidates.push({ name, votes: votesOf(row[3]!), ...(name === "WRITE-IN" ? { writeIn: true as const } : {}) });
      parties.set(party, candidates);
    }
    const printed = (label: string): string => [...body.matchAll(totals(label))].map((total) => votesOf(total[1]!)).join();
    const bySum = [...parties.values()].map(sum);
    if (printed("Party") !== bySum.join()) fail(`PARTY_VOTES_MISMATCH:${title}`);
    if (printed("Total") !== String(bySum.reduce((total, votes) => total + votes, 0))) fail(`TOTAL_MISMATCH:${title}`);
    return [...parties].map(([rawParty, candidates]) => ({ office, district, rawParty, candidates }));
  });
}

export const MICHIGAN_PRIMARY: StatePrimaryAdapter = {
  stateCode: "MI",
  authority: "Michigan Secretary of State, official primary results, August 4, 2026",
  system: "partisan",
  sources: SOURCES,
  expectedContests: { "mi-2026-primary-mvic-html": 326 },
  parse,
};
