import { readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { US_STATE_CODES } from "./us-states";

/**
 * Every candidate's votes for the US House and Senate on November 5, 2024, from
 * the House Clerk's official statistics text.
 *
 * Within a state the text has a "FOR UNITED STATES …" heading for each office,
 * then one dotted line per candidate. A candidate's further ballot lines
 * follow with only the party's name. Blank, void and exhausted ballots have
 * their own lines and are not votes for anybody.
 *
 * The Clerk closes with a table of party totals by state. Every state's
 * Republican and Democratic votes must add up to it.
 */
export interface CongressCandidate {
  readonly name: string;
  /** The first ballot line. */
  readonly party: string;
  /** All of the candidate's ballot lines together. */
  readonly votes: number;
}
export interface CongressGeneral {
  readonly stateCode: string;
  readonly office: "house" | "senate";
  /** "01" to "52" and "AL" for the House; null for the Senate. */
  readonly district: string | null;
  /** A Senate seat filled for the rest of an unfinished term. */
  readonly unexpiredTerm: boolean;
  /** Most votes first, without write-in totals. */
  readonly candidates: readonly CongressCandidate[];
  readonly writeInVotes: number;
  /** Votes for candidates, write-ins included; null when the state held no count for an unopposed candidate. */
  readonly totalVotes: number | null;
  /** The only candidate, where the state printed no count. */
  readonly unopposed: Readonly<{ name: string; party: string }> | null;
}
export const CONGRESS_GENERAL_DATE = "2024-11-05";

const fail = (code: string): never => { throw new Error(`CONGRESS_GENERAL_${code}`); };
const NOT_VOTES = /^(blank( votes)?|void|over ?votes?|under ?votes?|continuing ballots|exhausted ballots|spoiled|blanks?\/.*)$/i;
const WRITE_IN = /^(scattering|scatter|write-?ins?\b.*|other write-?ins?|all others|others)$/i;
const NOBODY = /^none of these candidates$/i;
const LAYOUT = /^(\(?\d+\)?|.*—Continued)$/;
const democratic = (party: string): boolean => /^Democrat|^DFL\b/.test(party);
const republican = (party: string): boolean => /^Republican/.test(party);
const number = (value: string): number => Number(value.replace(/,/g, ""));

interface Line { readonly label: string; readonly votes: number }
interface Open { stateCode: string; office: "house" | "senate"; district: string | null; unexpiredTerm: boolean; unopposed?: { name: string; party: string }; lines: Line[] }

/** Party names that stand alone on a line; anything else before the first comma is a person. */
function partiesIn(text: string): ReadonlySet<string> {
  const names = new Set<string>();
  for (const match of text.matchAll(/^\s*(?:\d+\. )?([^\n]*?)\s*\.{4,}\s*[\d,]+\s*$/gm)) {
    const label = match[1]!.trim(), comma = label.lastIndexOf(", ");
    if (comma === -1) names.add(label);
    else names.add(label.slice(comma + 2));
  }
  return names;
}

function close(open: Open, parties: ReadonlySet<string>): { contest: CongressGeneral; partyVotes: Readonly<{ republican: number; democratic: number }> } {
  const people: { name: string; party: string; votes: number }[] = [], partyVotes = { republican: 0, democratic: 0 };
  let writeInVotes = 0;
  for (const { label, votes } of open.lines) {
    if (NOT_VOTES.test(label)) continue;
    if (WRITE_IN.test(label) || NOBODY.test(label)) { writeInVotes += WRITE_IN.test(label) ? votes : 0; continue; }
    const comma = label.search(/, (?!(?:Jr|Sr|II|III|IV)\b)/);
    if (comma === -1 || parties.has(label.slice(0, comma))) {
      const last = people[people.length - 1] ?? fail(`LINE_WITHOUT_CANDIDATE:${open.stateCode}:${label}`);
      last.votes += votes;
      continue;
    }
    const name = label.slice(0, comma), party = label.slice(comma + 2);
    if (/^write-?in/i.test(party)) { writeInVotes += votes; continue; }
    people.push({ name, party, votes });
    if (party === "Republican" || party === "Democrat") partyVotes[party === "Republican" ? "republican" : "democratic"] += votes;
    else if (democratic(party)) partyVotes.democratic += votes;
  }
  const { stateCode, office, district, unexpiredTerm, unopposed = null } = open, candidates = people.sort((left, right) => right.votes - left.votes);
  return { contest: { stateCode, office, district, unexpiredTerm, candidates, writeInVotes, totalVotes: unopposed ? null : candidates.reduce((sum, candidate) => sum + candidate.votes, writeInVotes), unopposed }, partyVotes };
}

/** The Clerk's closing table for one office: party totals by state. */
function published(text: string, office: "Senators" | "Representatives"): ReadonlyMap<string, Readonly<{ republican: number; democratic: number }>> {
  const start = text.search(new RegExp(`Recapitulation of Votes Cast for United States ${office}`)), rows = new Map<string, { republican: number; democratic: number }>();
  if (start < 0) fail(`PUBLISHED_TABLE_MISSING:${office}`);
  for (const line of text.slice(start).split("\n").slice(1)) {
    const name = Object.keys(US_STATE_CODES).find((state) => line.trimStart().startsWith(`${state} .`));
    if (/^\s*Total /.test(line)) break;
    if (!name) continue;
    const cells = line.slice(line.indexOf(name) + name.length).replace(/^\s*\.+/, "").match(/\.{4,}|\d[\d,]*/g)!;
    const cell = (index: number): number => /\d/.test(cells[index] ?? "") ? number(cells[index]!) : 0;
    rows.set(US_STATE_CODES[name]!, { republican: cell(0), democratic: cell(1) });
  }
  return rows;
}

export function parseCongressGeneral(text: string): CongressGeneral[] {
  const parties = partiesIn(text), lines = text.split("\n"), contests: CongressGeneral[] = [], sums = { house: new Map<string, { republican: number; democratic: number }>(), senate: new Map<string, { republican: number; democratic: number }>() };
  let stateCode: string | null = null, office: "house" | "senate" | null = null, open: Open | null = null;
  const finish = (): void => {
    if (open && (open.lines.length > 0 || open.unopposed)) {
      const { contest, partyVotes } = close(open, parties), sum = sums[open.office].get(open.stateCode) ?? { republican: 0, democratic: 0 };
      sums[open.office].set(open.stateCode, { republican: sum.republican + partyVotes.republican, democratic: sum.democratic + partyVotes.democratic });
      contests.push(contest);
    }
    open = null;
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (/^Recapitulation of Votes Cast in /.test(line)) { finish(); office = null; continue; }
    if (/^Recapitulation of Votes Cast for United States/.test(line)) break;
    const heading = Object.keys(US_STATE_CODES).find((state) => state.toUpperCase() === line);
    if (heading) { finish(); office = null; stateCode = US_STATE_CODES[heading]!; continue; }
    // A heading repeated at the top of a page continues the contest before it.
    if (/^FOR /.test(line)) {
      if (/—Continued$/.test(line)) continue;
      finish();
      office = /^FOR UNITED STATES SENATOR/.test(line) ? "senate" : /^FOR UNITED STATES REPRESENTATIVE/.test(line) ? "house" : null;
      if (office === "senate") open = { stateCode: stateCode!, office, district: null, unexpiredTerm: false, lines: [] };
      continue;
    }
    if (!office || line === "" || LAYOUT.test(line)) continue;
    const term = line.match(/^\(For (unexpired|full) term/i);
    if (term) { finish(); open = { stateCode: stateCode!, office, district: null, unexpiredTerm: term[1]!.toLowerCase() === "unexpired", lines: [] }; continue; }
    if (line === "AT LARGE") { finish(); open = { stateCode: stateCode!, office, district: "AL", unexpiredTerm: false, lines: [] }; continue; }
    // "(1)" in place of a count is the Clerk's footnote for a candidate nobody ran against.
    const match = line.match(/^(?:(\d+)\. ?)?(.*?)\s*\.{2,}\s*([\d,]+|\(1\))$/);
    if (!match) continue;
    if (match[1]) { finish(); open = { stateCode: stateCode!, office, district: match[1].padStart(2, "0"), unexpiredTerm: false, lines: [] }; }
    const contest: Open = open ?? fail(`LINE_WITHOUT_CONTEST:${stateCode}:${line}`), label = match[2]!.trim();
    if (match[3] === "(1)") contest.unopposed = { name: label.slice(0, label.lastIndexOf(", ")), party: label.slice(label.lastIndexOf(", ") + 2) };
    else contest.lines.push({ label, votes: number(match[3]!) });
  }
  for (const [key, table] of [["house", published(text, "Representatives")], ["senate", published(text, "Senators")]] as const) {
    for (const [state, votes] of table) {
      const sum = sums[key].get(state);
      if (!sum || sum.republican !== votes.republican || sum.democratic !== votes.democratic) fail(`TOTALS_DIFFER:${key}:${state}:${sum?.republican}/${votes.republican}:${sum?.democratic}/${votes.democratic}`);
    }
    if (table.size !== (key === "house" ? 50 : 33)) fail(`PUBLISHED_TABLE_SIZE:${key}:${table.size}`);
  }
  return contests;
}

export const candidateParty = (party: string): "Democratic" | "Republican" | "Other" => democratic(party) ? "Democratic" : republican(party) ? "Republican" : "Other";

export function readCongressGeneral2024(root = process.cwd(), lock: SourceLock = readSourceLock(root)): readonly CongressGeneral[] {
  const contests = parseCongressGeneral(readRetainedSource(lock, "clerk-text", root).bytes.toString("utf8")), house = contests.filter((contest) => contest.office === "house" && contest.stateCode !== "DC");
  if (house.length !== 435) fail(`HOUSE_SEATS:${house.length}`);
  return contests;
}
