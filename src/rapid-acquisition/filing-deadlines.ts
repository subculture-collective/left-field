/**
 * Candidate filing deadlines, primary dates and signature or fee rules for
 * the four states that elect legislatures in 2027 (New Jersey, Virginia,
 * Mississippi, Louisiana) and for Texas's 2028 primary, whose deadline falls
 * in December 2027.
 *
 * Every fact quotes the official source it was read from, and the test looks
 * for those words in the retained file, so a date cannot drift from its
 * source. A rule the state has not published for the election says so, with
 * the day it was checked. Nothing here feeds a score.
 *
 * Retain the sources with `npm run rapid:filing-deadlines`.
 */
import type { PriorityChamber } from "@/lib/house-priority-index";

import type { StateGeneralSource } from "./state-legislative-general-results";

export interface FilingSource extends StateGeneralSource {
  readonly publisher: string;
  readonly title: string;
}
export interface FilingEvidence { readonly sourceId: string; readonly quote: string }
/** For a rule or date the state has not published yet, `text` says what its last guide said, if anything. */
type NotPublished = Readonly<{ status: "not_published"; checkedOn: string; text: string; evidence: readonly FilingEvidence[] }>;
export type FilingFact = Readonly<{ status: "published"; text: string; evidence: readonly FilingEvidence[] }> | NotPublished;
export type FilingDate = Readonly<{ status: "published"; date: string; time?: string; text: string; evidence: readonly FilingEvidence[] }> | NotPublished;
type FilingChamber = Extract<PriorityChamber, "house" | "state_house" | "state_senate">;

export interface FilingRules {
  readonly stateCode: string;
  readonly electionYear: number;
  readonly deadline: FilingDate;
  readonly primary: FilingDate;
  /** What a candidate must hand in, by chamber; a chamber that is absent is not covered. */
  readonly toFile: Readonly<Partial<Record<FilingChamber, FilingFact>>>;
  readonly note?: FilingFact;
}

/** The day every source below was read. */
export const FILING_CHECKED_ON = "2026-12-22";

const source = (stateCode: string, electionDate: string, entry: Readonly<{ id: string; url: string; file: string; publisher: string; title: string; note: string }>): FilingSource => ({
  id: entry.id, url: entry.url, path: `data/source/rapid/filing-deadlines/${stateCode.toLowerCase()}/${entry.file}`,
  cycleYear: Number(electionDate.slice(0, 4)), electionDate, note: entry.note, publisher: entry.publisher, title: entry.title,
  ...(entry.file.endsWith(".pdf") ? { pdfLayoutExtract: true } : {}),
});

const MISSISSIPPI = "Mississippi Secretary of State", LOUISIANA = "Louisiana Secretary of State", TEXAS = "Texas Secretary of State";
const MS = [
  source("MS", "2027-08-03", { id: "ms-2027-elections-calendar-pdf", url: "https://www.sos.ms.gov/content/documents/elections/2027%20Elections%20Calendar%20final.12.9.2026.pdf", file: "2027-elections-calendar.pdf", publisher: MISSISSIPPI, title: "2027 Elections Calendar", note: "Qualifying period and primary dates." }),
  source("MS", "2027-08-03", { id: "ms-2026-candidate-qualifying-guide-pdf", url: "https://www.sos.ms.gov/content/documents/Elections/candidate%20qualifying/2026%20Candidate%20Qualifying%20Guide%20revised%2012.23.2025%20(with%20cover)%20(1).pdf", file: "2026-candidate-qualifying-guide.pdf", publisher: MISSISSIPPI, title: "2026 Candidate Qualifying Guide", note: "Fees and petitions; the latest guide on the state's page on 2026-12-22." }),
  source("MS", "2027-08-03", { id: "ms-candidate-information-page-2026-12-22-html", url: "https://www.sos.ms.gov/elections-voting/candidate-referenda-information", file: "candidate-information-2026-12-22.html", publisher: MISSISSIPPI, title: "Candidate & Referenda Information", note: "Shows which candidate guide was the latest on 2026-12-22." }),
];
const NJ = [
  source("NJ", "2027-06-08", { id: "nj-2027-primary-election-timeline-pdf", url: "https://www.nj.gov/state/elections/assets/pdf/chrons/2027-chron-primary-election.pdf", file: "2027-chron-primary-election.pdf", publisher: "New Jersey Division of Elections", title: "2027 Primary Election Timeline", note: "Petition deadline and primary date, issued 2026-12-04." }),
  source("NJ", "2027-06-08", { id: "nj-pl-2025-c20-petition-signatures-pdf", url: "https://pub.njleg.gov/Bills/2024/PL25/20_.PDF", file: "pl-2025-c20.pdf", publisher: "New Jersey Legislature", title: "P.L. 2025, c. 20", note: "Amends N.J.S.A. 19:23-8, the number of signatures on a primary petition." }),
];
const VA = [
  source("VA", "2027-06-15", { id: "va-2027-general-assembly-candidate-bulletin-pdf", url: "https://www.elections.virginia.gov/media/candidatesandpacs/2027-candidate-bulletins/2027-11-02-GA-Bulletin.pdf", file: "2027-general-assembly-candidate-bulletin.pdf", publisher: "Virginia Department of Elections", title: "2027 General Assembly Candidate Bulletin", note: "Deadlines, signatures and fees for both chambers." }),
];
const LA = [
  source("LA", "2027-10-09", { id: "la-2027-elections-calendar-pdf", url: "https://www.sos.la.gov/media/byfpyc5f/elections-calendar-2027.pdf", file: "elections-calendar-2027.pdf", publisher: LOUISIANA, title: "2027 Elections", note: "Qualifying dates, petition deadline and election dates, revised December 2026." }),
  source("LA", "2027-10-09", { id: "la-rs-18-468-close-of-qualifying-html", url: "https://legis.la.gov/legis/Law.aspx?d=81600", file: "rs-18-468.html", publisher: "Louisiana State Legislature", title: "R.S. 18:468", note: "The hour the qualifying period closes." }),
  source("LA", "2027-10-09", { id: "la-candidate-qualifying-fees-pdf", url: "https://www.sos.la.gov/media/0d3adgtr/candidate-qualifying-fees.pdf", file: "candidate-qualifying-fees.pdf", publisher: LOUISIANA, title: "Fees/Nominating Petitions to Qualify for Office", note: "Fees and petition signatures by office, revised June 2026." }),
  source("LA", "2027-10-09", { id: "la-how-candidates-are-elected-html", url: "https://www.sos.la.gov/elections-voting/how-candidates-are-elected", file: "how-candidates-are-elected.html", publisher: LOUISIANA, title: "How Candidates Are Elected", note: "Which offices have closed party primaries; the legislature is not among them." }),
];
const TX = [
  source("TX", "2028-03-07", { id: "tx-important-election-dates-html", url: "https://www.sos.texas.gov/elections/important-election-dates", file: "important-election-dates.html", publisher: TEXAS, title: "Important Election Dates", note: "Filing deadline and primary date for 2028, and the latest candidate guide on 2026-12-22." }),
  source("TX", "2028-03-07", { id: "tx-2026-candidates-guide-html", url: "https://www.sos.texas.gov/elections/candidates-guide-2026", file: "candidates-guide-2026.html", publisher: TEXAS, title: "Candidate's Guide for 2026", note: "Fees and petitions by office for the 2026 primary." }),
];

/** Shaped like the returns adapters, so the same script retains and pins the files. */
export const FILING_ADAPTERS: readonly Readonly<{ stateCode: string; sources: readonly FilingSource[] }>[] = [
  { stateCode: "MS", sources: MS }, { stateCode: "NJ", sources: NJ }, { stateCode: "VA", sources: VA }, { stateCode: "LA", sources: LA }, { stateCode: "TX", sources: TX },
];
const SOURCES = new Map(FILING_ADAPTERS.flatMap((adapter) => adapter.sources).map((entry) => [entry.id, entry]));
export function filingSource(id: string): FilingSource {
  const found = SOURCES.get(id);
  if (!found) throw new Error(`FILING_SOURCE_UNKNOWN:${id}`);
  return found;
}

const on = (sourceId: string, ...quotes: readonly string[]): FilingEvidence[] => quotes.map((quote) => ({ sourceId, quote }));
const published = (text: string, evidence: readonly FilingEvidence[]): FilingFact => ({ status: "published", text, evidence });
const notPublished = (text: string, evidence: readonly FilingEvidence[]): FilingFact => ({ status: "not_published", checkedOn: FILING_CHECKED_ON, text, evidence });
const date = (value: string, text: string, evidence: readonly FilingEvidence[], time?: string): FilingDate => ({ status: "published", date: value, text, evidence, ...(time ? { time } : {}) });

const mississippiFee = notPublished("The 2026 guide asks a party candidate for a $250 fee and no petition, and an independent for $250 and 50 signatures.", [
  ...on("ms-candidate-information-page-2026-12-22-html", "2025/2026 Candidate Qualifying Guide"),
  ...on("ms-2026-candidate-qualifying-guide-pdf", "e. State Senate and State House of Representatives: $250.00. 3) Filed with the appropriate State Party", "e. State Senate and State House of Representatives: not less than fifty (50) qualified electors of the district"),
]);
const newJerseyPetition = published("250 signatures from voters of the candidate's party in the district.", on("nj-pl-2025-c20-petition-signatures-pdf", "in the case of candidates for the Senate and General Assembly at least 250 of such voters"));
const virginia = (body: string, signatures: number, fee: string, quote: string): FilingFact => published(`${signatures} signatures from qualified voters and a ${fee} fee.`, on("va-2027-general-assembly-candidate-bulletin-pdf", quote, `${body}: ${fee}.00 fee`, "Signature collection may begin January 1, 2027."));
const louisiana = (state: string, party: string, signatures: number, quote: string): FilingFact => published(`${state} in state fees, plus up to ${party} in party fees for a Democrat or Republican; or a petition with ${signatures} signatures, due to the registrar of voters by July 6, 2027.`, [
  ...on("la-candidate-qualifying-fees-pdf", quote, "Candidates may qualify by paying the State Fee and Campaign Sign Recycling Fund Fee"),
  ...on("la-2027-elections-calendar-pdf", "Deadline: Submit Nominating 12/28/2026 n/a 12/16/2026 n/a 7/6/2027 n/a Petitions to Registrar of Voters"),
]);
const texas = (fee: string, quote: string): FilingFact => notPublished(`The 2026 guide asks for a ${fee} fee, or a petition signed by 500 voters or 2% of the district's last vote for governor, whichever is less.`, [
  ...on("tx-important-election-dates-html", "Guide to Nomination and General Election for 2026"),
  ...on("tx-2026-candidates-guide-html", quote, "district, county or precinct office is the lesser of (1) 500 or (2) 2% of the total vote received"),
]);

export const FILING_RULES: readonly FilingRules[] = [
  {
    stateCode: "MS", electionYear: 2027,
    deadline: date("2027-02-01", "Qualifying opens January 4, 2027.", on("ms-2027-elections-calendar-pdf", "4th Qualifying Period Begins: First day candidates may qualify for Statewide, State District, Legislative", "FEBRUARY 1st Qualifying Deadline, 5:00 p.m.: Party Primary and independent candidates for State, State District, Legislative"), "5 p.m."),
    primary: date("2027-08-03", "A runoff, if needed, is August 31, 2027.", on("ms-2027-elections-calendar-pdf", "3rd Primary Election Day for Statewide, State District, Legislative", "31st Primary Runoff Election Day (if required)")),
    toFile: { state_house: mississippiFee, state_senate: mississippiFee },
    note: published("The state says its calendar can change.", on("ms-2027-elections-calendar-pdf", "Dates are subject to change.")),
  },
  {
    stateCode: "NJ", electionYear: 2027,
    deadline: date("2027-03-29", "", on("nj-2027-primary-election-timeline-pdf", "March 29 – 4 p.m. Nomination Petition Filing Deadline for Primary Election (before 4:00 p.m. on or before 71st day prior to election)"), "before 4 p.m."),
    primary: date("2027-06-08", "", on("nj-2027-primary-election-timeline-pdf", "June 8 Primary Election Day")),
    toFile: { state_house: newJerseyPetition, state_senate: newJerseyPetition },
  },
  {
    stateCode: "VA", electionYear: 2027,
    deadline: date("2027-04-01", "Filing opens at noon on March 15, 2027.", on("va-2027-general-assembly-candidate-bulletin-pdf", "Tuesday, June 15, 2027 Thursday, April 1, 2027, 5:00 p.m.", "between 12:00 p.m. (noon), March 15, 2027, and 5:00 p.m., April 1, 2027"), "5 p.m."),
    primary: date("2027-06-15", "", on("va-2027-general-assembly-candidate-bulletin-pdf", "Primary Election on Tuesday, June 15, 2027.")),
    toFile: {
      state_senate: virginia("Senate of Virginia", 250, "$360", "Senate of Virginia: 250 qualiﬁed voter signatures"),
      state_house: virginia("House of Delegates", 125, "$352", "House of Delegates: 125 qualiﬁed voter signatures"),
    },
    note: published("If the incumbent does not qualify by then, everyone else running for that seat gets five more days.", on("va-2027-general-assembly-candidate-bulletin-pdf", "the deadline for the incumbent’s office only is extended by five (5) days for all other primary candidates for that office")),
  },
  {
    stateCode: "LA", electionYear: 2027,
    deadline: date("2027-08-05", "Qualifying opens August 3, 2027.", [
      ...on("la-2027-elections-calendar-pdf", "Qualifying Dates 1/5/2027-1/7/2027 n/a 1/13/2027 – 1/15/2027 n/a 8/3/2027 – 8/5/2027 n/a"),
      ...on("la-rs-18-468-close-of-qualifying-html", "the qualifying period for candidates in a gubernatorial primary election and those in any special primary election to be held at the same time shall close at 4:30 p.m. on the Thursday after the opening of the qualifying period"),
    ], "4:30 p.m."),
    primary: date("2027-10-09", "All candidates run in one primary, whatever their party; if nobody wins a majority, the top two meet on November 20, 2027.", [
      ...on("la-2027-elections-calendar-pdf", "October 9^^ November 20^^", "Gubernatorial Primary/"),
      ...on("la-how-candidates-are-elected-html", "Most candidates in Louisiana are elected by majority vote in an open primary (jungle primary) system.", "the top two candidates who receive the most votes advance to the general election, regardless of party affiliation", "Candidates for U.S. Senate, U.S. Representative, La. Supreme Court Justice, Public Service Commissioner (PSC), and Board of Elementary and Secondary Education Member (BESE) are elected under a closed party primary system"),
    ]),
    toFile: {
      state_senate: louisiana("$325", "$300", 500, "State Senator $300.00 $25.00 $150.00 $150.00 500"),
      state_house: louisiana("$250", "$225", 400, "State Representative $225.00 $25.00 $112.50 $112.50 400"),
    },
    note: published("The state says these dates can change.", on("la-2027-elections-calendar-pdf", "(DATES ARE SUBJECT TO CHANGE BY THE LEGISLATURE)")),
  },
  {
    stateCode: "TX", electionYear: 2028,
    deadline: date("2027-12-13", "Filing opens November 13, 2027.", on("tx-important-election-dates-html", "Filing deadline for primary candidates; filing deadline for independent candidates to file declaration of intent. Monday, December 13, 2027 at 6:00 PM", "first day for independent candidates to file declaration of intent. Saturday, November 13, 2027"), "6 p.m."),
    primary: date("2028-03-07", "", on("tx-important-election-dates-html", "Tuesday, March 7, 2028 - Primary Election")),
    toFile: {
      house: texas("$3,125", "United States Representative x (a) - - $3,125 2% 500"),
      state_senate: texas("$1,250", "State Senator x (a) - - $1,250 2% 500"),
      state_house: texas("$750", "State Representative x (a) - - $750 2% 500"),
    },
    note: published("The state says the 2027 legislative session can change these dates.", on("tx-important-election-dates-html", "These dates are subject to changes from the 2027 legislative session.")),
  },
];

export interface SeatFiling extends Omit<FilingRules, "toFile"> { readonly toFile: FilingFact }

/** The filing rules for one seat's next election, or null when none are retained for it. */
export function filingFor(stateCode: string, chamber: PriorityChamber, electionYear: number): SeatFiling | null {
  const rules = FILING_RULES.find((entry) => entry.stateCode === stateCode && entry.electionYear === electionYear);
  const toFile = rules?.toFile[chamber as FilingChamber];
  return rules && toFile ? { ...rules, toFile } : null;
}
