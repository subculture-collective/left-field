import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";
import { ordinalNumber } from "../state-primary/illinois";

/**
 * Illinois State Board of Elections, general-election vote totals export
 * (tab-delimited, Latin-1, one row per candidate statewide). Office names
 * read "50TH REPRESENTATIVE" and "31ST SENATE". All 118 House districts are
 * elected every two years; the Senate is staggered, so the 2022 file (all 59
 * Senate districts after redistricting) supplies the districts not on the
 * 2024 ballot. Rows with no party are write-in candidates.
 *
 * For 2026 the board publishes only the official canvass book (PDF), read
 * through its pinned `pdftotext -layout` extract in the layout the 2026
 * primary adapter reads: the office ("STATE SENATOR"), the district spelled
 * out ("FIFTY-NINTH LEGISLATIVE DISTRICT"), then one summary line per
 * candidate with party, total and percent. Write-in lines carry no party and
 * end "W-I". County tables follow and are not read.
 *
 * Senate terms run two or four years by group of districts. The canvass does not say which, so the board's 2026
 * candidate guide, which lists the districts under "For 2-year terms" and "For 4-year terms", is retained beside it
 * and gives each 2026 Senate contest its term. The board's site refuses automated requests, so the retained copy is
 * the one the DeKalb County clerk publishes.
 */
const GUIDE_2026 = "il-2026-candidates-guide-pdf";
const SOURCES: readonly StateGeneralSource[] = [
  {
    id: "il-2026-general-vote-totals-pdf",
    url: "https://elections.il.gov/NewDocDisplay.aspx?khDtbt6dhc8zLboSZnz8zqVh5SQVox7uAOAe2nieWDAlNyd4%2btjArHsz9xVXIJ4p6Y57u3FvWw0%2bgnNWdT3uKyV44EJPSNKJqSNPoTMrt%2fmA2Vga9kq1ZX6%2f0lBROK1DmIXy%2fEucNyaXZqwll6ndvejVr6lkKL1sYsp9%2bSoVxwYUC5MB9a8%2fdRmQCJg81KsXkrD1hsTpmew2BYj2n3bVZ01cpHMFtu0C",
    path: "data/source/rapid/state-general/il/2026-general-totals.pdf",
    cycleYear: 2026,
    electionDate: "2026-11-03",
    note: "Official canvass book, 2026GEOfficialVote.pdf, certified 2026-12-04: 118 House and 39 Senate contests (every district except 1, 4, 7, ... 58, elected in 2024 for four years).",
    pdfLayoutExtract: true,
  },
  {
    id: GUIDE_2026,
    url: "https://dekalbcountyclerkil.gov/wp-content/uploads/2026/07/2026candidatesguide_639195480298774670.pdf",
    path: "data/source/rapid/state-general/il/2026-candidates-guide.pdf",
    cycleYear: 2026,
    electionDate: "2026-11-03",
    note: "State Board of Elections 2026 Candidate's Guide, amended 2026-02-17: the Senate districts elected for two and for four years.",
    pdfLayoutExtract: true,
  },
  {
    id: "il-2024-general-vote-totals-txt",
    url: "https://elections.il.gov/NewDocDisplay.aspx?khDtbt6dhc8zLboSZnz8zqVh5SQVox7uAOAe2nieWDAlNyd4%2btjArHsz9xVXIJ4p6Y57u3FvWw0%2bgnNWdT3uKyV44EJPSNKJqSNPoTMrt%2fmA2Vga9kq1Ze1iXEwZay4hPK3eAEa%2f2we615l6oeLwg6WnqfsqBpfSiMD2IVAStFjXpRXB%2fbuc8Fffiv7E9yHUq3z9uD%2bG6NY%3d",
    path: "data/source/rapid/state-general/il/2024-general-totals.txt",
    cycleYear: 2024,
    electionDate: "2024-11-05",
    note: "118 House and 24 Senate contests.",
  },
  {
    id: "il-2022-general-vote-totals-txt",
    url: "https://elections.il.gov/NewDocDisplay.aspx?khDtbt6dhc8zLboSZnz8zqVh5SQVox7uAOAe2nieWDAlNyd4%2btjArHsz9xVXIJ4p6Y57u3FvWw0%2bgnNWdT3uKyV44EJPSNKJqSNPoTMrt%2fmA2Vga9kq1ZSMw8T%2bTP0Bu5MYScFngpt7DT1jIISrO8vbwEz2j1UaUFk4Ught6jyKPD0J6ZjQaef6%2fy5lLn0i%2brhqAS%2fOCDIRvrRtL96BN5g%3d%3d",
    path: "data/source/rapid/state-general/il/2022-general-totals.txt",
    cycleYear: 2022,
    electionDate: "2022-11-08",
    note: "118 House and all 59 Senate contests; House rows are superseded by 2024.",
  },
];

const fail = (code: string): never => { throw new Error(`ILLINOIS_GENERAL_${code}`); };
const integer = (value: string): number => /^\d+$/.test(value) ? Number(value) : fail(`INTEGER_INVALID:${value}`);
const unquote = (value: string): string => value.replace(/^"(.*)"$/, "$1").trim();

function parse(bytes: Buffer): RawGeneralContest[] {
  const lines = bytes.toString("latin1").split(/\r?\n/).filter((line) => line.trim() !== "");
  const header = lines[0]!.split("\t").map(unquote);
  const column = (name: string): number => { const index = header.indexOf(name); return index >= 0 ? index : fail(`COLUMN_MISSING:${name}`); };
  const officeCol = column("OfficeName"), firstCol = column("CanFirstName"), lastCol = column("CanLastName"), votesCol = column("Votes"), partyCol = column("PartyAbbrev"), seatsCol = column("VoteFor");
  const contests = new Map<string, RawGeneralContest & { candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] }>();
  for (const line of lines.slice(1)) {
    const cells = line.split("\t").map(unquote);
    const office = cells[officeCol]!;
    const match = office.match(/^(\d+)(?:ST|ND|RD|TH) (SENATE|REPRESENTATIVE)$/);
    if (!match) continue;
    const chamber = match[2] === "SENATE" ? "upper" as const : "lower" as const;
    const entry = contests.get(office) ?? { chamber, district: match[1]!, seats: integer(cells[seatsCol]!), candidates: [] };
    const rawParty = cells[partyCol]!;
    entry.candidates.push({ name: `${cells[firstCol]} ${cells[lastCol]}`.replace(/\s+/g, " ").trim(), rawParty, votes: integer(cells[votesCol]!), writeIn: rawParty === "" });
    contests.set(office, entry);
  }
  return [...contests.values()];
}

const CHAMBERS: Readonly<Record<string, readonly ["upper" | "lower", string]>> = { "STATE SENATOR": ["upper", "LEGISLATIVE"], "REPRESENTATIVE IN THE GENERAL ASSEMBLY": ["lower", "REPRESENTATIVE"] };
const CANDIDATE = /^\s*(?:\(Won\)\s+)?(\S.*?)\s{2,}(?:([A-Z]{2,4})\s+)?([\d,]+)\s+(?:<\s*\.01|[\d.]+)%(\s+W-I)?\s*$/;

/** The 2026 canvass book's layout extract: a candidate summary per contest, read until its county table starts. */
function parseCanvass(bytes: Buffer): RawGeneralContest[] {
  const contests: { chamber: "upper" | "lower"; district: string; candidates: { name: string; rawParty: string; votes: number; writeIn: boolean }[] }[] = [];
  let office: readonly ["upper" | "lower", string] | null = null, current: (typeof contests)[number] | null = null;
  for (const line of bytes.toString("utf8").split(/\r?\n/)) {
    const text = line.trim();
    if (current) {
      if (/^COUNTY\s+PLURALITY\b/.test(text)) { current = null; continue; }
      if (text === "" || /^PLURALITY [\d,]+\([A-Z]+\)$/.test(text) || /^\d+$/.test(text) || /^[A-Z]{2,4}(?:\s+[A-Z]{2,4})*$/.test(text)) continue;
      const candidate = line.match(CANDIDATE) ?? fail(`CANVASS_LINE:${current.chamber}:${current.district}:${text}`);
      if (!candidate[2] !== !!candidate[4]) fail(`CANVASS_WRITE_IN:${current.chamber}:${current.district}:${text}`);
      current.candidates.push({ name: candidate[1]!.replace(/\s+/g, " "), rawParty: candidate[2] ?? "", votes: integer(candidate[3]!.replace(/,/g, "")), writeIn: !!candidate[4] });
      continue;
    }
    if (/^[A-Z][A-Z ()./,-]+$/.test(text) && !/\s{2}/.test(text) && text !== "COUNTY") {
      // The district line follows its office title; it sometimes loses its last word ("FIFTY-NINTH LEGISLATIVE").
      const district = office && text.match(/^([A-Z-]+(?: HUNDRED(?:TH| AND [A-Z-]+))?) (LEGISLATIVE|REPRESENTATIVE|CONGRESSIONAL)(?: DISTRICT)?$/);
      if (office && district) {
        if (district[2] !== office[1]) fail(`CANVASS_DISTRICT_KIND:${text}`);
        current = { chamber: office[0], district: String(ordinalNumber(district[1]!)), candidates: [] };
        contests.push(current);
      }
      office = CHAMBERS[text] ?? null;
    }
  }
  return contests;
}

/**
 * The 2026 Senate districts elected for four years, from the candidate guide. Every other district on the ballot is
 * in its two-year list, where the guide prints "26", also a four-year district, for 36. That one misprint is allowed
 * for; any other disagreement between the lists fails.
 */
function fourYearSenate(guide: Buffer): ReadonlySet<string> {
  const lines = guide.toString("utf8").split(/\r?\n/);
  // Each list fills the page's left column over at most three lines; the right column holds qualifications.
  const districts = (heading: string): string[] => {
    const start = lines.findIndex((line) => line.startsWith(heading));
    if (start < 0) fail(`GUIDE_HEADING:${heading}`);
    return [lines[start]!.slice(heading.length), lines[start + 1]!, lines[start + 2]!].flatMap((line) => line.trim().split(/\s{2,}/)[0]!.match(/\d+/g) ?? []);
  };
  const two = districts("For 2-year terms:"), four = new Set(districts("For 4-year terms:"));
  if (two.length !== 19 || four.size !== 20 || two.filter((district) => four.has(district)).join() !== "26") fail("GUIDE_DISTRICTS");
  return four;
}

export const ILLINOIS_GENERAL: StateGeneralAdapter = {
  stateCode: "IL",
  authority: "Illinois State Board of Elections, general election vote totals",
  sources: SOURCES,
  expectedContests: { "il-2026-general-vote-totals-pdf": 157, [GUIDE_2026]: 0, "il-2024-general-vote-totals-txt": 142, "il-2022-general-vote-totals-txt": 177 },
  parse: (bytes, source, readSource) => {
    if (source.id === GUIDE_2026) return [];
    if (!source.pdfLayoutExtract) return parse(bytes);
    const four = fourYearSenate(readSource(GUIDE_2026));
    return parseCanvass(bytes).map((contest) => contest.chamber === "upper" && !four.has(contest.district) ? { ...contest, termYears: 2 } : contest);
  },
};
