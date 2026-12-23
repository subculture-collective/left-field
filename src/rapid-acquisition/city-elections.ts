import data from "./city-elections-2027.json";
import { FRIDAY, MONDAY, THURSDAY, TUESDAY, type DateRule } from "./primary-calendar-rules";

/**
 * City elections in 2027: who is up, and when candidates have to file. Read by
 * hand from city, county and state pages on `checkedOn`. No score uses it.
 *
 * "published": an official page gives the date. "reported": a news report or
 * another unofficial page gives it. "law": worked out with the filing rule
 * named in `rule`. "open": no date, and `text` says what is known.
 */
export type CityDeadlineBasis = "published" | "reported" | "law" | "open";
export type CityFact = "filing" | "seats" | "dates";
export interface CityOffice { readonly name: string; readonly up: number | null; readonly total: number | null; readonly how: string | null }
export interface CitySource { readonly url: string; readonly label: string; readonly official: boolean; readonly for: readonly CityFact[]; readonly quotes: readonly string[] }
export interface CityElection {
  readonly id: string;
  readonly city: string;
  readonly stateCode: string;
  /** Census place, or the county of a merged city and county. */
  readonly area: string;
  readonly offices: readonly CityOffice[];
  /** "worked_out": taken from who was elected last time and how long the term is, not from a 2027 list. */
  readonly seats: "published" | "worked_out";
  readonly ballot: "partisan" | "nonpartisan" | null;
  readonly opens: string | null;
  readonly deadline: Readonly<{ date: string | null; basis: CityDeadlineBasis; rule: string | null; time?: string | null; text?: string }>;
  readonly primary: Readonly<{ date: string | null; kind: string | null }> | null;
  readonly general: string | null;
  readonly runoff: string | null;
  readonly toFile: string | null;
  readonly note: string | null;
  /** 2024, Harris minus Trump. "precincts": the city's own precincts added up. "districts": estimated from legislative districts that are mostly inside it. */
  readonly president: Readonly<{ margin: number; from: "precincts" | "districts" }> | null;
  readonly sources: readonly CitySource[];
}
/** A city whose next regular election is after 2027. */
export interface LaterCity { readonly id: string; readonly city: string; readonly stateCode: string; readonly area: string; readonly next: number; readonly note: string | null; readonly source: Readonly<{ url: string; label: string; official: boolean }> }

export interface CityFilingRule {
  readonly text: string;
  readonly time?: string;
  /** Absent where the date comes from a published calendar and needs no arithmetic. */
  readonly counts?: Readonly<{ from: "primary" | "general"; rule: DateRule }>;
  readonly source: Readonly<{ url: string; label: string }>;
  /** The source prints the 2027 day itself, so a city that files under it needs no quote of its own. */
  readonly prints2027?: true;
}
const before = (from: "primary" | "general", days: number): CityFilingRule["counts"] => ({ from, rule: { kind: "days_before_primary", days } });
const OHIO = { url: "https://vote.franklincountyohio.gov/getmedia/fa98e7a3-6a24-4a58-af62-6dd0e918ff4e/2027-Primary-Schedule", label: "Franklin County Board of Elections, 2027 primary schedule" };
const ILLINOIS = { url: "https://dekalbcountyclerkil.gov/wp-content/uploads/2026/07/2027canguide_639195495588031121.pdf", label: "DeKalb County Clerk, 2027 candidate guide" };
const IOWA = { url: "https://www.legis.iowa.gov/docs/code/376.4.pdf", label: "Iowa Code 376.4" };

/** One rule for every city that files under it. `days_before_primary` counts from the election named in `from`. */
export const CITY_FILING_RULES: Readonly<Record<string, CityFilingRule>> = {
  "co-november": { text: "Nomination petitions can be circulated only from the 91st to the 71st day before the November election.", counts: before("general", 71), source: { url: "https://longmontcolorado.gov/city-clerk/election-information/run-for-city-council/", label: "City of Longmont, running for council" } },
  denver: { text: "Petitions are due on the 75th day before the election.", counts: before("general", 75), source: { url: "https://www.denvergov.org/Government/Agencies-Departments-Offices/Agencies-Departments-Offices-Directory/Denver-Clerk-and-Recorder/Elections-Division/Upcoming-Elections", label: "Denver Elections Division, upcoming elections" } },
  ct: { text: "Party endorsements are made July 13 to 20. A candidate without one can collect primary petitions from July 21 and turn them in to the registrars of voters. A candidate outside the parties files a nominating petition with the city clerk by the same hour.", time: "4 p.m.", source: { url: "https://portal.ct.gov/sots/election-services/calendars/election-calendars", label: "Connecticut Secretary of the State, 2027 municipal calendar" }, prints2027: true },
  "ia-primary": { text: "In a city that may hold a primary, petitions are due 68 days before the November election.", time: "5 p.m.", counts: before("general", 68), source: IOWA },
  "ia-no-primary": { text: "In a city without a primary, petitions are due 47 days before the November election.", time: "5 p.m.", counts: before("general", 47), source: IOWA },
  id: { text: "Filing runs from the twelfth Monday to the tenth Friday before the election.", time: "5 p.m.", counts: { from: "general", rule: { kind: "weekday_before_primary", weekday: FRIDAY, nth: 10 } }, source: { url: "https://legislature.idaho.gov/statutesrules/idstat/title34/t34ch14/sect34-1404/", label: "Idaho Code 34-1404" } },
  "il-primary": { text: "Where a February primary is possible, nomination papers were filed October 19 to 26, 2026.", source: ILLINOIS, prints2027: true },
  "il-april": { text: "Where there is no February primary, nomination papers were filed November 16 to 23, 2026.", source: ILLINOIS, prints2027: true },
  in: { text: "Democrats and Republicans file a declaration of candidacy with the county election office. Independent and minor-party petitions are due by noon on June 30.", time: "noon", source: { url: "https://www.in.gov/sos/elections/files/2027%20Calendar%20Brochure.FINAL.pdf", label: "Indiana Secretary of State, 2027 calendar" }, prints2027: true },
  ks: { text: "Filing closes at noon on June 1.", time: "noon", counts: { from: "general", rule: { kind: "month_day", month: 6, day: 1 } }, source: { url: "https://www.ksrevisor.gov/statutes/chapters/ch25/025_021_0009.html", label: "Kansas Statutes 25-2109" } },
  "mi-primary": { text: "Petitions are due on the fifteenth Tuesday before the August primary.", time: "4 p.m.", counts: { from: "primary", rule: { kind: "weekday_before_primary", weekday: TUESDAY, nth: 15 } }, source: { url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-168-644f", label: "Michigan Compiled Laws 168.644f" } },
  "mi-general": { text: "Where the charter sends candidates straight to November, petitions are due on the fifteenth Tuesday before it.", time: "4 p.m.", counts: { from: "general", rule: { kind: "weekday_before_primary", weekday: TUESDAY, nth: 15 } }, source: { url: "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-168-644e", label: "Michigan Compiled Laws 168.644e" } },
  mn: { text: "Filing runs from the 84th to the 70th day before the city primary.", counts: before("primary", 70), source: { url: "https://www.revisor.mn.gov/statutes/cite/205.13", label: "Minnesota Statutes 205.13" } },
  mt: { text: "Declarations are due 90 days before the September primary date, even where no primary is needed.", time: "5 p.m.", counts: before("primary", 90), source: { url: "https://mca.legmt.gov/bills/mca/title_0130/chapter_0100/part_0020/section_0010/0130-0100-0020-0010.html", label: "Montana Code 13-10-201" } },
  nc: { text: "A notice of candidacy is filed with the county board of elections from noon on the first Friday in July to noon on the third.", time: "noon", counts: { from: "general", rule: { kind: "nth_weekday", month: 7, weekday: FRIDAY, nth: 3 } }, source: { url: "https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_163/GS_163-294.2.html", label: "North Carolina General Statutes 163-294.2" } },
  keene: { text: "Declarations are due on the fourth Tuesday before the primary, and petitions in place of the fee by the fourth Friday before it.", time: "5 p.m.", counts: { from: "primary", rule: { kind: "weekday_before_primary", weekday: TUESDAY, nth: 4 } }, source: { url: "https://keenenh.gov/my-city-government/keene-city-charter", label: "City of Keene charter" } },
  "nj-primary": { text: "Petitions for a party primary are due on the 71st day before it.", time: "4 p.m.", counts: before("primary", 71), source: { url: "https://www.nj.gov/state/elections/assets/pdf/chrons/2027-chron-primary-election.pdf", label: "New Jersey Division of Elections, 2027 primary timeline" }, prints2027: true },
  "nj-november": { text: "In a city with nonpartisan November elections, petitions are due on the 75th day before the election.", counts: before("general", 75), source: { url: "https://pub.njleg.gov/Bills/2024/PL25/20_.HTM", label: "New Jersey P.L. 2025, c. 20" } },
  nm: { text: "Declarations are filed with the county clerk on one day, the 70th before the election.", time: "5 p.m.", counts: before("general", 70), source: { url: "https://www.sos.nm.gov/wp-content/uploads/2025/08/2025-Regular-Local-Election-Candidate-Guide.pdf", label: "New Mexico Secretary of State, local candidate guide" } },
  ny: { text: "Party petitions are filed from the thirteenth Monday to the twelfth Thursday before the primary, and signatures count only from 37 days before that Thursday. The legislature changed these days for 2026 and can again. Independent candidates file later.", counts: { from: "primary", rule: { kind: "weekday_before_primary", weekday: THURSDAY, nth: 12 } }, source: { url: "https://newyork.public.law/laws/n.y._election_law_section_6-158", label: "New York Election Law 6-158" } },
  "oh-primary": { text: "Petitions for a primary are due on the 90th day before it.", time: "4 p.m.", counts: before("primary", 90), source: OHIO },
  cincinnati: { text: "The charter asks for petitions at least 75 days before the election.", counts: before("general", 75), source: { url: "https://www.cincinnati-oh.gov/law/cincinnati-elections-commission/cec-charter/charter-article-ix-nominations-and-elections/", label: "Cincinnati charter, article IX" } },
  pa: { text: "Signatures are gathered from the thirteenth Tuesday before the primary and petitions are due on the tenth. Independent and minor-party candidates file later.", time: "5 p.m.", counts: { from: "primary", rule: { kind: "weekday_before_primary", weekday: TUESDAY, nth: 10 } }, source: { url: "https://vote.phila.gov/candidates-campaigns", label: "Philadelphia City Commissioners, candidates" } },
  tx: { text: "Filing closes on the 78th day before the election.", time: "5 p.m.", counts: { from: "general", rule: { kind: "days_before_primary", days: 78, roll: { holidays: [] } } }, source: { url: "https://www.sos.state.tx.us/elections/voter/important-election-dates.shtml", label: "Texas Secretary of State, election dates" }, prints2027: true },
  ut: { text: "Filing runs from the first business day in June to the fourth business day after it. A city that uses ranked choice voting files in August instead.", time: "5 p.m.", counts: { from: "general", rule: { kind: "nth_business_day", month: 6, nth: 5, holidays: [] } }, source: { url: "https://le.utah.gov/xcode/Title20A/Chapter9/C20A-9-S203_2026050620260525.html", label: "Utah Code 20A-9-203" } },
  va: { text: "Candidates in a party primary file from the 92nd to the 75th day before it.", time: "5 p.m.", counts: before("primary", 75), source: { url: "https://law.lis.virginia.gov/vacode/title24.2/chapter5/section24.2-522/", label: "Code of Virginia 24.2-522" } },
  vt: { text: "Petitions are due on the sixth Monday before the election.", time: "5 p.m.", counts: { from: "general", rule: { kind: "weekday_before_primary", weekday: MONDAY, nth: 6 } }, source: { url: "https://legislature.vermont.gov/statutes/section/17/055/02681", label: "17 V.S.A. 2681" } },
  wa: { text: "Declarations are filed from the first Monday in May to the Friday after it.", time: "5 p.m.", counts: { from: "general", rule: { kind: "weekday_after_nth_weekday", month: 5, anchor: MONDAY, anchorNth: 1, weekday: FRIDAY, occurrence: 1 } }, source: { url: "https://app.leg.wa.gov/rcw/default.aspx?cite=29A.24.050", label: "Revised Code of Washington 29A.24.050" } },
  wi: { text: "Nomination papers can be circulated from December 1 and are due on the first Tuesday in January.", time: "5 p.m.", counts: { from: "general", rule: { kind: "nth_weekday", month: 1, weekday: TUESDAY, nth: 1 } }, source: { url: "https://docs.legis.wisconsin.gov/statutes/statutes/8/10", label: "Wisconsin Statutes 8.10" } },
};

export const CITY_ELECTIONS_CHECKED_ON: string = data.checkedOn;
export const CITY_ELECTIONS_2027 = data.cities as readonly CityElection[];
export const LATER_CITIES = data.later as readonly LaterCity[];
