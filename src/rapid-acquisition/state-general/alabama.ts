import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/** Certified November 28, 2022 canvass. Candidate columns end in Write-In. Read the printed statewide totals;
 * continuation pages contain only county figures and are not additional races. */
export function parseAlabamaGeneral(bytes: Buffer): RawGeneralContest[] {
  const races = new Map<string, { chamber: "upper" | "lower"; district: string; candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] }>();
  for (const page of bytes.toString("utf8").split("\f")) {
    if (!/^Alabama (Senate|House of Representatives) - General Election Results/.test(page.trimStart())) continue;
    const lines = page.split(/\r?\n/);
    const headings = [...page.matchAll(/State (Senator|Representative), District (\d+)/g)];
    const row = lines.findIndex((line) => /^Total\s+\d/.test(line));
    if (row < 0 || !lines[row - 1]?.includes("(")) continue;
    if (!headings.length) throw new Error("AL_GENERAL_PAGE_SHAPE");
    const nameLine = lines[row - 1]!.replace(/Write-In/g, "Write-In (W)");
    const names = [...nameLine.matchAll(/([^()]+?)\s*\(([DRLIW])\)/g)].map((m) => ({ name: m[2] === "W" ? "Write-In" : m[1]!.trim(), rawParty: m[2] === "W" ? "" : m[2]!, writeIn: m[2] === "W" }));
    const numbers = [...lines[row]!.matchAll(/\d[\d,]*/g)];
    if (numbers.length && numbers.length !== names.length) throw new Error(`AL_GENERAL_COLUMN_COUNT:${nameLine}:${numbers.length}/${names.length}`);
    const groups: typeof names[] = []; let group: typeof names = [];
    for (const name of names) { group.push(name); if (name.writeIn) { groups.push(group); group = []; } }
    if (group.length || groups.length !== headings.length) throw new Error(`AL_GENERAL_DISTRICT_COLUMNS:${headings.map(h=>h[0])}:${nameLine}`);
    let offset = 0;
    for (let h = 0; h < headings.length; h++) {
      const heading = headings[h]!, key = `${heading[1]}:${heading[2]}`;
      const candidates = groups[h]!.map((candidate, index) => ({...candidate, votes: numbers.length ? Number(numbers[offset + index]![0].replace(/,/g, "")) : 0}));
      const old = races.get(key);
      if (old && JSON.stringify(old.candidates.map(c => ({name:c.name,rawParty:c.rawParty,writeIn:c.writeIn}))) !== JSON.stringify(groups[h])) throw new Error(`AL_GENERAL_HEADER_DRIFT:${key}`);
      if (!old && !numbers.length) throw new Error(`AL_GENERAL_TOTAL_MISSING:${key}`);
      const race = old ?? { chamber: heading[1] === "Senator" ? "upper" as const : "lower" as const, district: heading[2]!, candidates };
      if (old && numbers.length) throw new Error(`AL_GENERAL_DUPLICATE_TOTAL:${key}`);
      races.set(key, race); offset += candidates.length;
    }
  }
  return [...races.values()];
}

/**
 * 2026: the canvass the State Canvassing Board certified on November 23, 2026 is published as a scan with no text
 * layer, in the 2022 layout (PDF pages 39 to 149 odd carry each table's printed Total row). The build reads a
 * reviewed transcription: one row per candidate with the PDF page, chamber, district, party letter and name as
 * printed, write-in flag and the printed Total. Every total was read off the scan and compared with the sum of the
 * Secretary of State's precinct-level workbooks (2026GeneralElectionPrecinctResults.zip, saved November 16, 2026):
 * 332 of 333 figures agree. Senate 10, Jesse Battles (I), is 20,392 in the canvass and 20,378 in the workbooks
 * (Cherokee 3,493 against 3,492, Etowah 15,759 against 15,746); the canvass county figures sum to its total, and the
 * canvass controls. A Cherokee County recount of Senate 10 on November 25, 2026 reported Battles 3,492 there; the
 * state has published no amended canvass.
 */
const TRANSCRIPTION_HEADER = "page\tchamber\tdistrict\tparty\tcandidate\twrite_in\tvotes";
function parseAlabamaTranscription(bytes: Buffer): RawGeneralContest[] {
  const lines = bytes.toString("utf8").split("\n").filter((line) => line !== "");
  if (lines[0] !== TRANSCRIPTION_HEADER) throw new Error("AL_GENERAL_TRANSCRIPTION_HEADER");
  const races = new Map<string, { chamber: "upper" | "lower"; district: string; candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] }>();
  for (const line of lines.slice(1)) {
    const [page, chamber, district, party, name, writeIn, votes, extra] = line.split("\t");
    if (extra !== undefined || !/^\d+$/.test(page ?? "") || (chamber !== "upper" && chamber !== "lower") || !/^[1-9]\d*$/.test(district ?? "") || !name || !/^(?:yes|no)$/.test(writeIn ?? "") || !/^\d+$/.test(votes ?? "")) throw new Error(`AL_GENERAL_TRANSCRIPTION_ROW:${line}`);
    if (writeIn === "yes" ? party !== "" || name !== "Write-In" : !/^[DRLI]$/.test(party ?? "")) throw new Error(`AL_GENERAL_TRANSCRIPTION_PARTY:${line}`);
    const key = `${chamber}:${district}`, race = races.get(key) ?? { chamber, district: district!, candidates: [] };
    if (race.candidates.some((candidate) => candidate.writeIn)) throw new Error(`AL_GENERAL_TRANSCRIPTION_ORDER:${line}`);
    race.candidates.push({ name, rawParty: party!, votes: Number(votes), writeIn: writeIn === "yes" }); races.set(key, race);
  }
  return [...races.values()];
}

export const ALABAMA_GENERAL: StateGeneralAdapter = {
  stateCode: "AL", authority: "Alabama Secretary of State, certified general canvasses of the State Canvassing Board (November 28, 2022; November 23, 2026)",
  sources: [{ id: "al-2022-general-certified-canvass-pdf", url: "https://www.sos.alabama.gov/sites/default/files/election-data/2022-11/Final%20Canvass%20of%20Results%20%28canvassed%20by%20state%20canvassing%20board%2011-28-2022%29.pdf", path: "data/source/rapid/state-general/al/2022-general-certified-canvass.pdf", cycleYear: 2022, electionDate: "2022-11-08", note: "All 105 House and 35 Senate districts; certified statewide totals.", pdfLayoutExtract: true },
    { id: "al-2026-general-certified-canvass-pdf", url: "https://www.sos.alabama.gov/sites/default/files/election-2026/2026StateCertificationofGeneralElectionResults-Canvassing.pdf", path: "data/source/rapid/state-general/al/2026-general-certified-canvass.pdf", cycleYear: 2026, electionDate: "2026-11-03", note: "All 105 House and 35 Senate districts (140 contests); certified statewide totals, certified by the State Canvassing Board on November 23, 2026, read from a reviewed transcription of the scanned canvass.", transcription: true }],
  expectedContests: { "al-2022-general-certified-canvass-pdf": 140, "al-2026-general-certified-canvass-pdf": 140 },
  parse: (bytes: Buffer, source: StateGeneralSource) => source.transcription ? parseAlabamaTranscription(bytes) : parseAlabamaGeneral(bytes),
};
