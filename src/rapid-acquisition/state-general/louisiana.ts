import { unzipSync } from "fflate";
import { LOUISIANA_OCTOBER_CANDIDATES, LOUISIANA_OCTOBER_WORKBOOK, louisianaOctoberContests } from "../louisiana-october-2023";
import { parseCsv } from "../state-legislative-roster";
import type { RawGeneralContest, StateGeneralAdapter, StateGeneralSource } from "../state-legislative-general-results";

/** The November runoff. All workbook sheets are read; Multi-Parish(Precinct)
 * is the duplicate detailed view. */
export function parseLouisianaGeneralCsv(text:string):RawGeneralContest[]{
 const rows=parseCsv(text),out:RawGeneralContest[]=[];
 for(let i=0;i<rows.length;i++){
  const m=rows[i]![0]?.match(/^State (Senator|Representative) --\s*(\d+)(?:st|nd|rd|th) (?:Senatorial|Representative) District$/);if(!m)continue;
  const names=rows[i+1]!,totals=rows[i+2]!;if(totals[0]!=="Total Votes")throw new Error("LA_GENERAL_TOTAL_MISSING");
  const candidates=names.flatMap((label,c)=>{if(c===0||!label.trim())return[];const party=label.match(/^(.*) \(([A-Z]+)\)$/);const n=totals[c];if(!party||!n||!/^\d+$/.test(n))throw new Error("LA_GENERAL_CANDIDATE");let sum=0;for(let j=i+3;j<rows.length&&rows[j]![0]?.trim();j++){const value=rows[j]![c]?.trim()??"";if(value&&!/^\d+$/.test(value))throw new Error("LA_GENERAL_PARISH_VOTES");sum+=Number(value);}if(sum!==Number(n))throw new Error(`LA_GENERAL_RECONCILIATION:${m[2]}`);return[{name:party[1]!,rawParty:party[2]!,votes:Number(n)}];});
  out.push({chamber:m[1]==="Senator"?"upper":"lower",district:m[2]!,candidates});
 }
 return out;
}
export const LOUISIANA_WORKBOOK:StateGeneralSource={id:"la-2023-general-runoff-workbook",url:"https://s3-us-west-2.amazonaws.com/mediaresults.sos.la.gov/HumanReadableElectionResults/20231118/Election+Results+(11-18-2023).xlsx",path:"data/source/rapid/state-general/la/2023-general-runoff.xlsx",cycleYear:2023,electionDate:"2023-11-18",note:"Official November general runoff workbook, all sheets. Seats won in October or without opposition come from the October files."};
const extract:StateGeneralSource={...LOUISIANA_WORKBOOK,id:"la-2023-general-runoff-all-sheets-csv-zip",url:"urn:dsa-seats:la-2023-general-runoff-all-sheets-libreoffice-csv",path:"data/source/rapid/state-general/la/2023-general-runoff-all-sheets-csv.zip"};

/** The November 18 runoff filled 20 of the 144 seats. The other 124 were settled before it: 56 by a majority of the October 14 ballot, which every party shares, and 68 because one candidate filed. Those contests are the election that filled the seat, so they stand here with October's date. */
const parseRunoff = (bytes: Buffer): RawGeneralContest[] => {
  const races = new Map<string, RawGeneralContest>();
  for (const [name, data] of Object.entries(unzipSync(bytes))) {
    if (name.includes("Multi-Parish(Precinct)")) continue;
    for (const race of parseLouisianaGeneralCsv(Buffer.from(data).toString("utf8"))) {
      const key = `${race.chamber}|${race.district}`;
      if (races.has(key)) throw new Error(`LA_GENERAL_DUPLICATE:${key}`);
      races.set(key, race);
    }
  }
  return [...races.values()];
};

const october = (readSource: (sourceId: string) => Buffer, unopposed: boolean): RawGeneralContest[] =>
  louisianaOctoberContests(readSource(LOUISIANA_OCTOBER_WORKBOOK.id), readSource(LOUISIANA_OCTOBER_CANDIDATES.id))
    .filter(({ outcome }) => outcome === (unopposed ? "unopposed" : "majority"))
    .map(({ chamber, district, candidates }) => ({ chamber, district, candidates: candidates.map(({ name, party, votes }) => ({ name, rawParty: party, votes })) }));

export const LOUISIANA_GENERAL: StateGeneralAdapter = {
  stateCode: "LA", authority: "Louisiana Secretary of State, October 14 and November 18, 2023 results and candidate list",
  sources: [LOUISIANA_WORKBOOK, extract, LOUISIANA_OCTOBER_WORKBOOK, LOUISIANA_OCTOBER_CANDIDATES],
  expectedContests: { [LOUISIANA_WORKBOOK.id]: 0, [extract.id]: 20, [LOUISIANA_OCTOBER_WORKBOOK.id]: 56, [LOUISIANA_OCTOBER_CANDIDATES.id]: 68 },
  parse: (bytes, source, readSource) => source.id === extract.id ? parseRunoff(bytes) : source.id === LOUISIANA_WORKBOOK.id ? [] : october(readSource, source.id === LOUISIANA_OCTOBER_CANDIDATES.id),
};
