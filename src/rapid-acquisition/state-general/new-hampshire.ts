import { unzipSync } from "fflate";
import { readWorkbookSheet, workbookInteger } from "../intake/workbook";
import { parseCsv } from "../state-legislative-roster";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/** Every sheet of all eleven official workbooks is retained as a pinned CSV
 * zip. Named and multi-member districts retain county and seat count. */
export function parseNewHampshireCsv(text:string):RawGeneralContest[]{
 const rows=parseCsv(text),out:RawGeneralContest[]=[];
 const county=rows.map(r=>r[0]??"").join(" ").match(/State Representatives? - ([A-Z]+) County/i)?.[1];
 let race:{chamber:"upper"|"lower";district:string;seats:number;candidates:{name:string;rawParty:string;votes:number;writeIn:boolean}[]}|null=null;
 let columns:{column:number;name:string;rawParty:string;writeIn:boolean}[]=[],sums:number[]=[],totals:number[]|null=null;
 const integer=(s:string|undefined):number=>{if(s===undefined || s.trim()==="")return 0;const n=Number(s.replace(/,/g,""));if(!Number.isSafeInteger(n)||n<0)throw new Error(`NH_GENERAL_VOTES:${s}`);return n;};
 const flush=()=>{if(!columns.length)return;if(!race)throw new Error("NH_GENERAL_RACE_MISSING");if(totals && sums.some((n,i)=>n!==totals![i]))throw new Error(`NH_GENERAL_RECONCILIATION:${race.district}`);columns.forEach((c,i)=>{const votes=(totals??sums)[i]!;if(c.writeIn){const old=race!.candidates.find(x=>x.writeIn);if(old){old.votes+=votes;return;}}if(race!.candidates.some(x=>x.name===c.name))throw new Error(`NH_GENERAL_DUPLICATE:${race!.district}:${c.name}`);race!.candidates.push({...c,votes});});columns=[];sums=[];totals=null;};
 let recount=false;
 const finish=()=>{flush();if(race){const prior=out.findIndex(r=>r.chamber===race!.chamber&&r.district===race!.district);if(prior>=0){if(!recount)throw new Error("NH_GENERAL_DUPLICATE_DISTRICT");out[prior]=race;}else{if(recount)throw new Error("NH_GENERAL_RECOUNT_WITHOUT_ORIGINAL");out.push(race);}race=null;}};
 for(const row of rows){
  const label=row[0]?.trim()??"",house=label.match(/^District No\.?\s*(\d+)\s*\((\d+)\)/i),senate=label.match(/^State Senate District (\d+)/i);
  if(house||senate){finish();recount=/RECOUNT FIGURES/.test(label);if(house&&!county)throw new Error("NH_GENERAL_COUNTY");race={chamber:house?"lower":"upper",district:house?`${county![0]!.toUpperCase()}${county!.slice(1).toLowerCase()} ${house[1]}`:senate![1]!,seats:house?Number(house[2]):1,candidates:[]};}
  const candidateColumns=row.flatMap((s,column)=>{const m=s.trim().match(/^(.+),\s*([drlui])$/i);return m?[{column,name:m[1]!,rawParty:m[2]!.toUpperCase(),writeIn:false}]:/^Write-Ins?$/i.test(s.trim())?[{column,name:"Write-Ins",rawParty:"",writeIn:true}]:[];});
  if(candidateColumns.some(c=>!c.writeIn)){flush();columns=candidateColumns;sums=columns.map(()=>0);continue;}
  if(!columns.length || !label || /^(?:New Hampshire|State of New Hampshire|State Representatives|11\/05\/2024)/i.test(label))continue;
  const values=columns.map(c=>integer(row[c.column]));
  if(/^Totals?$/i.test(label)){if(totals)throw new Error("NH_GENERAL_TOTAL_DUPLICATE");totals=values;}else if(!totals)values.forEach((n,i)=>sums[i]!+=n);
 }
 finish();return out;
}
const workbooks:StateGeneralSource[]=[
  {
    "id": "nh-2024-house-belknap-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-belknap.xls",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-belknap.xls",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-carroll-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-carroll_0.xlsx",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-carroll_0.xlsx",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-cheshire-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-cheshire_0.xls",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-cheshire_0.xls",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-coos-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-coos_0.xls",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-coos_0.xls",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-grafton-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-grafton_2.xlsx",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-grafton_2.xlsx",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-hillsborough-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-hillsborough_7.xls",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-hillsborough_7.xls",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-merrimack-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-merrimack_2.xlsx",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-merrimack_2.xlsx",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-rockingham-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-rockingham_3.xlsx",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-rockingham_3.xlsx",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-strafford-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-strafford_3.xls",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-strafford_3.xls",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-house-sullivan-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-house-sullivan_0.xlsx",
    "path": "data/source/rapid/state-general/nh/2024-ge-house-sullivan_0.xlsx",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  },
  {
    "id": "nh-2024-senate-workbook",
    "url": "https://www.sos.nh.gov/sites/g/files/ehbemt561/files/inline-documents/sonh/2024-ge-state-senate-district-1-24_4.xls",
    "path": "data/source/rapid/state-general/nh/2024-ge-state-senate-district-1-24_4.xls",
    "cycleYear": 2024,
    "electionDate": "2024-11-05",
    "note": "Official result workbook downloaded from the Secretary of State results page."
  }
];
const extract:StateGeneralSource={id:"nh-2024-general-all-sheets-csv-zip",url:"urn:dsa-seats:nh-2024-general-all-sheets-libreoffice-csv",path:"data/source/rapid/state-general/nh/2024-general-all-sheets-csv.zip",cycleYear:2024,electionDate:"2024-11-05",note:"All sheets of the eleven retained official workbooks; LibreOffice CSV extracts pinned to their workbook parents."};

/**
 * 2026: one workbook per county for the House and fifteen for the Senate, linked from the Secretary of State's
 * "2026 General Election Results" page. sos.nh.gov refuses this project's network, so each is retained from its
 * latest Internet Archive capture, taken December 4 to 18, 2026, after the November recounts and the Ballot Law
 * Commission's decision.
 */
const captures2026: readonly (readonly [capture: string, name: string, sheet: string, contests: number])[] = [
  ["20261204171713", "house-belknap", "rbelkrep", 8],
  ["20261204171724", "house-carroll", "rcarrrep", 8],
  ["20261204172533", "house-cheshire", "rchesrep", 18],
  ["20261204171819", "house-coos", "rcoosrep", 7],
  ["20261204171826", "house-grafton", "rgrafrep", 18],
  ["20261204171837", "house-hillsborough", "rhillrep", 45],
  ["20261204171527", "house-merrimack", "rmerrrep", 30],
  ["20261204171920", "house-rockingham", "rrockrep", 40],
  ["20261204171926", "house-strafford", "rstrarep", 21],
  ["20261204171934", "house-sullivan", "rsullrep", 8],
  ["20261207022259", "state-senate-1", "senate 1", 1],
  ["20261204172220", "state-senate-2", "senate 2", 1],
  ["20261204172227", "state-senate-3", "senate 3", 1],
  ["20261204172307", "state-senate-4", "senate 4", 1],
  ["20261207101335", "state-senate-5", "senate 5", 1],
  ["20261204172321", "state-senate-6", "senate 6", 1],
  ["20261204172401", "state-senate-7", "senate 7", 1],
  ["20261218162849", "state-senate-8", "senate 8", 1],
  ["20261204172417", "state-senate-9", "senate 9", 1],
  ["20261207131104", "state-senate-10-11", "senate 10-11", 2],
  ["20261207043340", "state-senate-12-13", "senate 12-13", 2],
  ["20261204172033", "state-senate-14-16", "senate 14-16", 3],
  ["20261207095619", "state-senate-17-18", "senate 17-18", 2],
  ["20261204172125", "state-senate-19-21", "senate 19-21", 3],
  ["20261204172213", "state-senate-22-24", "senate 22-24", 3],
];
const id2026 = (name: string): string => `nh-2026-${name}-workbook`;
const sheets2026 = new Map(captures2026.map(([, name, sheet]) => [id2026(name), sheet]));
const workbooks2026: readonly StateGeneralSource[] = captures2026.map(([capture, name]) => ({
  id: id2026(name),
  url: `https://web.archive.org/web/${capture}id_/https://www.sos.nh.gov/sites/g/files/ehbemt561/files/media/media_document/2026-ge-${name}.xlsx`,
  path: `data/source/rapid/state-general/nh/2026-ge-${name}.xlsx`,
  cycleYear: 2026,
  electionDate: "2026-11-03",
  note: "Official result workbook linked from the Secretary of State results page, with recount figures; Internet Archive capture.",
}));

const fail2026 = (code: string): never => { throw new Error(`NH_GENERAL_2026_${code}`); };
/** Later counts replace earlier ones: the election-night return, a recount, then a Ballot Law Commission decision. */
type Stage = "return" | "recount" | "decision";

/**
 * A candidate nominated twice is printed with both codes ("r&d", "i&d", "u&d"). The candidate counts for the major
 * party printed first; the raw codes are kept.
 */
const majorParty = (codes: string): "Democratic" | "Republican" | undefined => {
  const first = codes.split("&").find((code) => code === "D" || code === "R");
  return first === "D" ? "Democratic" : first === "R" ? "Republican" : undefined;
};

/**
 * The Secretary of State's printed totals that do not equal their towns. Grafton 9's total for Ella V. Barrett (1,152)
 * leaves out Orange's 88 votes; the towns give 1,240, which is used. She won either way.
 */
const PRINTED_TOTAL_ERRORS: Readonly<Record<string, readonly [towns: number, printed: number]>> = { "Grafton 9|Ella V. Barrett": [1240, 1152] };

/**
 * One county or Senate sheet. A heading row names the candidates ("Amber Schaefer, d") beside the district
 * ("District No. 1 (1)", the number in parentheses being its seats) or, for the Senate and for the later rows of a
 * long House slate, beside the date or nothing. Rows of town votes follow, then "Totals" when a district has more
 * than one town; the towns must add up to it. Recounts appear as a second block for the district with "RECOUNT"
 * before each name, as a "RECOUNT" column after each candidate, or as a "RECOUNT" heading row with its votes under
 * a blank label; Rockingham 14 adds a "BLC Decision" column. The latest count of each candidate is used. A long
 * slate prints its write-ins once, on any of its rows, in the column its first heading row gave them.
 */
export function parseNewHampshire2026(rows: readonly (readonly string[])[]): RawGeneralContest[] {
  type Candidate = { name: string; codes: string; writeIn: boolean; votes: Partial<Record<Stage, number>> };
  type Race = { chamber: "upper" | "lower"; district: string; seats: number; writeInColumn: number | null; candidates: Map<string, Candidate> };
  type Column = { column: number; name: string; stage: Stage; sum: number; total: number | null; filled: boolean };
  const WRITE_INS = "Write-Ins";
  const county = rows.flat().map((cell) => cell.match(/^State Representatives - ([A-Z]+) COUNTY$/)?.[1]).find(Boolean);
  const races = new Map<string, Race>();
  let race: Race | null = null;
  let columns: Column[] = [];
  const flush = (): void => {
    for (const { name, stage, sum, total, filled } of columns) {
      const { votes } = race!.candidates.get(name)!, known = PRINTED_TOTAL_ERRORS[`${race!.district}|${name}`];
      if (total !== null && total !== sum && !(known?.[0] === sum && known[1] === total)) fail2026(`RECONCILIATION:${race!.district}:${name}:${sum}:${total}`);
      if (name === WRITE_INS) { if (filled) votes[stage] = (votes[stage] ?? 0) + sum; continue; }
      if (votes[stage] !== undefined) fail2026(`COUNT_REPEATED:${race!.district}:${name}:${stage}`);
      votes[stage] = filled ? sum : fail2026(`VOTES_MISSING:${race!.district}:${name}`);
    }
    columns = [];
  };
  for (const row of rows) {
    const label = row[0]!.trim();
    const house = label.match(/^District No\. (\d+) \((\d+)\)(?: F)?$/), senate = label.match(/^State Senate District (\d+)$/);
    if (/^(?:District|State Senate)\b/.test(label) && !house && !senate) fail2026(`DISTRICT_LABEL:${label}`);
    if (house || senate) {
      flush();
      if (house && !county) fail2026("COUNTY_MISSING");
      const district = house ? `${county![0]}${county!.slice(1).toLowerCase()} ${house[1]}` : senate![1]!;
      race = races.get(district) ?? { chamber: house ? "lower" : "upper", district, seats: house ? Number(house[2]) : 1, writeInColumn: null, candidates: new Map() };
      races.set(district, race);
    }
    const heading: Column[] = [];
    const add = (column: number, name: string, stage: Stage): void => { heading.push({ column, name, stage, sum: 0, total: null, filled: false }); };
    for (let column = 1; column < row.length; column++) {
      const cell = row[column]!.replace(/\s+/g, " ").trim();
      const later: Stage | null = /^recount$/i.test(cell) ? "recount" : cell === "BLC Decision" ? "decision" : null;
      if (later) {
        // A later count stands right after the one it replaces; alone in the write-in column, it recounts the write-ins.
        const previous = heading.find((entry) => entry.column === column - 1)?.name ?? (column === race?.writeInColumn ? WRITE_INS : fail2026(`COUNT_WITHOUT_CANDIDATE:${label}:${column}`));
        add(column, previous, later);
        continue;
      }
      const recount = cell.startsWith("RECOUNT "), text = cell.replace(/^RECOUNT /, "");
      const ballot = text.match(/^(.+), ([a-z]{1,2}(?:&[a-z])?)$/), named = text.match(/^(.+) WRITE-IN$/);
      if (!ballot && !named && text !== WRITE_INS) continue;
      const name = text === WRITE_INS ? WRITE_INS : (ballot ?? named)![1]!;
      const candidates = race?.candidates ?? fail2026(`CANDIDATE_WITHOUT_DISTRICT:${name}`);
      if (name === WRITE_INS) race!.writeInColumn = column;
      // A name already counted can only return in a recount, and a recount can only name someone already counted.
      else if (candidates.has(name) !== recount) fail2026(`CANDIDATE_REPEATED_OR_UNKNOWN:${race!.district}:${name}`);
      if (!candidates.has(name)) candidates.set(name, { name, codes: ballot ? ballot[2]!.toUpperCase() : "", writeIn: !ballot, votes: {} });
      add(column, name, recount ? "recount" : "return");
    }
    if (heading.length) {
      flush();
      const writeInColumn = race!.writeInColumn;
      if (writeInColumn !== null && !heading.some((entry) => entry.name === WRITE_INS)) add(writeInColumn, WRITE_INS, heading[0]!.stage);
      columns = heading;
      continue;
    }
    if (!columns.length || /^State (?:of New Hampshire|Representatives)\b/.test(label) || !columns.some(({ column }) => row[column]!.trim() !== "")) continue;
    for (const entry of columns) {
      if (entry.total !== null) fail2026(`ROW_AFTER_TOTAL:${race!.district}:${label}`);
      // Rockingham 14's decision cells carry the change in words after the number: "622 (+1 vote, -1 vote =no change)".
      const text = row[entry.column]!.trim().replace(/ \([+-].*\)$/, "");
      const votes = workbookInteger(text, { blankAsZero: entry.name === WRITE_INS });
      if (text !== "") entry.filled = true;
      if (/^totals$/i.test(label)) entry.total = votes; else entry.sum += votes;
    }
  }
  flush();
  return [...races.values()].map(({ chamber, district, seats, candidates }) => ({
    chamber, district, seats,
    candidates: [...candidates.values()].map(({ name, codes, writeIn, votes }) => ({
      name, rawParty: codes, party: majorParty(codes), writeIn, votes: votes.decision ?? votes.recount ?? votes.return ?? 0,
    })),
  }));
}

const rowsOf = (bytes: Buffer, sheetName: string): string[][] => {
  const sheet = readWorkbookSheet(bytes, sheetName);
  return Array.from({ length: sheet.maxRow }, (_, row) => Array.from({ length: sheet.maxColumn }, (_, column) => sheet.at(column + 1, row + 1)));
};

export const NEW_HAMPSHIRE_GENERAL: StateGeneralAdapter = {
  stateCode: "NH",
  authority: "New Hampshire Secretary of State, official general election legislative workbooks",
  sources: [...workbooks2026, ...workbooks, extract],
  expectedContests: Object.fromEntries([...captures2026.map(([, name, , contests]) => [id2026(name), contests]), ...workbooks.map((source) => [source.id, 0]), [extract.id, 226]]),
  parse: (bytes, source) => {
    const sheet = sheets2026.get(source.id);
    if (sheet) return parseNewHampshire2026(rowsOf(bytes, sheet));
    return source.id === extract.id ? Object.entries(unzipSync(bytes)).sort(([a], [b]) => a.localeCompare(b)).flatMap(([, b]) => parseNewHampshireCsv(Buffer.from(b).toString("utf8"))) : [];
  },
};
