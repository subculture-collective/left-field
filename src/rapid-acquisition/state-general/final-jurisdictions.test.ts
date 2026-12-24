import { describe, expect, it } from "vitest";
import { parseCsv } from "../state-legislative-roster";
import { readFileSync } from "node:fs";
import { ALABAMA_GENERAL } from "./alabama";
import { MISSISSIPPI_GENERAL } from "./mississippi";
import { NEBRASKA_GENERAL } from "./nebraska";
import { NEW_HAMPSHIRE_GENERAL, parseNewHampshire2026, parseNewHampshireCsv } from "./new-hampshire";
import { OKLAHOMA_GENERAL, parseOklahomaGeneral } from "./oklahoma";
import { LOUISIANA_GENERAL } from "./louisiana";
import { DISTRICT_OF_COLUMBIA_GENERAL } from "./district-of-columbia";
import { buildStateLegislativeGeneralResults } from "../state-legislative-general-results";
import { readSourceLock } from "../intake/source-lock";

const adapters = [ALABAMA_GENERAL, MISSISSIPPI_GENERAL, NEBRASKA_GENERAL, NEW_HAMPSHIRE_GENERAL, OKLAHOMA_GENERAL, LOUISIANA_GENERAL, DISTRICT_OF_COLUMBIA_GENERAL];
describe("remaining state and DC general-result sources", () => {
  it("closes each declared source and preserves nonpartisan and omitted-race boundaries", () => {
    const results = buildStateLegislativeGeneralResults(process.cwd(), readSourceLock(), adapters);
    expect(results.states.map(s => [s.stateCode, s.contests])).toEqual([["AL",280],["DC",17],["LA",144],["MS",174],["NE",75],["NH",453],["OK",221]]);
    const race = (state:string, chamber:string, district:string, year:number) => results.contests.find(c=>c.stateCode===state && c.chamber===chamber && c.district===district && c.cycleYear===year)!;
    expect(race("AL","upper","2",2022).candidates.map(c=>[c.name,c.votes])).toEqual([["Tom Butler",25951],["Kim Caudle Lewis",20749],["Write-In",43]]);
    expect(race("AL","lower","85",2022).totalVotes).toBe(12335);
    // These candidates start a new page before their district heading repeats.
    expect(race("MS","upper","3",2023).candidates[0]).toMatchObject({name:"Kathy Leath Chism",votes:13786});
    expect(race("MS","upper","17",2023).candidates[0]?.name).toBe("Chuck Younger");
    expect(new Set(results.contests.filter(c=>c.stateCode==="NE").map(c=>c.district)).size).toBe(49);
    expect(results.contests.filter(c=>c.stateCode==="NE").every(c=>c.democraticMarginPercentagePoints===null && c.candidates.every(p=>p.rawParty==="Nonpartisan"))).toBe(true);
    // The canvass book heads a contest for the rest of a term "Two Year Term".
    expect(results.contests.filter(c=>c.termYears!==undefined).map(c=>[c.stateCode,c.cycleYear,c.district,c.termYears]).sort()).toEqual([["NE",2022,"31",2],["NE",2026,"41",2]]);
    const recount=race("NH","lower","Strafford 4",2024);
    expect(recount.seats).toBe(3);
    expect(recount.candidates.find(c=>c.name==="Heath Howard")?.votes).toBe(4200);
    expect(race("NH","upper","24",2024)).toBeDefined();
    expect(results.contests.filter(c=>c.stateCode==="DC" && c.district==="At-Large").map(c=>[c.position,c.seats]).sort()).toEqual([["2022",2],["2024",2],["2026",2]]);
    // Of Louisiana's 144 seats, 68 had one candidate, 56 were won in October and 20 went to the November runoff.
    const louisiana=results.contests.filter(c=>c.stateCode==="LA"), on=(date:string)=>louisiana.filter(c=>c.electionDate===date);
    expect([on("2023-10-14").filter(c=>c.unopposedWithoutCount).length,on("2023-10-14").filter(c=>!c.unopposedWithoutCount).length,on("2023-11-18").length]).toEqual([68,56,20]);
    expect(new Set(louisiana.map(c=>`${c.chamber} ${c.district}`)).size).toBe(144);
    expect(race("OK","upper","46",2024).electionKind).toBe("special_general");
  });

  it("rejects changed Oklahoma vote-channel sums", () => {
    const bytes=readFileSync(OKLAHOMA_GENERAL.sources[0]!.path);
    const text=bytes.toString("utf8");
    const rows=parseCsv(text);const row=rows.find(r=>r[3]?.startsWith("FOR STATE REPRESENTATIVE"))!;
    row[10]=String(Number(row[10])+1);
    const tampered=rows.map(r=>r.map(v=>'"'+v.replace(/"/g,'""')+'"').join(",")).join("\n");
    expect(()=>parseOklahomaGeneral(Buffer.from(tampered))).toThrow("OK_GENERAL_VOTE_RECONCILIATION");
  });

  it("reconciles NH town totals and permits only an explicit recount replacement", () => {
    const source='State Representatives - BELKNAP County\nDistrict No. 1 (1),"Ann Able, d","Bob Baker, r"\nTown,12,10\nTotals,12,10\n';
    expect(parseNewHampshireCsv(source)[0]?.candidates.map(c=>c.votes)).toEqual([12,10]);
    expect(()=>parseNewHampshireCsv(source.replace('Totals,12,10','Totals,13,10'))).toThrow("NH_GENERAL_RECONCILIATION");
    expect(()=>parseNewHampshireCsv(source+source)).toThrow("NH_GENERAL_DUPLICATE_DISTRICT");
  });

  it("reads NH's 2026 workbooks: every seat, the latest count, and only the one known printed-total error", () => {
    const contests = NEW_HAMPSHIRE_GENERAL.sources.filter((source) => source.cycleYear === 2026).flatMap((source) => NEW_HAMPSHIRE_GENERAL.parse(readFileSync(source.path), source, readFileSync));
    const house = contests.filter((contest) => contest.chamber === "lower"), votes = (district: string) => contests.find((contest) => contest.district === district)?.candidates.map((candidate) => [candidate.name, candidate.votes]);
    expect([house.length, house.reduce((sum, contest) => sum + (contest.seats ?? 1), 0), contests.length - house.length]).toEqual([203, 400, 24]);
    // The Ballot Law Commission's decision, after the return and the recount.
    expect(votes("Rockingham 14")).toEqual([["Paul C. Paone", 2085], ["Pam Brown", 2084], ["Kenneth L. Weyler", 2159], ["Write-Ins", 16]]);
    expect(votes("Grafton 9")?.[0]).toEqual(["Ella V. Barrett", 1240]);

    const sheet = (...rows: string[][]) => [["State Representatives - BELKNAP COUNTY", "", "", "", ""], ["District No. 1 (1)", "Ann Able, d", "Bob Baker, r", "Write-Ins", ""], ["Alton", "12", "10", "", ""], ["Barnstead", "3", "6", "1", ""], ...rows];
    const totals = ["Totals", "15", "16", "1", ""];
    expect(parseNewHampshire2026(sheet(totals))[0]).toMatchObject({ chamber: "lower", district: "Belknap 1", seats: 1, candidates: [{ name: "Ann Able", party: "Democratic", votes: 15 }, { name: "Bob Baker", party: "Republican", votes: 16 }, { name: "Write-Ins", writeIn: true, votes: 1 }] });
    const recount = parseNewHampshire2026(sheet(totals, ["District No. 1 (1)", "RECOUNT Ann Able, d", "RECOUNT Bob Baker, r", "", ""], ["Alton", "13", "10", "", ""], ["Barnstead", "4", "6", "", ""], ["Totals", "17", "16", "", ""]));
    expect(recount[0]?.candidates.map((candidate) => candidate.votes)).toEqual([17, 16, 1]);
    expect(() => parseNewHampshire2026(sheet(["Totals", "15", "17", "1", ""]))).toThrow("NH_GENERAL_2026_RECONCILIATION");
    expect(() => parseNewHampshire2026(sheet(totals, ["District No. 1 (1)", "Ann Able, d", "Bob Baker, r", "", ""]))).toThrow("NH_GENERAL_2026_CANDIDATE_REPEATED_OR_UNKNOWN");
  });
});
