import { unzipSync } from "fflate";

import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { parseCsv } from "../state-legislative-roster";

/**
 * Colorado Secretary of State, county-certified general election results on
 * the Clarity ENR system: a zipped summary.csv with one row per candidate and
 * the contest's statewide total. Contest names read "State Representative -
 * District 1 (Vote For 1)" and "State Senator - District 2 (Vote For 1)".
 *
 * All 65 House districts are elected every two years; Senate terms are four
 * years, so the 2022 file supplies the 17 Senate districts not on the 2024
 * ballot. Legislative contests carry no write-in rows; over- and under-votes
 * are contest-level columns and are not counted as votes cast for a
 * candidate. The file is Latin-1 encoded.
 *
 * The 2026 election publishes no summary.zip, so that cycle reads the same
 * system's detailxml.zip: a UTF-8 detail.xml with one Contest element per
 * contest ("State Senator - District 1", voteFor as an attribute) and one
 * Choice per candidate carrying the party and the statewide totalVotes. Its
 * totals match the statewide abstract of votes cast the Secretary of State
 * certified on November 27, 2026. Four Senate districts last elected in 2024
 * (17, 21, 29 and 31) were on the 2026 ballot for the two years left of a
 * vacated term; the publisher's contest name does not mark them, and they are
 * reported as special generals. Certified write-in candidates are published
 * in a separate workbook (15 votes in House 16 and 21 in House 17 in 2026)
 * and are not read here, as in earlier cycles.
 */
const DETAIL_2026 = "co-2026-general-clarity-detailxml-zip";

const SOURCES: readonly StateGeneralSource[] = [
  { id: DETAIL_2026, url: "https://results.enr.clarityelections.com/CO/127407/387525/reports/detailxml.zip", path: "data/source/rapid/state-general/co/2026-general-clarity-detailxml.zip", cycleYear: 2026, electionDate: "2026-11-03", note: "65 House and 21 Senate contests: the 17 districts last elected in 2022 and special generals for the unexpired terms in Senate 17, 21, 29 and 31." },
  { id: "co-2024-general-clarity-summary-zip", url: "https://results.enr.clarityelections.com/CO/122598/367167/reports/summary.zip", path: "data/source/rapid/state-general/co/2024-general-clarity-summary.zip", cycleYear: 2024, electionDate: "2024-11-05", note: "65 House and 18 Senate contests." },
  { id: "co-2022-general-clarity-summary-zip", url: "https://results.enr.clarityelections.com/CO/115903/316199/reports/summary.zip", path: "data/source/rapid/state-general/co/2022-general-clarity-summary.zip", cycleYear: 2022, electionDate: "2022-11-08", note: "65 House contests (superseded by 2024) and 17 Senate contests." },
];

const fail = (code: string): never => { throw new Error(`COLORADO_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);

/** Senate seats on the 2026 ballot for an unexpired term that the publisher's contest name does not mark. */
const SPECIAL_SENATE_2026: ReadonlySet<string> = new Set(["17", "21", "29", "31"]);

const decode = (value: string): string => value.replace(/&quot;/g, "\"").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const attribute = (tag: string, name: string): string => decode(tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? fail(`ATTRIBUTE_MISSING:${name}`));

function parseDetail(xml: string, source: StateGeneralSource): RawGeneralContest[] {
  const contests: RawGeneralContest[] = [];
  for (const block of xml.matchAll(/<Contest\s[^>]*>[\s\S]*?<\/Contest>/g)) {
    const match = attribute(block[0].match(/^<Contest\s[^>]*>/)![0], "text").match(/^State (Representative|Senator) - District (\d+)$/);
    if (!match) continue;
    const chamber = match[1] === "Senator" ? "upper" as const : "lower" as const, district = match[2]!;
    const special = source.id === DETAIL_2026 && chamber === "upper" && SPECIAL_SENATE_2026.has(district);
    const candidates = [...block[0].matchAll(/<Choice\s[^>]*>/g)].map((choice) => ({ name: attribute(choice[0], "text").trim(), rawParty: attribute(choice[0], "party").trim(), votes: integer(attribute(choice[0], "totalVotes")) }));
    contests.push({ chamber, district, seats: integer(attribute(block[0], "voteFor")), ...(special ? { electionKind: "special_general" as const } : {}), candidates });
  }
  return contests;
}

function parse(bytes: Buffer, source: StateGeneralSource): RawGeneralContest[] {
  let files: Record<string, Uint8Array>;
  try { files = unzipSync(new Uint8Array(bytes)); } catch { return fail("ZIP_INVALID"); }
  const detail = files["detail.xml"];
  if (detail) return parseDetail(Buffer.from(detail).toString("utf8"), source);
  const csv = files["summary.csv"] ?? fail("SUMMARY_MISSING");
  const table = parseCsv(Buffer.from(csv).toString("latin1"));
  const header = table[0]!.map((cell) => cell.trim().toLowerCase());
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const contestCol = column("contest name"), nameCol = column("choice name"), partyCol = column("party name"), votesCol = column("total votes");
  const contests = new Map<string, RawGeneralContest & { candidates: { name: string; rawParty: string; votes: number }[] }>();
  for (const row of table.slice(1)) {
    const contest = row[contestCol]!;
    const match = contest.match(/^State (Representative|Senator) - District (\d+) \(Vote For (\d+)\)$/);
    if (!match) continue;
    const entry = contests.get(contest) ?? { chamber: match[1] === "Senator" ? "upper" as const : "lower" as const, district: match[2]!, seats: Number(match[3]), candidates: [] };
    entry.candidates.push({ name: row[nameCol]!.trim(), rawParty: row[partyCol]!.trim(), votes: integer(row[votesCol]!.trim()) });
    contests.set(contest, entry);
  }
  return [...contests.values()];
}

export const COLORADO_GENERAL: StateGeneralAdapter = {
  stateCode: "CO",
  authority: "Colorado Secretary of State, county-certified results (Clarity ENR)",
  sources: SOURCES,
  expectedContests: { [DETAIL_2026]: 86, "co-2024-general-clarity-summary-zip": 83, "co-2022-general-clarity-summary-zip": 82 },
  parse: (bytes, source) => parse(bytes, source),
};
