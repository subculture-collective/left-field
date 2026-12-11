import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/**
 * Texas Secretary of State.
 *
 * 2026: the Official Canvass Report (PDF; Civix election id 53815), read from
 * its pinned `pdftotext -layout` extract. Each office prints a header line
 * ("STATE SENATOR, DISTRICT 1", "STATE REPRESENTATIVE DISTRICT 1"), one line
 * per candidate (name, party code, canvass votes, percent) and a "Total" line,
 * which is checked against the candidate sum. A long name wraps to the line
 * below its votes. Unopposed candidates are printed; the report covers all 150
 * House districts and the 16 Senate districts on the ballot. It is the
 * tabulation the Governor certified in his Statement of Canvass of 2026-12-04
 * (documentcloud.org/documents/28969614, pages 2 to 91). The House 93 winner,
 * Ericka Lomick, was ruled ineligible that day, so that seat stays vacant until
 * a special election; the House 61 recount was under way. The Civix API
 * answers the report URL with JSON whose "upload" field is the PDF in base64;
 * the retained PDF is that field decoded and placed by hand, as for the 2026
 * primary canvasses.
 *
 * 2024 and 2022: the election night reporting data behind
 * results.texas-election.com. "Districted.json" for an election lists every
 * district race with each candidate's party code and vote total. Races read
 * "STATE REPRESENTATIVE DISTRICT 1" and "STATE SENATOR, DISTRICT 6";
 * incumbents carry " (I)", which is removed. Party "W" is a write-in.
 *
 * The 2024 file (election 49664) includes uncontested races and covers all
 * 150 House districts and the 15 Senate districts on that ballot. The 2022
 * file (election 47009) omits uncontested races, so it is read only for
 * Senate districts; the 2024 and 2026 contests together cover all 31 and
 * supersede it. That site sits behind a bot filter that blocks this project's
 * usual network path; its files were retained through a residential connection.
 */
const BROWSER = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36";
const SOURCES: readonly StateGeneralSource[] = [
  { id: "tx-2026-general-official-canvass-pdf", url: "https://goelect.txelections.civixapps.com/api-ivis-system/api/s3/enr/electionReports/53815/OfficialCanvassReport/pdf", path: "data/source/rapid/state-general/tx/2026-general-official-canvass.pdf", cycleYear: 2026, electionDate: "2026-11-03", note: "150 House and 16 Senate contests, uncontested included; certified by the Governor on 2026-12-04. The API answers with JSON whose \"upload\" field is the PDF in base64; the decoded PDF was placed at its path by hand.", userAgent: BROWSER, pdfLayoutExtract: true },
  { id: "tx-2024-general-districted-json", url: "https://results.texas-election.com/static/data/election/49664/1012/Districted.json", path: "data/source/rapid/state-general/tx/2024-general-districted.json", cycleYear: 2024, electionDate: "2024-11-05", note: "150 House and 15 Senate contests, uncontested included.", userAgent: BROWSER },
  { id: "tx-2022-general-districted-json", url: "https://results.texas-election.com/static/data/election/47009/242/Districted.json", path: "data/source/rapid/state-general/tx/2022-general-districted.json", cycleYear: 2022, electionDate: "2022-11-08", note: "Read only for the 21 contested Senate races; uncontested races are omitted.", userAgent: BROWSER },
];

type Race = { N: string; Candidates: { N: string; P: string; V: number }[] };
const fail = (code: string): never => { throw new Error(`TEXAS_GENERAL_${code}`); };

/** The official canvass report's `pdftotext -layout` extract. */
function parseCanvass(bytes: Buffer, source: StateGeneralSource): RawGeneralContest[] {
  type Open = { chamber: "upper" | "lower"; district: string; candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] };
  const contests: RawGeneralContest[] = [];
  let current: Open | null = null, afterCandidate = false;
  for (const raw of bytes.toString("utf8").split(/\r?\n/)) {
    const line = raw.replace(/\f/g, "").trimEnd(), wraps = afterCandidate;
    afterCandidate = false;
    const race = line.match(/^STATE (SENATOR,|REPRESENTATIVE) DISTRICT (\d+)\s{2,}/);
    if (race) {
      if (current) fail(`NO_TOTAL:${source.id}:${current.chamber}:${current.district}`);
      current = { chamber: race[1] === "SENATOR," ? "upper" : "lower", district: race[2]!, candidates: [] };
      continue;
    }
    if (!current) continue;
    const candidate = line.match(/^(\S.*?)\s{2,}([A-Z]{3})\s+([\d,]+)\s+[\d.]+ %$/);
    if (candidate) { current.candidates.push({ name: candidate[1]!, rawParty: candidate[2] === "WRI" ? "" : candidate[2]!, votes: Number(candidate[3]!.replace(/,/g, "")), writeIn: candidate[2] === "WRI" }); afterCandidate = true; continue; }
    const total = line.match(/^\s+Total\s+([\d,]+)$/);
    if (total) {
      if (current.candidates.length === 0 || current.candidates.reduce((sum, row) => sum + row.votes, 0) !== Number(total[1]!.replace(/,/g, ""))) fail(`TOTAL_MISMATCH:${source.id}:${current.chamber}:${current.district}`);
      contests.push({ ...current, candidates: current.candidates.map((row) => ({ ...row, name: row.name.replace(/\s*\(I\)$/, "") })) });
      current = null;
      continue;
    }
    // Text directly under a candidate line is the rest of a wrapped name.
    if (wraps && line !== "") current.candidates.at(-1)!.name += ` ${line.trim()}`;
  }
  return contests;
}

function parse(bytes: Buffer, source: StateGeneralSource): RawGeneralContest[] {
  if (source.pdfLayoutExtract) return parseCanvass(bytes, source);
  const document = JSON.parse(bytes.toString("utf8")) as { Races?: Race[] };
  if (!Array.isArray(document.Races)) fail(`SHAPE:${source.id}`);
  return document.Races!.flatMap((race): RawGeneralContest[] => {
    const match = race.N.match(/^STATE (SENATOR,|REPRESENTATIVE) DISTRICT (\d+)$/);
    if (!match) return [];
    const chamber = match[1] === "SENATOR," ? "upper" as const : "lower" as const;
    if (source.cycleYear === 2022 && chamber === "lower") return [];
    return [{ chamber, district: match[2]!, candidates: race.Candidates.map((candidate) => ({ name: candidate.N.replace(/\s*\(I\)\s*$/, "").trim(), rawParty: candidate.P === "W" ? "" : candidate.P, votes: candidate.V, writeIn: candidate.P === "W" })) }];
  });
}

export const TEXAS_GENERAL: StateGeneralAdapter = {
  stateCode: "TX",
  authority: "Texas Secretary of State, official canvass report and election night reporting results",
  sources: SOURCES,
  expectedContests: { "tx-2026-general-official-canvass-pdf": 166, "tx-2024-general-districted-json": 165, "tx-2022-general-districted-json": 21 },
  parse,
};
