/**
 * When to file for, and when to vote in, each state's 2028 primary for
 * Congress, governor and the legislature: not the presidential primary where
 * that is a separate day.
 *
 * A date is either printed by the state (`official_calendar`) or computed here
 * from the statute's own rule (`statute`). A computed rule is only listed if it
 * also reproduces a date the state really used in 2024 or 2026, recorded in
 * `backCheck`. Every fact quotes a retained source and the test looks for the
 * words there. Deadlines are for a major-party candidate for the US House or
 * the state legislature unless the row says otherwise. Nothing feeds a score.
 *
 * Retain the sources with `npm run rapid:primary-calendar`.
 */
import { FILING_RULES, filingSource, type FilingEvidence, type FilingSource } from "./filing-deadlines";
import { computeRuleDate, FRIDAY, MONDAY, SATURDAY, THURSDAY, TUESDAY, WEDNESDAY, type DateRule } from "./primary-calendar-rules";

export interface BackCheck {
  readonly year: number;
  /** The date the state really used. */
  readonly date: string;
  /** That year's primary, for a rule that counts from it. */
  readonly primaryDate?: string;
  /** Only where the statute's rule for that year differs from the 2028 one. */
  readonly rule?: DateRule;
  readonly evidence: readonly FilingEvidence[];
}
interface Read { readonly text: string; readonly evidence: readonly FilingEvidence[] }
export type CalendarDate =
  | (Read & Readonly<{ basis: "official_calendar"; date: string; time?: string }>)
  | (Read & Readonly<{ basis: "statute"; date: string; time?: string; rule: DateRule; backCheck: BackCheck }>)
  /**
   * No date is given. `not_fixed`: none exists yet. `not_found`: one may, but no official source for it was read.
   * `untested_rule`: the law states one, but the rule has not reproduced a date the state really used.
   */
  | (Read & Readonly<{ basis: "not_fixed" | "not_found" | "untested_rule"; date: null; checkedOn: string }>);

export interface PrimaryCalendarRow {
  readonly stateCode: string;
  readonly stateName: string;
  readonly primaryDate: CalendarDate;
  /** For major-party candidates for the US House. */
  readonly filingDeadline: CalendarDate;
  /** Set only where state legislative candidates file by another day. */
  readonly legislatureDeadline?: CalendarDate;
  /** Null when the state holds no runoff, or none was read for it. */
  readonly runoffDate: CalendarDate | null;
  /** Set where the presidential primary is held on another day. */
  readonly presidentialPrimary?: Read;
  /** Anything that changes how to read the dates. */
  readonly notes: readonly Read[];
}

export const PRIMARY_CALENDAR_CHECKED_ON = "2026-12-23";

/* ---------- sources ---------- */

const GENERIC_AGENT = "Mozilla/5.0";
const source = (stateCode: string, entry: Readonly<{ id: string; url: string; file: string; publisher: string; title: string; note: string; path?: string }>): FilingSource => ({
  id: entry.id, url: entry.url, path: entry.path ?? `data/source/rapid/primary-calendar-2028/${stateCode.toLowerCase()}/${entry.file}`,
  cycleYear: 2028, electionDate: "2028-11-07", note: entry.note, publisher: entry.publisher, title: entry.title, userAgent: GENERIC_AGENT,
  ...(entry.file.endsWith(".pdf") ? { pdfLayoutExtract: true } : {}),
});

/** Some publishers give a whole election code or handbook as one PDF; keep only the pages used. */
const pagesContaining = (...needles: readonly string[]) => (extract: string): string => extract.split("\f").filter((page) => {
  const words = page.replace(/\s+/g, " ");
  return needles.some((needle) => words.includes(needle));
}).join("\f");
const coloradoPages = pagesContaining("shall be held on the last Tuesday in June of even-numbered years to nominate", "third Tuesday in March, or on the seventy-fifth day after the first business day in January", "1-4-801. Designation of party candidates by petition.");
const georgiaPages = pagesContaining("21-2-150. Date of general primary.", "on the Monday of the eleventh week immediately prior to the state", "twenty-eighth day after the day of holding the preceding");
const delawarePages = pagesContaining("§ 3101. Nomination, withdrawal, and primary election dates.");

const FEC = "Federal Election Commission";
const US = [
  source("US", { id: "fec-2026-congressional-primary-dates", url: "https://www.fec.gov/resources/cms-content/documents/2026pdates.pdf", file: "fec-2026-congressional-primary-dates.pdf", path: "data/source/elections/fec-2026-congressional-primary-dates.pdf", publisher: FEC, title: "2026 Congressional Primary Dates and Candidate Filing Deadlines", note: "Used to check each rule against a date really used." }),
  source("US", { id: "fec-2024-primary-dates", url: "https://www.fec.gov/resources/cms-content/documents/2024pdates.pdf", file: "fec-2024-primary-dates.pdf", publisher: FEC, title: "2024 Presidential and Congressional Primary Dates and Candidate Filing Deadlines", note: "Used to check rules against presidential years, and for separate presidential primary dates." }),
];
const AL = [
  source("AL", { id: "al-election-chart-2026-2036-pdf", url: "https://www.sos.alabama.gov/sites/default/files/2026-11/Alabama%20Election%20Chart%202026-2036%2011.17.2026.pdf", file: "election-chart-2026-2036.pdf", publisher: "Alabama Secretary of State", title: "Alabama Election Chart 2026-2036", note: "Primary and runoff dates through 2036." }),
  source("AL", { id: "al-2026-administrative-calendar-pdf", url: "https://www.sos.alabama.gov/sites/default/files/election-2026/AdminCalendar%20-2026.pdf", file: "2026-administrative-calendar.pdf", publisher: "Alabama Secretary of State", title: "Administrative Calendar, 2026", note: "The 116-day filing rule and the date it gave in 2026." }),
];
const AR = [source("AR", { id: "ar-act-405-of-2025-pdf", url: "https://arkleg.state.ar.us/Home/FTPDocument?path=%2FACTS%2F2025R%2FPublic%2FACT405.pdf", file: "act-405-of-2025.pdf", publisher: "Arkansas General Assembly", title: "Act 405 of 2025", note: "Primary dates and the party filing period." })];
const ILGA = "Illinois General Assembly";
const IL = [
  source("IL", { id: "il-10-ilcs-5-2a-1-1-html", url: "https://www.ilga.gov/documents/legislation/ilcs/documents/001000050K2A-1.1.htm", file: "10-ilcs-5-2a-1.1.html", publisher: ILGA, title: "10 ILCS 5/2A-1.1", note: "Date of the general primary. The server sends an incomplete certificate chain, so a fresh download may need the intermediate certificate." }),
  source("IL", { id: "il-10-ilcs-5-7-12-html", url: "https://www.ilga.gov/documents/legislation/ilcs/documents/001000050K7-12.htm", file: "10-ilcs-5-7-12.html", publisher: ILGA, title: "10 ILCS 5/7-12", note: "Filing window for party petitions." }),
];
const NCGA = "North Carolina General Assembly", ncStatute = (section: string): string => `https://www.ncleg.gov/EnactedLegislation/Statutes/HTML/BySection/Chapter_163/GS_${section}.html`;
const NC = [
  source("NC", { id: "nc-gs-163-1-html", url: ncStatute("163-1"), file: "gs-163-1.html", publisher: NCGA, title: "G.S. 163-1", note: "Date of the primary." }),
  source("NC", { id: "nc-gs-163-106-2-html", url: ncStatute("163-106.2"), file: "gs-163-106.2.html", publisher: NCGA, title: "G.S. 163-106.2", note: "Time for filing notices of candidacy." }),
  source("NC", { id: "nc-gs-163-111-html", url: ncStatute("163-111"), file: "gs-163-111.html", publisher: NCGA, title: "G.S. 163-111", note: "Second primary." }),
];
const CA = [
  source("CA", { id: "ca-political-party-qualification-html", url: "https://www.sos.ca.gov/elections/political-parties/political-party-qualification", file: "political-party-qualification.html", publisher: "California Secretary of State", title: "Political Party Qualification", note: "Prints the 2028 primary date." }),
  source("CA", { id: "ca-2026-nomination-requirements-pdf", url: "https://elections.cdn.sos.ca.gov/statewide-elections/2026-primary/election-guide/section-02-nomination-requirements.pdf", file: "2026-nomination-requirements.pdf", publisher: "California Secretary of State", title: "2026 Primary Election Guide: Nomination Requirements", note: "The 88-day filing rule as applied in 2026." }),
];
const OHIO = "Ohio Legislature";
const OH = [
  source("OH", { id: "oh-orc-3501-01-html", url: "https://codes.ohio.gov/ohio-revised-code/section-3501.01", file: "orc-3501.01.html", publisher: OHIO, title: "Ohio Revised Code 3501.01", note: "Primary date in presidential years." }),
  source("OH", { id: "oh-orc-3513-05-html", url: "https://codes.ohio.gov/ohio-revised-code/section-3513.05", file: "orc-3513.05.html", publisher: OHIO, title: "Ohio Revised Code 3513.05", note: "Filing deadline." }),
];
const TX = [source("TX", { id: "tx-election-code-chapter-41-html", url: "https://tcss.legis.texas.gov/resources/EL/htm/EL.41.htm", file: "election-code-chapter-41.html", publisher: "Texas Legislature", title: "Election Code chapter 41", note: "Runoff date." })];
const KYLRC = "Kentucky Legislative Research Commission";
const KY = [
  source("KY", { id: "ky-krs-118-025-pdf", url: "https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=51687", file: "krs-118.025.pdf", publisher: KYLRC, title: "KRS 118.025", note: "Date of the primary." }),
  source("KY", { id: "ky-krs-118-165-pdf", url: "https://apps.legislature.ky.gov/law/statutes/statute.aspx?id=57002", file: "krs-118.165.pdf", publisher: KYLRC, title: "KRS 118.165", note: "Filing deadline, as effective April 14, 2026." }),
];
const WVL = "West Virginia Legislature";
const WV = [
  source("WV", { id: "wv-code-3-5-1-html", url: "https://code.wvlegislature.gov/3-5-1/", file: "code-3-5-1.html", publisher: WVL, title: "W. Va. Code 3-5-1", note: "Date of the primary." }),
  source("WV", { id: "wv-code-3-5-7-html", url: "https://code.wvlegislature.gov/3-5-7/", file: "code-3-5-7.html", publisher: WVL, title: "W. Va. Code 3-5-7", note: "Filing deadline." }),
];
const MGA = "Maryland General Assembly";
const MD = [
  source("MD", { id: "md-election-law-8-201-html", url: "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gel&section=8-201&enactments=false", file: "election-law-8-201.html", publisher: MGA, title: "Election Law 8-201", note: "Date of the primary." }),
  source("MD", { id: "md-election-law-5-303-html", url: "https://mgaleg.maryland.gov/mgawebsite/Laws/StatuteText?article=gel&section=5-303&enactments=false", file: "election-law-5-303.html", publisher: MGA, title: "Election Law 5-303", note: "Filing deadline." }),
];
const PALEG = "Pennsylvania General Assembly", paSection = (chapter: string, section: string): string => `https://www.palegis.us/statutes/unconsolidated/law-information/view-statute?iFrame=true&txtType=HTM&SessYr=1937&SessInd=0&ActNum=0320.&chpt=${chapter}&SCTN=${section}`;
const PA = [
  source("PA", { id: "pa-election-code-section-603-html", url: paSection("006", "3"), file: "election-code-section-603.html", publisher: PALEG, title: "Election Code section 603", note: "Date of the primary." }),
  source("PA", { id: "pa-election-code-section-908-html", url: paSection("009", "8"), file: "election-code-section-908.html", publisher: PALEG, title: "Election Code section 908", note: "Petition signature window." }),
  source("PA", { id: "pa-2024-election-calendar-pdf", url: "https://www.pa.gov/content/dam/copapwp-pagov/en/dos/programs/voting-and-elections/running-for-office/2024/2024%20Pennsylvania%20Election%20Calendar.pdf", file: "2024-election-calendar.pdf", publisher: "Pennsylvania Department of State", title: "2024 Pennsylvania Election Calendar", note: "The petition deadline and primary really used in 2024." }),
  source("PA", { id: "pa-house-co-sponsorship-memo-44652-html", url: "https://www.palegis.us/house/co-sponsorship/memo?memoID=44652", file: "house-co-sponsorship-memo-44652.html", publisher: "Pennsylvania House of Representatives", title: "Co-sponsorship memorandum 44652", note: "A member's stated plan to move the presidential-year primary; a plan, not law." }),
];
const IGA = "Indiana General Assembly";
const IN = [
  source("IN", { id: "in-ic-3-10-1-pdf", url: "https://iga.in.gov/ic/2025/Title_3/Article_10/Chapter_1.pdf", file: "ic-3-10-1.pdf", publisher: IGA, title: "IC 3-10-1", note: "Date of the primary." }),
  source("IN", { id: "in-ic-3-8-2-pdf", url: "https://iga.in.gov/ic/2025/Title_3/Article_8/Chapter_2.pdf", file: "ic-3-8-2.pdf", publisher: IGA, title: "IC 3-8-2", note: "Declaration of candidacy deadline." }),
];
const NEL = "Nebraska Legislature";
const NE = [
  source("NE", { id: "ne-statute-32-401-html", url: "https://nebraskalegislature.gov/laws/statutes.php?statute=32-401", file: "statute-32-401.html", publisher: NEL, title: "Neb. Rev. Stat. 32-401", note: "Date of the primary." }),
  source("NE", { id: "ne-statute-32-606-html", url: "https://nebraskalegislature.gov/laws/statutes.php?statute=32-606", file: "statute-32-606.html", publisher: NEL, title: "Neb. Rev. Stat. 32-606", note: "Filing deadlines." }),
];
const ORL = "Oregon Legislative Assembly";
const OR = [
  source("OR", { id: "or-ors-chapter-254-html", url: "https://www.oregonlegislature.gov/bills_laws/ors/ors254.html", file: "ors-chapter-254.html", publisher: ORL, title: "ORS chapter 254", note: "Date of the primary." }),
  source("OR", { id: "or-ors-chapter-249-html", url: "https://www.oregonlegislature.gov/bills_laws/ors/ors249.html", file: "ors-chapter-249.html", publisher: ORL, title: "ORS chapter 249", note: "Filing deadline." }),
];
const IDL = "Idaho Legislature";
const ID = [
  source("ID", { id: "id-code-34-601-html", url: "https://legislature.idaho.gov/statutesrules/idstat/Title34/T34CH6/SECT34-601/", file: "code-34-601.html", publisher: IDL, title: "Idaho Code 34-601", note: "Date of the primary." }),
  source("ID", { id: "id-code-34-704-html", url: "https://legislature.idaho.gov/statutesrules/idstat/Title34/T34CH7/SECT34-704/", file: "code-34-704.html", publisher: IDL, title: "Idaho Code 34-704", note: "Declaration of candidacy window." }),
];
const MSL = "Mississippi Legislature";
const MS = [
  source("MS", { id: "ms-2025-hb-293-html", url: "https://billstatus.ls.state.ms.us/documents/2025/html/HB/0200-0299/HB0293SG.htm", file: "2025-hb-293.html", publisher: MSL, title: "House Bill 293, 2025 (as sent to the Governor)", note: "Qualifying deadline for Congress." }),
  source("MS", { id: "ms-2024-sb-2144-pdf", url: "https://billstatus.ls.state.ms.us/documents/2024/pdf/SB/2100-2199/SB2144SG.pdf", file: "2024-sb-2144.pdf", publisher: MSL, title: "Senate Bill 2144, 2024 (as sent to the Governor)", note: "Congressional primary date in presidential years." }),
];
const GA = [{ ...source("GA", { id: "ga-title-21-2023-pdf", url: "https://www.legis.ga.gov/api/document/docs/default-source/joint-features-document-library/t21-(v18)-2023-pdf.pdf", file: "title-21-2023.pdf", publisher: "Georgia General Assembly", title: "O.C.G.A. Title 21 (2023 edition), pages used", note: "Primary date, qualifying period and runoff. Only the pages quoted are kept." }), withoutAddresses: georgiaPages }];

const SCL = "South Carolina Legislature";
const SC = [
  source("SC", { id: "sc-code-title-7-chapter-11-html", url: "https://www.scstatehouse.gov/code/t07c011.php", file: "code-title-7-chapter-11.html", publisher: SCL, title: "S.C. Code title 7, chapter 11", note: "Filing window, as amended from 2027." }),
  source("SC", { id: "sc-code-title-7-chapter-13-html", url: "https://www.scstatehouse.gov/code/t07c013.php", file: "code-title-7-chapter-13.html", publisher: SCL, title: "S.C. Code title 7, chapter 13", note: "Primary and runoff dates." }),
];
const AK = [source("AK", { id: "ak-statutes-15-25-html", url: "https://www.akleg.gov/basis/statutes.asp?media=print&secStart=15.25.020&secEnd=15.25.040", file: "statutes-15-25.html", publisher: "Alaska State Legislature", title: "AS 15.25.020-040", note: "Primary date and filing deadline." })];
const AZL = "Arizona Legislature";
const AZ = [
  source("AZ", { id: "az-ars-16-201-html", url: "https://www.azleg.gov/ars/16/00201.htm", file: "ars-16-201.html", publisher: AZL, title: "A.R.S. 16-201", note: "Date of the primary." }),
  source("AZ", { id: "az-ars-16-311-html", url: "https://www.azleg.gov/ars/16/00311.htm", file: "ars-16-311.html", publisher: AZL, title: "A.R.S. 16-311", note: "Nomination paper window." }),
];
const CT = [source("CT", { id: "ct-general-statutes-chapter-153-html", url: "https://www.cga.ct.gov/current/pub/chap_153.htm", file: "general-statutes-chapter-153.html", publisher: "Connecticut General Assembly", title: "General Statutes chapter 153", note: "Primary date, conventions and petitions. The server sends an incomplete certificate chain, so a fresh download may need the intermediate certificate." })];
const DE = [{ ...source("DE", { id: "de-title-15-pdf", url: "https://delcode.delaware.gov/title15/title15.pdf", file: "title-15.pdf", publisher: "Delaware General Assembly", title: "Delaware Code title 15, page used", note: "Notification deadline and primary date. Only the page quoted is kept." }), withoutAddresses: delawarePages }];
const IALEG = "Iowa Legislature";
const IA = [
  source("IA", { id: "ia-code-43-7-pdf", url: "https://www.legis.iowa.gov/docs/code/43.7.pdf", file: "code-43-7.pdf", publisher: IALEG, title: "Iowa Code 43.7", note: "Date of the primary." }),
  source("IA", { id: "ia-code-43-11-pdf", url: "https://www.legis.iowa.gov/docs/code/43.11.pdf", file: "code-43-11.pdf", publisher: IALEG, title: "Iowa Code 43.11", note: "Filing deadline." }),
];
const flStatute = (section: string, directory: string): string => `https://www.leg.state.fl.us/statutes/index.cfm?App_mode=Display_Statute&URL=${directory}/Sections/${section}.html`;
const FL = [
  source("FL", { id: "fl-statutes-100-061-html", url: flStatute("0100.061", "0100-0199/0100"), file: "statutes-100-061.html", publisher: "Florida Legislature", title: "F.S. 100.061", note: "Date of the primary." }),
  source("FL", { id: "fl-statutes-099-061-html", url: flStatute("0099.061", "0000-0099/0099"), file: "statutes-099-061.html", publisher: "Florida Legislature", title: "F.S. 99.061", note: "Qualifying periods." }),
  source("FL", { id: "fl-2026-candidate-qualifying-memo-pdf", url: "https://files.floridados.gov/media/710403/2026-candidate-qualifying-memo.pdf", file: "2026-candidate-qualifying-memo.pdf", publisher: "Florida Department of State", title: "2026 Candidate Qualifying memorandum", note: "The legislative qualifying period really used in 2026." }),
];
const KSR = "Kansas Office of Revisor of Statutes";
const KS = [
  source("KS", { id: "ks-statute-25-203-html", url: "https://ksrevisor.gov/statutes/chapters/ch25/025_002_0003.html", file: "statute-25-203.html", publisher: KSR, title: "K.S.A. 25-203", note: "Date of the primary." }),
  source("KS", { id: "ks-statute-25-205-html", url: "https://ksrevisor.gov/statutes/chapters/ch25/025_002_0005.html", file: "statute-25-205.html", publisher: KSR, title: "K.S.A. 25-205", note: "Filing deadline." }),
];
const MEL = "Maine Legislature";
const ME = [
  source("ME", { id: "me-title-21a-section-339-html", url: "https://legislature.maine.gov/statutes/21-A/title21-Asec339.html", file: "title-21a-section-339.html", publisher: MEL, title: "21-A M.R.S. 339", note: "Date of the primary." }),
  source("ME", { id: "me-title-21a-section-335-html", url: "https://legislature.maine.gov/statutes/21-A/title21-Asec335.html", file: "title-21a-section-335.html", publisher: MEL, title: "21-A M.R.S. 335", note: "Petition deadline." }),
];
const MIL = "Michigan Legislature", mcl = (section: string): string => `https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-168-${section}`;
const MI = [
  source("MI", { id: "mi-mcl-168-534-html", url: mcl("534"), file: "mcl-168-534.html", publisher: MIL, title: "MCL 168.534", note: "Date of the primary." }),
  source("MI", { id: "mi-mcl-168-133-html", url: mcl("133"), file: "mcl-168-133.html", publisher: MIL, title: "MCL 168.133", note: "Filing deadline for the US House." }),
  source("MI", { id: "mi-mcl-168-163-html", url: mcl("163"), file: "mcl-168-163.html", publisher: MIL, title: "MCL 168.163", note: "Filing deadline for the legislature." }),
];

/** Shaped like the returns adapters, so the same helper retains and pins the files. */
const CO = [
  source("CO", { id: "co-crs-2024-title-01-pdf", url: "https://content.leg.colorado.gov/sites/default/files/images/olls/crs2024-title-01.pdf", file: "crs-2024-title-01.pdf", publisher: "Colorado General Assembly", title: "Colorado Revised Statutes 2024, Title 1", note: "Primary date and petition deadline, from the legislature's uncertified printout. Only the pages used are kept." }),
  source("CO", { id: "co-2026-election-calendar-pdf", url: "https://www.sos.state.co.us/pubs/elections/calendars/2026ElectionCalendar.pdf", file: "2026-election-calendar.pdf", publisher: "Colorado Secretary of State", title: "2026 Election Calendar", note: "The 2026 dates the statute rules produced." }),
].map((entry) => entry.id === "co-crs-2024-title-01-pdf" ? { ...entry, withoutAddresses: coloradoPages } : entry);
const HI = [
  source("HI", { id: "hi-elections-home-html", url: "https://elections.hawaii.gov/", file: "elections-home.html", publisher: "Hawaii Office of Elections", title: "Office of Elections home page", note: "Prints the 2028 primary date." }),
  source("HI", { id: "hi-candidate-filing-html", url: "https://elections.hawaii.gov/candidates/candidate-filing/", file: "candidate-filing.html", publisher: "Hawaii Office of Elections", title: "Candidate Filing", note: "Prints the 2028 filing period." }),
];
const LASOS = "Louisiana Secretary of State";
const LA = [
  source("LA", { id: "la-2028-elections-calendar-pdf", url: "https://www.sos.la.gov/media/lppk0ch5/elections-calendar-2028.pdf", file: "elections-calendar-2028.pdf", publisher: LASOS, title: "2028 Elections", note: "Primary, second party primary and qualifying dates, revised November 2024." }),
  source("LA", { id: "la-rs-18-402-html", url: "https://legis.la.gov/Legis/Law.aspx?d=81545", file: "rs-18-402.html", publisher: "Louisiana State Legislature", title: "R.S. 18:402", note: "Dates of primary and general elections." }),
  source("LA", { id: "la-hb-842-2026-conference-report-pdf", url: "https://legis.la.gov/legis/ViewDocument.aspx?d=1471294", file: "hb-842-2026-conference-report.pdf", publisher: "Louisiana State Legislature", title: "HB 842 (2026) conference report", note: "Took the US House out of the party primaries for 2026 only." }),
  source("LA", { id: "la-const-art-4-sec-3-html", url: "https://legis.la.gov/Legis/Law.aspx?d=206439", file: "const-art-4-sec-3.html", publisher: "Louisiana State Legislature", title: "La. Const. art. IV, § 3", note: "Statewide officials are elected when the legislature is, for four-year terms." }),
];
const maLaw = (section: string) => source("MA", { id: `ma-gl-c53-s${section}-html`, url: `https://malegislature.gov/Laws/GeneralLaws/PartI/TitleVIII/Chapter53/Section${section}`, file: `chapter-53-section-${section}.html`, publisher: "General Court of Massachusetts", title: `G.L. c. 53, § ${section}`, note: "Nomination papers and state primary date." });
const MA = [maLaw("28"), maLaw("7"), maLaw("48")];
const MN = [
  source("MN", { id: "mn-stat-204b-09-html", url: "https://www.revisor.mn.gov/statutes/cite/204B.09", file: "204b-09.html", publisher: "Minnesota Revisor of Statutes", title: "Minn. Stat. 204B.09", note: "Time for filing." }),
  source("MN", { id: "mn-stat-204d-03-html", url: "https://www.revisor.mn.gov/statutes/cite/204D.03", file: "204d-03.html", publisher: "Minnesota Revisor of Statutes", title: "Minn. Stat. 204D.03", note: "Date of the state primary." }),
];
const moStatute = (section: string) => source("MO", { id: `mo-rsmo-${section.replace(".", "-")}-html`, url: `https://revisor.mo.gov/main/OneSection.aspx?section=${section}`, file: `section-${section.replace(".", "-")}.html`, publisher: "Missouri Revisor of Statutes", title: `RSMo ${section}`, note: "Primary date and filing period." });
const MO = [moStatute("115.121"), moStatute("115.349")];
const mca = (id: string, path: string, section: string) => source("MT", { id, url: `https://mca.legmt.gov/bills/mca/title_0130/${path}.html`, file: `${section}.html`, publisher: "Montana Legislature", title: `MCA ${section}`, note: "Primary date and filing deadline." });
const MT = [
  mca("mt-mca-13-1-107-html", "chapter_0010/part_0010/section_0070/0130-0010-0010-0070", "13-1-107"),
  mca("mt-mca-13-10-201-html", "chapter_0100/part_0020/section_0010/0130-0100-0020-0010", "13-10-201"),
];
const ND = [source("ND", { id: "nd-ncc-16-1-11-pdf", url: "https://ndlegis.gov/cencode/t16-1c11.pdf", file: "chapter-16-1-11.pdf", publisher: "North Dakota Legislative Branch", title: "N.D.C.C. chapter 16.1-11", note: "Primary date and filing deadline." })];
const NH = [
  source("NH", { id: "nh-rsa-653-8-html", url: "https://gc.nh.gov/rsa/html/LXIII/653/653-8.htm", file: "rsa-653-8.html", publisher: "New Hampshire General Court", title: "RSA 653:8", note: "State primary date." }),
  source("NH", { id: "nh-rsa-655-14-html", url: "https://gc.nh.gov/rsa/html/LXIII/655/655-14.htm", file: "rsa-655-14.html", publisher: "New Hampshire General Court", title: "RSA 655:14", note: "Declaration of candidacy period." }),
];
const NJ = [
  source("NJ", { id: "nj-2026-primary-election-timeline-pdf", url: "https://www.nj.gov/state/elections/assets/pdf/chrons/2026-chron-primary-election.pdf", file: "2026-chron-primary-election.pdf", publisher: "New Jersey Division of Elections", title: "2026 Primary Election Timeline", note: "States the rule for each date and the 2026 result." }),
  source("NJ", { id: "nj-s4445-2026-html", url: "https://pub.njleg.state.nj.us/Bills/2026/S4500/4445_I1.HTM", file: "s4445.html", publisher: "New Jersey Legislature", title: "S4445 (as introduced)", note: "A pending bill that would move the primary." }),
  source("NJ", { id: "nj-constitution-html", url: "https://www.njleg.state.nj.us/constitution", file: "constitution.html", publisher: "New Jersey Legislature", title: "New Jersey Constitution", note: "Two-year Assembly terms that begin in even-numbered years." }),
];
const nmPage = (id: string, url: string, file: string, title: string, note: string, pages: (extract: string) => string) => ({ ...source("NM", { id, url, file, publisher: "New Mexico Secretary of State", title, note }), withoutAddresses: pages });
const NM = [
  nmPage("nm-election-handbook-pdf", "https://www.sos.nm.gov/wp-content/uploads/2021/10/NM-Election-Handbook-SOS.pdf", "election-handbook.pdf", "New Mexico Election Handbook (2021)", "Reprints the Primary Election Law. Only the pages used are kept.", pagesContaining("Primary Election Law; time of holding primary.", "on the second Tuesday of March of each")),
  nmPage("nm-2026-primary-candidate-guide-pdf", "https://www.sos.nm.gov/wp-content/uploads/2026/04/2026-Primary-Candidate-Guide_Final-.pdf", "2026-primary-candidate-guide.pdf", "2026 Primary Candidate Guide", "Filing days used in 2026. Only the pages used are kept.", pagesContaining("February 3, 2026: FILING DAY FOR PRE-PRIMARY", "March 10, 2026: FILING DAY FOR ALL OTHER OFFICES", "office of United States representative shall be filed")),
];
const NV = [source("NV", { id: "nv-nrs-293-html", url: "https://www.leg.state.nv.us/nrs/NRS-293.html", file: "nrs-293.html", publisher: "Nevada Legislature", title: "NRS chapter 293", note: "Primary date and filing period. The chapter is published only as one page." })];
/** New York's law site serves a section only as a form post, over plain HTTP; the retained page is that response. */
const nyLaw = (section: "6-158" | "8-100") => {
  const [article, number] = section.split("-"), code = `ELN${section}`;
  return {
    ...source("NY", { id: `ny-eln-${section}-html`, url: "http://public.leginfo.state.ny.us/lawssrch.cgi?NVLWO:", file: `eln-${section}.html`, publisher: "New York State Legislature", title: `Election Law § ${section}`, note: "The site answers over plain HTTP only, so a fresh copy has to be saved by hand." }),
    postBody: `hwebpage=LAWS&QLAWDATA=$$${code}$$@TXELN0${article}-${number}&LIST=LAW&hlawdesc=Election&hlawname=ELN&SEATYPE=AQUA&HTOKEN=46881620`,
  };
};
const NY = [nyLaw("6-158"), nyLaw("8-100")];
const OK = [{ ...source("OK", { id: "ok-statutes-title-26-pdf", url: "https://www.oklegislature.gov/OK_Statutes/CompleteTitles/os26.pdf", file: "statutes-title-26.pdf", publisher: "Oklahoma Legislature", title: "Oklahoma Statutes, Title 26", note: "Primary, runoff and filing period. Only the pages used are kept." }), withoutAddresses: pagesContaining("A Primary Election shall be held on the third Tuesday in June", "Runoff Primary Election to be held on the fourth Tuesday of August", "first Wednesday of April of any even-numbered year") }];
const riLaw = (chapter: string, section: string) => source("RI", { id: `ri-gl-${section}-html`, url: `https://webserver.rilegislature.gov/Statutes/TITLE17/${chapter}/${section}.htm`, file: `${section}.html`, publisher: "Rhode Island General Assembly", title: `R.I. Gen. Laws § ${section}`, note: "Primary date and declaration period." });
const RI = [riLaw("17-15", "17-15-1"), riLaw("17-14", "17-14-1")];
const sdLaw = (section: string) => source("SD", { id: `sd-sdcl-${section.replace(".", "-")}-html`, url: `https://sdlegislature.gov/api/Statutes/${section}.html`, file: `${section.replace(".", "-")}.html`, publisher: "South Dakota Legislature", title: `SDCL ${section}`, note: "Primary, filing deadline and runoff." });
const SD = [sdLaw("12-2-1"), sdLaw("12-6-4"), sdLaw("12-6-51.1")];
const TN = [
  { ...source("TN", { id: "tn-tacir-2019-municipal-elections-pdf", url: "https://www.tn.gov/content/dam/tn/tacir/commission-meetings/2019september/2019Sept_Tab4MunicipalElections_Report.pdf", file: "tacir-2019-municipal-elections.pdf", publisher: "Tennessee Advisory Commission on Intergovernmental Relations", title: "Municipal Elections (commission report, September 2019)", note: "States the August primary date; the Tennessee Code is not on a state site. Only the pages used are kept. The server resets Node's connection, so a fresh copy has to be saved with curl." }), withoutAddresses: pagesContaining("first Thursday in August of even-numbered years") },
  source("TN", { id: "tn-sb-145-113th-html", url: "https://wapp.capitol.tn.gov/apps/BillInfo/Default?BillNumber=SB0145&GA=113", file: "sb0145-bill.html", publisher: "Tennessee General Assembly", title: "SB0145, 113th General Assembly (Public Chapter 822)", note: "Moved the filing deadline to the second Tuesday in March." }),
];
const UTAH = "Utah State Legislature";
const UT = [
  source("UT", { id: "ut-code-20a-1-201-5-html", url: "https://le.utah.gov/xcode/Title20A/Chapter1/C20A-1-S201.5_2024050220240621.html", file: "20a-1-201-5.html", publisher: UTAH, title: "Utah Code 20A-1-201.5", note: "Primary date." }),
  source("UT", { id: "ut-code-20a-9-201-5-html", url: "https://le.utah.gov/xcode/Title20A/Chapter9/C20A-9-S201.5_2026050620260506.html", file: "20a-9-201-5.html", publisher: UTAH, title: "Utah Code 20A-9-201.5", note: "Declaration of candidacy period." }),
  source("UT", { id: "ut-code-20a-9-408-html", url: "https://le.utah.gov/xcode/Title20A/Chapter9/C20A-9-S408_2026050620260525.html", file: "20a-9-408.html", publisher: UTAH, title: "Utah Code 20A-9-408", note: "The signature-gathering route to the primary ballot." }),
];
const vaLaw = (section: string) => source("VA", { id: `va-code-${section.replace(".", "-")}-html`, url: `https://law.lis.virginia.gov/vacode/title24.2/chapter5/section${section}/`, file: `${section.replace(".", "-")}.html`, publisher: "Virginia General Assembly", title: `Code of Virginia § ${section}`, note: "Primary date and filing deadline." });
const VA = [vaLaw("24.2-515"), vaLaw("24.2-522")];
const vtLaw = (section: string) => source("VT", { id: `vt-stat-17-${section}-html`, url: `https://legislature.vermont.gov/statutes/section/17/049/0${section}`, file: `section-${section}.html`, publisher: "Vermont General Assembly", title: `17 V.S.A. § ${section}`, note: "Primary date and petition deadline." });
const VT = [vtLaw("2351"), vtLaw("2356")];
const rcw = (section: string) => source("WA", { id: `wa-rcw-${section.toLowerCase().replace(/\./g, "-")}-html`, url: `https://app.leg.wa.gov/RCW/default.aspx?cite=${section}`, file: `rcw-${section.toLowerCase().replace(/\./g, "-")}.html`, publisher: "Washington State Legislature", title: `RCW ${section}`, note: "Primary date and filing week." });
const WA = [rcw("29A.04.311"), rcw("29A.24.050")];
const WI = [
  source("WI", { id: "wi-stat-5-02-12s-html", url: "https://docs.legis.wisconsin.gov/statutes/statutes/5/i/02/12s", file: "5-02-12s.html", publisher: "Wisconsin State Legislature", title: "Wis. Stat. 5.02 (12s)", note: "Date of the partisan primary." }),
  source("WI", { id: "wi-stat-8-15-1-html", url: "https://docs.legis.wisconsin.gov/statutes/statutes/8/15/1", file: "8-15-1.html", publisher: "Wisconsin State Legislature", title: "Wis. Stat. 8.15 (1)", note: "Nomination paper deadline." }),
];
const WY = [{ ...source("WY", { id: "wy-statutes-title-22-pdf", url: "https://wyoleg.gov/statutes/compress/title22.pdf", file: "statutes-title-22.pdf", publisher: "Wyoming Legislature", title: "Wyoming Statutes, Title 22", note: "Primary date and filing period. Only the pages used are kept." }), withoutAddresses: pagesContaining("first Tuesday after the third Monday in August in general election years", "not more than ninety-six (96) days and not later than eighty-one (81) days") }];

export const PRIMARY_CALENDAR_ADAPTERS: readonly Readonly<{ stateCode: string; sources: readonly FilingSource[] }>[] = Object.entries(
  { US, AK, AL, AR, AZ, CA, CO, CT, DE, FL, GA, HI, IA, ID, IL, IN, KS, KY, LA, MA, MD, ME, MI, MN, MO, MS, MT, NC, ND, NE, NH, NJ, NM, NV, NY, OH, OK, OR, PA, RI, SC, SD, TN, TX, UT, VA, VT, WA, WI, WV, WY },
).map(([stateCode, sources]) => ({ stateCode, sources }));
const SOURCES = new Map(PRIMARY_CALENDAR_ADAPTERS.flatMap((adapter) => adapter.sources).map((entry) => [entry.id, entry]));
/** Texas's dates are read from the sources filing-deadlines.ts retains. */
export const primaryCalendarSource = (id: string): FilingSource => SOURCES.get(id) ?? filingSource(id);

/* ---------- facts ---------- */

const on = (sourceId: string, ...quotes: readonly string[]): FilingEvidence[] => quotes.map((quote) => ({ sourceId, quote }));
const fec26 = (...quotes: readonly string[]) => on("fec-2026-congressional-primary-dates", ...quotes);
const fec24 = (...quotes: readonly string[]) => on("fec-2024-primary-dates", ...quotes);
const note = (text: string, evidence: readonly FilingEvidence[]): Read => ({ text, evidence });
const printed = (date: string, text: string, evidence: readonly FilingEvidence[], time?: string): CalendarDate => ({ basis: "official_calendar", date, text, evidence, ...(time ? { time } : {}) });
type Computed = Readonly<{ rule: DateRule; text: string; evidence: readonly FilingEvidence[]; backCheck: BackCheck; time?: string }>;
const statute = (entry: Computed, primary?: CalendarDate): CalendarDate => ({
  basis: "statute", date: computeRuleDate(entry.rule, { year: 2028, primaryDate: primary?.date }), rule: entry.rule, text: entry.text, evidence: entry.evidence, backCheck: entry.backCheck, ...(entry.time ? { time: entry.time } : {}),
});

interface Entry {
  readonly stateCode: string;
  readonly stateName: string;
  readonly primary: CalendarDate;
  readonly deadline: Computed | CalendarDate;
  readonly legislature?: Computed | CalendarDate;
  readonly runoff?: Computed | CalendarDate;
  readonly presidentialPrimary?: Read;
  readonly notes?: readonly Read[];
}
const row = (entry: Entry): PrimaryCalendarRow => {
  const date = (value: Computed | CalendarDate): CalendarDate => "basis" in value ? value : statute(value, entry.primary);
  return {
    stateCode: entry.stateCode, stateName: entry.stateName, primaryDate: entry.primary, filingDeadline: date(entry.deadline),
    runoffDate: entry.runoff ? date(entry.runoff) : null, notes: entry.notes ?? [],
    ...(entry.legislature ? { legislatureDeadline: date(entry.legislature) } : {}),
    ...(entry.presidentialPrimary ? { presidentialPrimary: entry.presidentialPrimary } : {}),
  };
};

const texas = FILING_RULES.find((rules) => rules.stateCode === "TX")!;
const published = (fact: typeof texas.primary): CalendarDate => {
  if (fact.status !== "published") throw new Error("PRIMARY_CALENDAR_TEXAS_UNPUBLISHED");
  return printed(fact.date, fact.text, fact.evidence, fact.time);
};

const chart = (...quotes: readonly string[]) => on("al-election-chart-2026-2036-pdf", ...quotes);
const thirdTuesdayOfMay: DateRule = { kind: "nth_weekday", month: 5, weekday: TUESDAY, nth: 3 };
const tuesdayAfterFirstMonday = (month: number, anchorNth = 1, occurrence = 1): DateRule => ({ kind: "weekday_after_nth_weekday", month, anchor: MONDAY, anchorNth, weekday: TUESDAY, occurrence });
const daysBefore = (days: number, holidays?: readonly string[]): DateRule => ({ kind: "days_before_primary", days, ...(holidays ? { roll: { holidays } } : {}) });

const none = (basis: "not_fixed" | "not_found" | "untested_rule", text: string, evidence: readonly FilingEvidence[]): CalendarDate => ({ basis, date: null, checkedOn: PRIMARY_CALENDAR_CHECKED_ON, text, evidence });

const ENTRIES: readonly Entry[] = [
  {
    stateCode: "AL", stateName: "Alabama",
    primary: printed("2028-03-07", "The state's election chart lists the 2028 primary.", chart("2028 Primary - 3/7/2028;")),
    deadline: {
      rule: daysBefore(116), time: "5 p.m.", text: "116 days before the primary.",
      evidence: on("al-2026-administrative-calendar-pdf", "116 days before the election. [§ 17-13-5(a)]"),
      backCheck: { year: 2026, date: "2026-01-23", primaryDate: "2026-05-19", evidence: [...on("al-2026-administrative-calendar-pdf", "Friday, January 23, 2026"), ...chart("2026 Primary - 5/19/2026;")] },
    },
    runoff: printed("2028-04-04", "The state's election chart lists the 2028 runoff.", chart("2028 Runoff - 4/4/2028;")),
    notes: [note("In presidential years the state primary moves to the first Tuesday in March.", chart("unless a Presidential Primary, then it is held 1st Tuesday in March."))],
  },
  {
    stateCode: "AR", stateName: "Arkansas",
    primary: statute({
      rule: tuesdayAfterFirstMonday(3), text: "The preferential primary, on the first Tuesday after the first Monday in March.",
      evidence: on("ar-act-405-of-2025-pdf", "Tuesday after the first Monday in March."),
      backCheck: { year: 2024, date: "2024-03-05", evidence: fec24("Arkansas 3/05 11/14") },
    }),
    deadline: {
      rule: { kind: "days_after_nth_weekday", month: 11, anchor: MONDAY, anchorNth: 1, days: 8, yearOffset: -1 }, time: "noon",
      text: "A one-week party filing period that opens on the first Monday in November of the year before and ends on the eighth day after.",
      evidence: on("ar-act-405-of-2025-pdf", "12:00 noon on the first Monday in November preceding the general primary", "ending at 12:00 noon on the eighth day thereafter."),
      backCheck: { year: 2024, date: "2023-11-14", primaryDate: "2024-03-05", evidence: fec24("Arkansas 3/05 11/14") },
    },
    runoff: {
      rule: { kind: "days_after_primary", days: 28 }, text: "The general primary (runoff), four weeks after the preferential primary.",
      evidence: on("ar-act-405-of-2025-pdf", "(4) weeks following the preferential primary election."),
      backCheck: { year: 2026, date: "2026-03-31", primaryDate: "2026-03-03", evidence: fec26("Arkansas S 3/3 3/31") },
    },
  },
  {
    stateCode: "CA", stateName: "California",
    primary: printed("2028-03-07", "The Secretary of State prints March 7, 2028 as the primary.", on("ca-political-party-qualification-html", "March 7, 2028, presidential primary election")),
    deadline: {
      rule: daysBefore(88), time: "5 p.m.", text: "88 days before the primary (E-88).",
      evidence: on("ca-2026-nomination-requirements-pdf", "by March 6, 2026 (E-88)"),
      backCheck: { year: 2026, date: "2026-03-06", primaryDate: "2026-06-02", evidence: [...on("ca-2026-nomination-requirements-pdf", "March 6, 2026 (E-88), nomination papers must be delivered"), ...fec26("California 6/2 3/6")] },
    },
    notes: [note("The deadline can be extended for a race whose incumbent does not file, as it was in 2024.", fec24("12/08 (Extended to 12/13 if"))],
  },
  {
    stateCode: "GA", stateName: "Georgia",
    primary: statute({
      rule: { kind: "weeks_before_general", weeks: 24 }, text: "The Tuesday of the twenty-fourth week before the November election.",
      evidence: on("ga-title-21-2023-pdf", "primary shall be held on the Tuesday of the twenty-fourth week prior to the November general election in each even-numbered year"),
      backCheck: { year: 2026, date: "2026-05-19", evidence: fec26("Georgia S 5/19 6/16 3/6") },
    }),
    deadline: {
      rule: { kind: "weekday_before_primary", weekday: FRIDAY, nth: 11 }, time: "noon",
      text: "Qualifying runs from the Monday to the Friday of the eleventh week before the primary.",
      evidence: on("ga-title-21-2023-pdf", "on the Monday of the eleventh week immediately prior to the state or county primary and shall cease qualifying at 12:00 Noon on the Friday immediately following such Monday"),
      backCheck: { year: 2026, date: "2026-03-06", primaryDate: "2026-05-19", evidence: fec26("Georgia S 5/19 6/16 3/6") },
    },
    runoff: {
      rule: { kind: "days_after_primary", days: 28 }, text: "Twenty-eight days after the primary.",
      evidence: on("ga-title-21-2023-pdf", "such runoff shall be held on the twenty-eighth day after the day of holding the preceding general or special primary"),
      backCheck: { year: 2026, date: "2026-06-16", primaryDate: "2026-05-19", evidence: fec26("Georgia S 5/19 6/16 3/6") },
    },
    presidentialPrimary: note("Georgia's presidential primary is a separate, earlier election (March 12 in 2024).", fec24("Georgia 3/12")),
    notes: [note("Read from the 2023 edition of the election code; a later amendment would not show in it.", on("ga-title-21-2023-pdf", "Date of general primary."))],
  },
  {
    stateCode: "ID", stateName: "Idaho",
    primary: statute({
      rule: thirdTuesdayOfMay, text: "The third Tuesday in May.",
      evidence: on("id-code-34-601-html", "A primary election shall be held on the third Tuesday in May, 2012, and every two (2) years thereafter"),
      backCheck: { year: 2026, date: "2026-05-19", evidence: fec26("Idaho S 5/19 2/27") },
    }),
    deadline: {
      rule: { kind: "weekday_before_primary", weekday: FRIDAY, nth: 12 }, time: "5 p.m.", text: "The twelfth Friday before the primary.",
      evidence: on("id-code-34-704-html", "5:00 p.m. on the twelfth Friday before the primary election"),
      backCheck: { year: 2026, date: "2026-02-27", primaryDate: "2026-05-19", evidence: fec26("Idaho S 5/19 2/27") },
    },
  },
  {
    stateCode: "IL", stateName: "Illinois",
    primary: statute({
      rule: { kind: "nth_weekday", month: 3, weekday: TUESDAY, nth: 3 }, text: "The third Tuesday in March.",
      evidence: on("il-10-ilcs-5-2a-1-1-html", "the general primary election shall be held on the third Tuesday in March."),
      backCheck: { year: 2026, date: "2026-03-17", evidence: fec26("Illinois S 3/17 11/3/25") },
    }),
    deadline: {
      rule: daysBefore(134), text: "Petitions are filed between 141 and 134 days before the primary.",
      evidence: on("il-10-ilcs-5-7-12-html", "not more than 141 and not less than 134 days prior to the date of the primary"),
      backCheck: { year: 2026, date: "2025-11-03", primaryDate: "2026-03-17", evidence: fec26("Illinois S 3/17 11/3/25") },
    },
  },
  {
    stateCode: "IN", stateName: "Indiana",
    primary: statute({
      rule: tuesdayAfterFirstMonday(5), text: "The first Tuesday after the first Monday in May.",
      evidence: on("in-ic-3-10-1-pdf", "A primary election shall be held on the first Tuesday after the first Monday in May of each year in which a general election is held."),
      backCheck: { year: 2026, date: "2026-05-05", evidence: fec26("Indiana 5/5 2/6 Noon") },
    }),
    deadline: {
      rule: daysBefore(88), time: "noon", text: "Noon, 88 days before the primary.",
      evidence: on("in-ic-3-8-2-pdf", "must be filed not later than noon eighty-eight (88) days"),
      backCheck: { year: 2026, date: "2026-02-06", primaryDate: "2026-05-05", evidence: fec26("Indiana 5/5 2/6 Noon") },
    },
  },
  {
    stateCode: "KY", stateName: "Kentucky",
    primary: statute({
      rule: tuesdayAfterFirstMonday(5, 3), text: "The first Tuesday after the third Monday in May.",
      evidence: on("ky-krs-118-025-pdf", "shall be held on the first Tuesday after the third Monday in May of each year."),
      backCheck: { year: 2026, date: "2026-05-19", evidence: fec26("Kentucky S 5/19 1/9") },
    }),
    deadline: {
      rule: { kind: "weekday_after_nth_weekday", month: 1, anchor: MONDAY, anchorNth: 1, weekday: FRIDAY, occurrence: 1 }, time: "4 p.m.",
      text: "The first Friday following the first Monday in January.",
      evidence: on("ky-krs-118-165-pdf", "not later than the first Friday following the first Monday in January preceding the day fixed by law for holding the primary."),
      backCheck: { year: 2026, date: "2026-01-09", primaryDate: "2026-05-19", evidence: fec26("Kentucky S 5/19 1/9") },
    },
  },
  {
    stateCode: "MD", stateName: "Maryland",
    primary: statute({
      rule: { kind: "nth_weekday", month: 4, weekday: TUESDAY, nth: 4 }, text: "The fourth Tuesday in April in a presidential year.",
      evidence: on("md-election-law-8-201-html", "in the year in which the President of the United States is elected, on the fourth Tuesday in April."),
      backCheck: {
        year: 2026, date: "2026-06-23", rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 4 },
        evidence: [...on("md-election-law-8-201-html", "in the year in which the Governor is elected, on the fourth Tuesday in June"), ...fec26("Maryland 6/23 2/24")],
      },
    }),
    deadline: {
      rule: daysBefore(95), time: "9 p.m.", text: "95 days before the primary.",
      evidence: on("md-election-law-5-303-html", "not later than 9 p.m. on the 95th day before the day on which the primary election will be held."),
      backCheck: { year: 2024, date: "2024-02-09", primaryDate: "2024-05-14", evidence: fec24("Maryland 5/14 2/09") },
    },
    notes: [note("The legislature can move this: the 2024 primary was held on May 14, not on the April date the rule gives.", fec24("Maryland 5/14 2/09"))],
  },
  {
    stateCode: "MS", stateName: "Mississippi",
    primary: statute({
      rule: { kind: "nth_weekday", month: 3, weekday: TUESDAY, nth: 2 }, text: "Congressional primaries, on the second Tuesday in March when there is a presidential preference primary.",
      evidence: on("ms-2024-sb-2144-pdf", "held on the second Tuesday in March"),
      backCheck: { year: 2024, date: "2024-03-12", evidence: fec24("Mississippi 3/12") },
    }),
    deadline: {
      rule: daysBefore(75, ["12-25", "01-01"]), time: "5 p.m.", text: "75 days before the congressional primary, or the next business day.",
      evidence: on("ms-2025-hb-293-html", "seventy-five (75) days before the"),
      backCheck: { year: 2026, date: "2025-12-26", primaryDate: "2026-03-10", evidence: fec26("Mississippi S 3/10 4/7 12/26/25") },
    },
    runoff: {
      rule: { kind: "days_after_primary", days: 28 }, text: "Four weeks after the first primary.",
      evidence: on("ms-2024-sb-2144-pdf", "four (4) weeks thereafter"),
      backCheck: { year: 2026, date: "2026-04-07", primaryDate: "2026-03-10", evidence: fec26("Mississippi S 3/10 4/7 12/26/25") },
    },
    notes: [note("These dates are for Congress. Mississippi elects its legislature and governor in odd years.", on("ms-2027-elections-calendar-pdf", "Statewide, State District, Legislative"))],
  },
  {
    stateCode: "NC", stateName: "North Carolina",
    primary: statute({
      rule: tuesdayAfterFirstMonday(3), text: "The Tuesday after the first Monday in March.",
      evidence: on("nc-gs-163-1-html", "On Tuesday next after the first Monday in March preceding each general election"),
      backCheck: { year: 2026, date: "2026-03-03", evidence: fec26("North Carolina S 12/19/25 3/3 Noon 3/3 5/12") },
    }),
    deadline: {
      rule: { kind: "nth_weekday", month: 12, weekday: FRIDAY, nth: 3, yearOffset: -1 }, time: "noon",
      text: "Noon on the third Friday in December of the year before.",
      evidence: on("nc-gs-163-106-2-html", "no later than 12:00 noon on the third Friday in December preceding the primary"),
      backCheck: { year: 2026, date: "2025-12-19", primaryDate: "2026-03-03", evidence: fec26("North Carolina S 12/19/25") },
    },
    runoff: {
      rule: { kind: "days_after_primary", days: 70 }, text: "A second primary, ten weeks after the first, if a runner-up asks for one.",
      evidence: on("nc-gs-163-111-html", "held 10 weeks after the first primary"),
      backCheck: { year: 2026, date: "2026-05-12", primaryDate: "2026-03-03", evidence: fec26("North Carolina S 12/19/25 3/3 Noon 3/3 5/12") },
    },
  },
  {
    stateCode: "NE", stateName: "Nebraska",
    primary: statute({
      rule: tuesdayAfterFirstMonday(5, 2), text: "The first Tuesday after the second Monday in May.",
      evidence: on("ne-statute-32-401-html", "held on the first Tuesday after the second Monday in May in even-numbered years."),
      backCheck: { year: 2026, date: "2026-05-12", evidence: fec26("Nebraska S 5/12 2/17 (Incumbents) 8/3 3/2(All Others)") },
    }),
    deadline: {
      rule: { kind: "month_day", month: 3, day: 1, roll: { holidays: [] } }, text: "March 1 for candidates who are not incumbents.",
      evidence: on("ne-statute-32-606-html", "All other candidates shall file for office between January 5 and March 1 prior to the date of the primary election."),
      backCheck: { year: 2026, date: "2026-03-02", primaryDate: "2026-05-12", evidence: fec26("Nebraska S 5/12 2/17 (Incumbents) 8/3 3/2(All Others)") },
    },
    notes: [note("Incumbent officeholders must file earlier, by February 15.", on("ne-statute-32-606-html", "after February 15 of that election year"))],
  },
  {
    stateCode: "OH", stateName: "Ohio",
    primary: statute({
      rule: tuesdayAfterFirstMonday(3, 1, 3), text: "The third Tuesday after the first Monday in March in a presidential year.",
      evidence: on("oh-orc-3501-01-html", "In years in which a presidential primary election is held, all primary elections shall be held on the third Tuesday after the first Monday in March"),
      backCheck: { year: 2024, date: "2024-03-19", evidence: fec24("Ohio 12/20 4pm 7/18 (Third/Minor) 3/19") },
    }),
    deadline: {
      rule: daysBefore(90), time: "4 p.m.", text: "The ninetieth day before the primary.",
      evidence: on("oh-orc-3513-05-html", "not later than four p.m. of the ninetieth day before the day of the primary election"),
      backCheck: { year: 2024, date: "2023-12-20", primaryDate: "2024-03-19", evidence: fec24("Ohio 12/20 4pm 7/18 (Third/Minor) 3/19") },
    },
  },
  {
    stateCode: "OR", stateName: "Oregon",
    primary: statute({
      rule: thirdTuesdayOfMay, text: "The third Tuesday in May.",
      evidence: on("or-ors-chapter-254-html", "The primary election shall be held on the third Tuesday in May of each even-numbered year."),
      backCheck: { year: 2026, date: "2026-05-19", evidence: fec26("Oregon S 5/19 3/3 (Incumbent) 8/25 3/10 (All Others)") },
    }),
    deadline: {
      rule: daysBefore(70), text: "The 70th day before the primary.",
      evidence: on("or-ors-chapter-249-html", "not later than the 70th day before the date of the nominating election."),
      backCheck: { year: 2026, date: "2026-03-10", primaryDate: "2026-05-19", evidence: fec26("Oregon S 5/19 3/3 (Incumbent) 8/25 3/10 (All Others)") },
    },
    notes: [note("Incumbents may face an earlier date: in 2026 theirs was March 3, a week before everyone else's.", fec26("Oregon S 5/19 3/3 (Incumbent) 8/25 3/10 (All Others)"))],
  },
  {
    stateCode: "PA", stateName: "Pennsylvania",
    primary: statute({
      rule: { kind: "nth_weekday", month: 4, weekday: TUESDAY, nth: 4 }, text: "The fourth Tuesday of April in a presidential year.",
      evidence: on("pa-election-code-section-603-html", "in which year the General primary shall be held on the fourth Tuesday of April."),
      backCheck: { year: 2024, date: "2024-04-23", evidence: fec24("Pennsylvania 4/23 2/13") },
    }),
    deadline: {
      rule: { kind: "weekday_before_primary", weekday: TUESDAY, nth: 10 }, time: "5 p.m.", text: "Nomination petitions close on the tenth Tuesday before the primary.",
      evidence: on("pa-election-code-section-908-html", "nor later than the tenth Tuesday prior to the primary."),
      backCheck: { year: 2024, date: "2024-02-13", primaryDate: "2024-04-23", evidence: on("pa-2024-election-calendar-pdf", "Last day to circulate and file nomination petitions February 13") },
    },
    notes: [note("A House member has said they will again propose moving the presidential-year primary to March. It is a proposal, not law.", on("pa-house-co-sponsorship-memo-44652-html", "from the fourth Tuesday of April to the third Tuesday of March"))],
  },
  {
    stateCode: "TX", stateName: "Texas",
    primary: published(texas.primary),
    deadline: published(texas.deadline),
    runoff: {
      rule: { kind: "nth_weekday", month: 5, weekday: TUESDAY, nth: 4 }, text: "The fourth Tuesday in May.",
      evidence: on("tx-election-code-chapter-41-html", "The runoff primary election date is the fourth Tuesday in May following the general primary election."),
      backCheck: { year: 2026, date: "2026-05-26", evidence: fec26("Texas S 3/3 5/26 12/8/25") },
    },
    notes: [note("The Secretary of State warns that the 2027 legislature may change these dates.", on("tx-important-election-dates-html", "These dates are subject to changes from the 2027 legislative session."))],
  },
  {
    stateCode: "WV", stateName: "West Virginia",
    primary: statute({
      rule: { kind: "nth_weekday", month: 5, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in May.",
      evidence: on("wv-code-3-5-1-html", "on the second Tuesday in May 1986 and in each second year thereafter."),
      backCheck: { year: 2026, date: "2026-05-12", evidence: fec26("West Virginia S 5/12 1/31") },
    }),
    deadline: {
      rule: { kind: "nth_weekday", month: 1, weekday: SATURDAY, nth: -1 }, time: "midnight", text: "The last Saturday in January.",
      evidence: on("wv-code-3-5-7-html", "not later than the last Saturday in January before the primary election day"),
      backCheck: { year: 2026, date: "2026-01-31", primaryDate: "2026-05-12", evidence: fec26("West Virginia S 5/12 1/31") },
    },
  },
  {
    stateCode: "AK", stateName: "Alaska",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 3 }, text: "The third Tuesday in August.",
      evidence: on("ak-statutes-15-25-html", "The primary election is held on the third Tuesday in August of every even-numbered year."),
      backCheck: { year: 2026, date: "2026-08-18", evidence: fec26("Alaska S 8/18 6/1") },
    }),
    deadline: {
      rule: { kind: "month_day", month: 6, day: 1 }, time: "5 p.m.", text: "June 1; a day later if June 1 is a Sunday or holiday.",
      evidence: on("ak-statutes-15-25-html", "at or before 5:00 p.m., prevailing time, June 1 of the year in which a general election is held for the office"),
      backCheck: { year: 2026, date: "2026-06-01", primaryDate: "2026-08-18", evidence: fec26("Alaska S 8/18 6/1") },
    },
  },
  {
    stateCode: "AZ", stateName: "Arizona",
    primary: statute({
      rule: { kind: "nth_weekday", month: 7, weekday: TUESDAY, nth: -2 }, text: "The second to last Tuesday in July.",
      evidence: on("az-ars-16-201-html", "A primary election shall be held on the second to last Tuesday in July"),
      backCheck: { year: 2026, date: "2026-07-21", evidence: fec26("Arizona 7/21 3/23 3/23") },
    }),
    deadline: {
      rule: daysBefore(120), text: "Nomination papers are filed between 150 and 120 days before the primary.",
      evidence: on("az-ars-16-311-html", "not less than one hundred twenty nor more than one hundred fifty days before the primary election"),
      backCheck: { year: 2026, date: "2026-03-23", primaryDate: "2026-07-21", evidence: fec26("Arizona 7/21 3/23 3/23") },
    },
    presidentialPrimary: note("Arizona's presidential preference election is separate and earlier (March 19 in 2024).", fec24("Arizona 3/19")),
  },
  {
    stateCode: "CT", stateName: "Connecticut",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in August.",
      evidence: on("ct-general-statutes-chapter-153-html", "shall be held on the second Tuesday in August in the year in which such state election is held."),
      backCheck: { year: 2026, date: "2026-08-11", evidence: fec26("Connecticut 8/11 6/9") },
    }),
    deadline: {
      rule: daysBefore(63), time: "4 p.m.", text: "Primary petitions, for a candidate the party convention did not endorse, are due 63 days before the primary.",
      evidence: on("ct-general-statutes-chapter-153-html", "not later than four o'clock p.m. on the sixty-third day preceding the day of the primary"),
      backCheck: { year: 2026, date: "2026-06-09", primaryDate: "2026-08-11", evidence: fec26("Connecticut 8/11 6/9") },
    },
    notes: [note("Party conventions come first: a candidate reaches the primary by endorsement, by at least 15 percent of a convention roll-call vote, or by petition.", on("ct-general-statutes-chapter-153-html", "received at least fifteen per cent of the votes of the convention delegates present and voting"))],
    presidentialPrimary: note("Connecticut holds its presidential primary separately and earlier (April 2 in 2024).", fec24("Connecticut 4/02")),
  },
  {
    stateCode: "DE", stateName: "Delaware",
    primary: statute({
      rule: tuesdayAfterFirstMonday(9, 1, 2), text: "The second Tuesday after the first Monday in September.",
      evidence: on("de-title-15-pdf", "shall be conducted on the second Tuesday after the first Monday in September."),
      backCheck: { year: 2026, date: "2026-09-15", evidence: fec26("Delaware S 9/15 7/14 9/1") },
    }),
    deadline: {
      rule: { kind: "nth_weekday", month: 7, weekday: TUESDAY, nth: 2 }, time: "noon", text: "Noon on the second Tuesday in July.",
      evidence: on("de-title-15-pdf", "Notification of candidacy shall be on or before 12:00 noon of the second Tuesday in July."),
      backCheck: { year: 2026, date: "2026-07-14", primaryDate: "2026-09-15", evidence: fec26("Delaware S 9/15 7/14 9/1") },
    },
    presidentialPrimary: note("Delaware holds its presidential primary separately and earlier (April 2 in 2024).", fec24("Delaware 4/02")),
  },
  {
    stateCode: "FL", stateName: "Florida",
    primary: statute({
      rule: { kind: "weeks_before_general", weeks: 11 }, text: "The Tuesday 11 weeks before the November election.",
      evidence: on("fl-statutes-100-061-html", "shall be held on the Tuesday 11 weeks prior to the general election."),
      backCheck: { year: 2026, date: "2026-08-18", evidence: fec26("Florida S 8/18 4/24") },
    }),
    deadline: {
      rule: daysBefore(116), time: "noon", text: "Qualifying for federal office closes at noon on the 116th day before the primary.",
      evidence: on("fl-statutes-099-061-html", "not later than noon of the 116th day prior to the date of the primary election, for persons seeking to qualify for nomination or election to federal office"),
      backCheck: { year: 2024, date: "2024-04-26", primaryDate: "2024-08-20", evidence: fec24("Florida S 8/20 4/26 Noon") },
    },
    legislature: {
      rule: daysBefore(67), time: "noon", text: "Qualifying for the legislature and governor closes at noon on the 67th day before the primary.",
      evidence: on("fl-statutes-099-061-html", "noon of the 71st day prior to the primary election, but not later than noon of the 67th day prior to the date of the primary election"),
      backCheck: { year: 2026, date: "2026-06-12", primaryDate: "2026-08-18", evidence: on("fl-2026-candidate-qualifying-memo-pdf", "Noon, Friday, June 12, 2026") },
    },
    presidentialPrimary: note("Florida holds its presidential primary separately and earlier (March 19 in 2024).", fec24("Florida 3/19")),
  },
  {
    stateCode: "IA", stateName: "Iowa",
    primary: statute({
      rule: tuesdayAfterFirstMonday(6), text: "The first Tuesday after the first Monday in June.",
      evidence: on("ia-code-43-7-pdf", "on the first Tuesday after the first Monday in June in each even-numbered year."),
      backCheck: { year: 2026, date: "2026-06-02", evidence: fec26("Iowa S 6/2 3/13") },
    }),
    deadline: {
      rule: daysBefore(81), time: "5 p.m.", text: "The 81st day before the primary.",
      evidence: on("ia-code-43-11-pdf", "not earlier than ninety-nine days nor later than 5:00 p.m. on the eighty-first day before the day fixed for holding the primary election."),
      backCheck: { year: 2026, date: "2026-03-13", primaryDate: "2026-06-02", evidence: fec26("Iowa S 6/2 3/13") },
    },
  },
  {
    stateCode: "KS", stateName: "Kansas",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 1 }, text: "The first Tuesday of August.",
      evidence: on("ks-statute-25-203-html", "shall be held on the first Tuesday of August in even-numbered years"),
      backCheck: { year: 2026, date: "2026-08-04", evidence: fec26("Kansas S 8/4 6/1") },
    }),
    deadline: {
      rule: { kind: "month_day", month: 6, day: 1, roll: { holidays: [] } }, time: "noon", text: "Noon on June 1, or the next business day.",
      evidence: on("ks-statute-25-205-html", "not later than 12 noon, June 1, prior to such primary election"),
      backCheck: { year: 2026, date: "2026-06-01", primaryDate: "2026-08-04", evidence: fec26("Kansas S 8/4 6/1") },
    },
    presidentialPrimary: note("Kansas holds its presidential primary separately and earlier (March 19 in 2024).", fec24("Kansas 3/19")),
  },
  {
    stateCode: "ME", stateName: "Maine",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday of June.",
      evidence: on("me-title-21a-section-339-html", "shall be held on the 2nd Tuesday of June of each general election year"),
      backCheck: { year: 2026, date: "2026-06-09", evidence: fec26("Maine S 6/9 3/16") },
    }),
    deadline: {
      rule: { kind: "month_day", month: 3, day: 15, roll: { holidays: [] } }, time: "5 p.m.", text: "March 15, or the next business day.",
      evidence: on("me-title-21a-section-335-html", "before 5 p.m. on March 15th of the election year"),
      backCheck: { year: 2026, date: "2026-03-16", primaryDate: "2026-06-09", evidence: fec26("Maine S 6/9 3/16") },
    },
    presidentialPrimary: note("Maine holds its presidential primary separately and earlier (March 5 in 2024).", fec24("Maine 3/05")),
  },
  {
    stateCode: "MI", stateName: "Michigan",
    primary: statute({
      rule: tuesdayAfterFirstMonday(8), text: "The Tuesday after the first Monday in August.",
      evidence: on("mi-mcl-168-534-html", "on the Tuesday after the first Monday in August before every general November election"),
      backCheck: { year: 2026, date: "2026-08-04", evidence: fec26("Michigan S 8/4 4/21") },
    }),
    deadline: {
      rule: { kind: "weekday_before_primary", weekday: TUESDAY, nth: 15 }, time: "4 p.m.", text: "The fifteenth Tuesday before the primary, for the US House and the legislature.",
      evidence: [...on("mi-mcl-168-133-html", "no later than 4 p.m. of the fifteenth Tuesday before the August primary."), ...on("mi-mcl-168-163-html", "up to 4 p.m. of the fifteenth Tuesday before the August primary.")],
      backCheck: { year: 2026, date: "2026-04-21", primaryDate: "2026-08-04", evidence: fec26("Michigan S 8/4 4/21") },
    },
    presidentialPrimary: note("Michigan's presidential primary is separate and earlier (February 27 in 2024).", fec24("Michigan 2/27")),
  },
  {
    stateCode: "SC", stateName: "South Carolina",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in June.",
      evidence: on("sc-code-title-7-chapter-13-html", "on the second Tuesday in June of each general election year"),
      backCheck: { year: 2026, date: "2026-06-09", evidence: fec26("South Carolina S 6/9 6/23 3/30 Noon") },
    }),
    deadline: none("untested_rule", "From 2027 the law closes filing at noon on March 25, or the next business day (March 27 in 2028). No election has used this yet; in 2026 filing closed on March 30.", [
      ...on("sc-code-title-7-chapter-11-html", "Section effective January 1, 2027.", "between noon on March sixteenth and noon on March twenty-fifth"),
      ...fec26("South Carolina S 6/9 6/23 3/30 Noon"),
    ]),
    runoff: {
      rule: { kind: "days_after_primary", days: 14 }, text: "Two weeks after the primary.",
      evidence: on("sc-code-title-7-chapter-13-html", "A second primary, when necessary, must be held two weeks after the first"),
      backCheck: { year: 2026, date: "2026-06-23", primaryDate: "2026-06-09", evidence: fec26("South Carolina S 6/9 6/23 3/30 Noon") },
    },
    presidentialPrimary: note("South Carolina holds its presidential primaries separately (the law excludes them from the June primary).", on("sc-code-title-7-chapter-13-html", "excluding a presidential preference primary for the Office of President of the United States")),
  },
  {
    stateCode: "CO", stateName: "Colorado",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: -1 }, text: "The last Tuesday in June.",
      evidence: on("co-crs-2024-title-01-pdf", "a primary election shall be held on the last Tuesday in June of even-numbered years to nominate candidates of political parties"),
      backCheck: { year: 2026, date: "2026-06-30", evidence: [...fec26("Colorado S 6/30 3/18"), ...on("co-2026-election-calendar-pdf", "Primary Election: June 30, 2026")] },
    }),
    deadline: {
      rule: { kind: "later_of", rules: [{ kind: "nth_weekday", month: 3, weekday: TUESDAY, nth: 3 }, { kind: "offset", from: { kind: "nth_business_day", month: 1, nth: 1, holidays: ["01-01"] }, days: 75 }] },
      text: "Petitions are due on the third Tuesday in March or the 75th day after the first business day in January, whichever is later.",
      evidence: on("co-crs-2024-title-01-pdf", "third Tuesday in March, or on the seventy-fifth day after the first business day in January, whichever is later."),
      backCheck: { year: 2026, date: "2026-03-18", primaryDate: "2026-06-30", evidence: fec26("Colorado S 6/30 3/18") },
    },
    presidentialPrimary: note("Colorado's presidential primary is separate and earlier (March 5 in 2024).", fec24("Colorado 3/05")),
    notes: [note("This is the petition route. A party assembly can also put a candidate on the primary ballot, on its own schedule.", on("co-crs-2024-title-01-pdf", "may be placed on the primary election ballot by petition"))],
  },
  {
    stateCode: "HI", stateName: "Hawaii",
    primary: printed("2028-08-12", "The Office of Elections prints the 2028 primary.", on("hi-elections-home-html", "Primary: Saturday, August 12, 2028")),
    deadline: printed("2028-06-06", "Nomination papers are filed from February 1 to June 6, 2028.", on("hi-candidate-filing-html", "Candidate filing begins February 1, 2028 and ends June 6, 2028."), "4:30 p.m."),
  },
  {
    stateCode: "LA", stateName: "Louisiana",
    primary: printed("2028-03-25", "The first party primary, on the same day as the presidential preference primary.", [...on("la-2028-elections-calendar-pdf", "March 25 May 6 November 7 December 16", "Presidential Preference Primary/"), ...on("la-rs-18-402-html", "there shall be a spring primary election held on the last Saturday in March for municipal and ward officers and for candidates in a party primary election")]),
    deadline: printed("2027-12-17", "Qualifying runs December 15 to 17, 2027.", on("la-2028-elections-calendar-pdf", "12/15/2027 – 12/17/2027")),
    runoff: printed("2028-05-06", "The second party primary.", on("la-2028-elections-calendar-pdf", "March 25 May 6 November 7 December 16", "2nd Party Primary/Municipal")),
    notes: [
      note("The legislature can still change these dates. It took the US House out of the party primaries for 2026 only.", [...on("la-2028-elections-calendar-pdf", "DATES ARE SUBJECT TO CHANGE BY THE LEGISLATURE"), ...on("la-hb-842-2026-conference-report-pdf", "for 2026 only, provides that representative in Congress is not a party primary office.")]),
      note("Louisiana elects its legislature with the governor, next in 2027, so no legislative seat is on the 2028 ballot.", [...on("la-const-art-4-sec-3-html", "at the time and place of voting for members of the legislature"), ...on("la-2027-elections-calendar-pdf", "Gubernatorial Primary/")]),
    ],
  },
  {
    stateCode: "MA", stateName: "Massachusetts",
    primary: none("not_fixed", "The law says the seventh Tuesday before the November election (September 19 in 2028), but the legislature moved the primary earlier in both 2024 (September 3) and 2026 (September 1). Watch for the 2028 act.", [
      ...on("ma-gl-c53-s28-html", "State primaries shall be held on the seventh Tuesday preceding biennial state elections"),
      ...fec24("Massachusetts S 9/03 5/07"), ...fec26("Massachusetts S 9/1 6/2"),
    ]),
    deadline: {
      rule: { kind: "offset", from: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 1 }, days: -28 }, time: "5 p.m.",
      text: "US House papers go to the local registrars 28 days before the first Tuesday in June, ahead of filing them with the Secretary of the Commonwealth.",
      evidence: [...on("ma-gl-c53-s7-html", "on or before five o'clock post meridian of the twenty-eighth day preceding the day on which it must be filed with the state secretary"), ...on("ma-gl-c53-s48-html", "shall be filed on or before the first Tuesday in June of the year in which a state election is to be held")],
      backCheck: { year: 2024, date: "2024-05-07", evidence: fec24("Massachusetts S 9/03 5/07") },
    },
    presidentialPrimary: note("Massachusetts holds its presidential primary separately and earlier (March 5 in 2024).", fec24("Massachusetts 3/05")),
    notes: [
      note("The certified papers are then due with the Secretary of the Commonwealth on the first Tuesday in June (June 6, 2028).", on("ma-gl-c53-s48-html", "shall be filed on or before the first Tuesday in June of the year in which a state election is to be held")),
    ],
    legislature: none("untested_rule", "The law says the last Tuesday in May, with papers at the local registrars 28 days before that (May 2, 2028). That rule has not been checked against a date the state used.", on("ma-gl-c53-s48-html", "on or before the last Tuesday in May")),
  },
  {
    stateCode: "MN", stateName: "Minnesota",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in August.",
      evidence: on("mn-stat-204d-03-html", "The state primary shall be held on the second Tuesday in August in each even-numbered year"),
      backCheck: { year: 2026, date: "2026-08-11", evidence: fec26("Minnesota S 8/11 6/2") },
    }),
    deadline: {
      rule: daysBefore(70), text: "Filing runs from 84 to 70 days before the state primary.",
      evidence: on("mn-stat-204b-09-html", "shall be filed not more than 84 days nor less than 70 days before the state primary"),
      backCheck: { year: 2026, date: "2026-06-02", primaryDate: "2026-08-11", evidence: fec26("Minnesota S 8/11 6/2") },
    },
    presidentialPrimary: note("Minnesota holds its presidential primary separately and earlier (March 5 in 2024).", fec24("Minnesota 3/05")),
  },
  {
    stateCode: "MO", stateName: "Missouri",
    primary: statute({
      rule: tuesdayAfterFirstMonday(8), text: "The Tuesday after the first Monday in August.",
      evidence: on("mo-rsmo-115-121-html", "The primary election day shall be the first Tuesday after the first Monday in August of even-numbered years."),
      backCheck: { year: 2026, date: "2026-08-04", evidence: fec26("Missouri 8/4 3/31") },
    }),
    deadline: {
      rule: { kind: "nth_weekday", month: 3, weekday: TUESDAY, nth: -1 }, time: "5 p.m.", text: "The last Tuesday in March.",
      evidence: on("mo-rsmo-115-349-html", "by 5:00 p.m. on the last Tuesday in March immediately preceding the primary election"),
      backCheck: { year: 2026, date: "2026-03-31", primaryDate: "2026-08-04", evidence: fec26("Missouri 8/4 3/31") },
    },
  },
  {
    stateCode: "MT", stateName: "Montana",
    primary: statute({
      rule: tuesdayAfterFirstMonday(6), text: "The Tuesday after the first Monday in June.",
      evidence: on("mt-mca-13-1-107-html", "On the first Tuesday after the first Monday in June preceding a general election held in an even-numbered year, a primary election must be held throughout the state."),
      backCheck: { year: 2026, date: "2026-06-02", evidence: fec26("Montana S 6/2 3/4") },
    }),
    deadline: {
      rule: daysBefore(90), time: "5 p.m.", text: "90 days before the primary.",
      evidence: on("mt-mca-13-10-201-html", "no later than 5 p.m., 90 days before the date of the primary election"),
      backCheck: { year: 2026, date: "2026-03-04", primaryDate: "2026-06-02", evidence: fec26("Montana S 6/2 3/4") },
    },
  },
  {
    stateCode: "ND", stateName: "North Dakota",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in June.",
      evidence: on("nd-ncc-16-1-11-pdf", "On the second Tuesday in June of every general election year, a primary election must be held"),
      backCheck: { year: 2026, date: "2026-06-09", evidence: fec26("North Dakota 6/9 4/6") },
    }),
    deadline: {
      rule: daysBefore(64), time: "4 p.m.", text: "The sixty-fourth day before the primary.",
      evidence: on("nd-ncc-16-1-11-pdf", "before four p.m. of the sixty-fourth day before the primary election"),
      backCheck: { year: 2026, date: "2026-04-06", primaryDate: "2026-06-09", evidence: fec26("North Dakota 6/9 4/6") },
    },
  },
  {
    stateCode: "NH", stateName: "New Hampshire",
    primary: none("untested_rule", "A law that takes effect January 1, 2028 moves the state primary to the second Tuesday in June (June 13 in 2028). No election has used it; the 2026 primary was September 8.", [
      ...on("nh-rsa-653-8-html", "The state primary election shall be held on the second Tuesday in June of every even-numbered year."),
      ...fec26("New Hampshire S 9/8 6/12"),
    ]),
    deadline: none("untested_rule", "Under the same change, declarations are filed from the first Friday in March to the Friday of the following week (March 3 to 10, 2028). No election has used this yet.", [
      ...on("nh-rsa-655-14-html", "between the first Friday in March and the Friday of the following week a declaration of candidacy"),
    ]),
    presidentialPrimary: note("New Hampshire holds its presidential primary separately and much earlier (January 23 in 2024).", fec24("New Hampshire 1/23")),
  },
  {
    stateCode: "NJ", stateName: "New Jersey",
    primary: statute({
      rule: tuesdayAfterFirstMonday(6), text: "The Tuesday after the first Monday in June.",
      evidence: on("nj-2026-primary-election-timeline-pdf", "(Tuesday after first Monday in June)"),
      backCheck: { year: 2026, date: "2026-06-02", evidence: fec26("New Jersey S 6/2 3/23") },
    }),
    deadline: {
      rule: daysBefore(71), time: "4 p.m.", text: "Petitions are due on or before the 71st day before the primary.",
      evidence: on("nj-2026-primary-election-timeline-pdf", "(before 4:00 p.m. on or before 71st day prior to election)"),
      backCheck: { year: 2026, date: "2026-03-23", primaryDate: "2026-06-02", evidence: fec26("New Jersey S 6/2 3/23") },
    },
    notes: [
      note("A bill introduced in June 2026 (S4445) would move the primary to the Tuesday after the second Monday in June, which would move this deadline too. Whether it passed was not confirmed.", on("nj-s4445-2026-html", "Moves primary election to Tuesday after second Monday in June.")),
      note("New Jersey elects its Assembly in odd years, so no legislative seat is on the 2028 ballot.", on("nj-constitution-html", "Each Legislature shall be constituted for a term of 2 years beginning at noon on the second Tuesday in January in each even numbered year", "for terms beginning at noon of the second Tuesday in January next following their election")),
    ],
  },
  {
    stateCode: "NM", stateName: "New Mexico",
    primary: statute({
      rule: tuesdayAfterFirstMonday(6), text: "The Tuesday after the first Monday in June.",
      evidence: on("nm-election-handbook-pdf", "A primary election shall be held in each county in this state on the first Tuesday after the first Monday in June of each"),
      backCheck: { year: 2026, date: "2026-06-02", evidence: fec26("New Mexico S 6/2 2/3") },
    }),
    deadline: {
      rule: { kind: "nth_weekday", month: 2, weekday: TUESDAY, nth: 1 }, text: "US House and statewide candidates file on the first Tuesday in February, ahead of the pre-primary conventions.",
      evidence: on("nm-2026-primary-candidate-guide-pdf", "office of United States representative shall be filed with the secretary of state on the first Tuesday in February"),
      backCheck: { year: 2026, date: "2026-02-03", primaryDate: "2026-06-02", evidence: fec26("New Mexico S 6/2 2/3") },
    },
    legislature: {
      rule: { kind: "nth_weekday", month: 3, weekday: TUESDAY, nth: 2 }, text: "Legislative candidates file on the second Tuesday of March.",
      evidence: on("nm-election-handbook-pdf", "shall be filed with the proper filing officer on the second Tuesday of March"),
      backCheck: { year: 2026, date: "2026-03-10", primaryDate: "2026-06-02", evidence: on("nm-2026-primary-candidate-guide-pdf", "March 10, 2026: FILING DAY FOR ALL OTHER OFFICES") },
    },
    notes: [note("A candidate who does not win a pre-primary convention designation gets a second filing day in March.", on("nm-2026-primary-candidate-guide-pdf", "FIRST FILING OPPORTUNITY FOR CANDIDATES WHO FAILED TO RECEIVE"))],
  },
  {
    stateCode: "NV", stateName: "Nevada",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in June.",
      evidence: on("nv-nrs-293-html", "The primary election must be held on the second Tuesday in June of each even-numbered year."),
      backCheck: { year: 2026, date: "2026-06-09", evidence: fec26("Nevada 6/9 3/13") },
    }),
    deadline: {
      rule: { kind: "weekday_after_nth_weekday", month: 3, anchor: MONDAY, anchorNth: 1, weekday: FRIDAY, occurrence: 2 }, time: "5 p.m.", text: "The second Friday after the first Monday in March.",
      evidence: on("nv-nrs-293-html", "for partisan office must file a declaration of candidacy with the appropriate filing officer and pay the filing fee required by NRS 293.193 not earlier than the first Monday in March of the year in which the election is held and not later than 5 p.m. on the second Friday after the first Monday in March."),
      backCheck: { year: 2026, date: "2026-03-13", primaryDate: "2026-06-09", evidence: fec26("Nevada 6/9 3/13") },
    },
    presidentialPrimary: note("Nevada holds its presidential preference primary separately and earlier (February 6 in 2024).", fec24("Nevada 2/06")),
  },
  {
    stateCode: "NY", stateName: "New York",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 4 }, text: "The fourth Tuesday in June.",
      evidence: on("ny-eln-8-100-html", "fourth Tuesday in June before every general election"),
      backCheck: { year: 2024, date: "2024-06-25", evidence: fec24("New York S 6/25 4/04") },
    }),
    deadline: {
      rule: { kind: "weekday_before_primary", weekday: THURSDAY, nth: 12 }, text: "Designating petitions are due by the twelfth Thursday before the primary.",
      evidence: on("ny-eln-6-158-html", "not later than the twelfth Thursday preceding the primary election"),
      backCheck: { year: 2024, date: "2024-04-04", primaryDate: "2024-06-25", evidence: fec24("New York S 6/25 4/04") },
    },
    presidentialPrimary: note("New York holds its presidential primary separately (April 2 in 2024).", fec24("New York 4/02")),
  },
  {
    stateCode: "OK", stateName: "Oklahoma",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 3 }, text: "The third Tuesday in June.",
      evidence: on("ok-statutes-title-26-pdf", "A Primary Election shall be held on the third Tuesday in June"),
      backCheck: { year: 2026, date: "2026-06-16", evidence: fec26("Oklahoma S 6/16 8/25 4/3") },
    }),
    deadline: {
      rule: { kind: "weekday_after_nth_weekday", month: 4, anchor: WEDNESDAY, anchorNth: 1, weekday: FRIDAY, occurrence: 1 }, time: "5 p.m.", text: "Filing runs from the first Wednesday of April to the Friday of that week.",
      evidence: on("ok-statutes-title-26-pdf", "first Wednesday of April of any even-numbered year and no later than 5:00 p.m. on the next succeeding Friday"),
      backCheck: { year: 2026, date: "2026-04-03", primaryDate: "2026-06-16", evidence: fec26("Oklahoma S 6/16 8/25 4/3") },
    },
    runoff: {
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 4 }, text: "The fourth Tuesday of August.",
      evidence: on("ok-statutes-title-26-pdf", "Runoff Primary Election to be held on the fourth Tuesday of August in the same year"),
      backCheck: { year: 2026, date: "2026-08-25", evidence: fec26("Oklahoma S 6/16 8/25 4/3") },
    },
    presidentialPrimary: note("Oklahoma holds its presidential primary separately and earlier (March 5 in 2024).", fec24("Oklahoma 3/05")),
  },
  {
    stateCode: "RI", stateName: "Rhode Island",
    primary: statute({
      rule: { kind: "weeks_before_general", weeks: 8, offLaborDay: true }, text: "The eighth Tuesday before the November election, or the next day if that follows Labor Day.",
      evidence: on("ri-gl-17-15-1-html", "on the eighth Tuesday preceding biennial state elections"),
      backCheck: { year: 2026, date: "2026-09-09", evidence: fec26("Rhode Island S 9/9 6/24") },
    }),
    deadline: {
      rule: { kind: "nth_weekday", month: 6, weekday: WEDNESDAY, nth: -1 }, time: "4 p.m.", text: "Declarations are filed on the last consecutive Monday, Tuesday and Wednesday in June.",
      evidence: on("ri-gl-17-14-1-html", "During the last consecutive Monday, Tuesday, and Wednesday in June in the even years"),
      backCheck: { year: 2026, date: "2026-06-24", primaryDate: "2026-09-09", evidence: fec26("Rhode Island S 9/9 6/24") },
    },
    presidentialPrimary: note("Rhode Island holds its presidential primary separately and earlier (April 2 in 2024).", fec24("Rhode Island 4/02")),
  },
  {
    stateCode: "SD", stateName: "South Dakota",
    primary: statute({
      rule: tuesdayAfterFirstMonday(6), text: "The Tuesday after the first Monday in June.",
      evidence: on("sd-sdcl-12-2-1-html", "on the first Tuesday after the first Monday in June of every even-numbered year"),
      backCheck: { year: 2026, date: "2026-06-02", evidence: fec26("South Dakota S 6/2 7/28 3/31") },
    }),
    deadline: none("untested_rule", "A 2026 law moved the petition deadline to the third Tuesday of March (March 21 in 2028). No election has used this yet; in 2026 petitions were due March 31.", [
      ...on("sd-sdcl-12-6-4-html", "before five p.m. local time on the third Tuesday of March"),
      ...fec26("South Dakota S 6/2 7/28 3/31"),
    ]),
    runoff: {
      rule: { kind: "days_after_primary", days: 56 }, text: "Eight weeks after the primary.",
      evidence: on("sd-sdcl-12-6-51-1-html", "a runoff election shall be held eight weeks from the date of the first primary election"),
      backCheck: { year: 2026, date: "2026-07-28", primaryDate: "2026-06-02", evidence: fec26("South Dakota S 6/2 7/28 3/31") },
    },
    notes: [note("Only races for US Senate, US House and governor go to a runoff, when nobody reaches 35 percent; legislative races do not.", on("sd-sdcl-12-6-51-1-html", "thirty-five percent"))],
  },
  {
    stateCode: "TN", stateName: "Tennessee",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: THURSDAY, nth: 1 }, text: "The first Thursday in August.",
      evidence: on("tn-tacir-2019-municipal-elections-pdf", "first Thursday in August of even-numbered years"),
      backCheck: { year: 2026, date: "2026-08-06", evidence: fec26("Tennessee S 8/6 3/10 Noon") },
    }),
    deadline: {
      rule: { kind: "nth_weekday", month: 3, weekday: TUESDAY, nth: 2 }, time: "noon", text: "The second Tuesday in March.",
      evidence: on("tn-sb-145-113th-html", "requiring such candidates to qualify by filing nominating petitions no later than 12:00 noon, prevailing time, on the second Tuesday in March"),
      backCheck: { year: 2026, date: "2026-03-10", primaryDate: "2026-08-06", evidence: fec26("Tennessee S 8/6 3/10 Noon") },
    },
    presidentialPrimary: note("Tennessee holds its presidential preference primary separately and earlier (March 5 in 2024).", fec24("Tennessee 3/05")),
    notes: [note("The state's code is not on a state website, so the primary rule is read from a state commission's report and the filing rule from the legislature's summary of the 2024 act.", on("tn-sb-145-113th-html", "Pub. Ch. 822"))],
  },
  {
    stateCode: "UT", stateName: "Utah",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 4 }, text: "The fourth Tuesday of June.",
      evidence: on("ut-code-20a-1-201-5-html", "fourth Tuesday of June of each even numbered year"),
      backCheck: { year: 2024, date: "2024-06-25", evidence: fec24("Utah S 6/2511 1/08") },
    }),
    deadline: {
      rule: { kind: "nth_business_day", month: 1, nth: 5, holidays: ["01-01"] }, time: "5 p.m.", text: "Declarations of candidacy are filed from the first to the fifth business day in January.",
      evidence: on("ut-code-20a-9-201-5-html", "ends at 5 p.m. on the fifth business day in January of an even-numbered year"),
      backCheck: { year: 2024, date: "2024-01-08", primaryDate: "2024-06-25", evidence: fec24("Utah S 6/2511 1/08") },
    },
    presidentialPrimary: note("Utah held its presidential contest separately and earlier (March 5 in 2024).", fec24("Utah 3/05")),
    notes: [note("Parties nominate through conventions; a candidate can also gather signatures to reach the primary ballot, after declaring candidacy in the same January week.", on("ut-code-20a-9-408-html", "file a declaration of candidacy, in person, with the filing officer during the applicable declaration of candidacy filing period"))],
  },
  {
    stateCode: "VA", stateName: "Virginia",
    primary: statute({
      rule: { kind: "nth_weekday", month: 6, weekday: TUESDAY, nth: 3 }, text: "The third Tuesday in June.",
      evidence: on("va-code-24-2-515-html", "shall be held on the third Tuesday in June next preceding such election"),
      backCheck: { year: 2024, date: "2024-06-18", evidence: fec24("Virginia S 6/1812 4/04") },
    }),
    deadline: {
      rule: daysBefore(75), time: "5 p.m.", text: "The seventy-fifth day before the primary.",
      evidence: on("va-code-24-2-522-html", "not later than 5:00 p.m. of the seventy-fifth day before the primary"),
      backCheck: { year: 2024, date: "2024-04-04", primaryDate: "2024-06-18", evidence: fec24("Virginia S 6/1812 4/04") },
    },
    presidentialPrimary: note("Virginia holds its presidential primary separately and earlier (March 5 in 2024).", fec24("Virginia 3/05")),
    notes: [
      note("From 2027, if an incumbent does not file, others get until the seventieth day.", on("va-code-24-2-522-html", "shall have until 5:00 p.m. on the seventieth day before the election")),
      note("Virginia elects both houses of its legislature in 2027, so no legislative seat is on the 2028 ballot.", on("va-2027-general-assembly-candidate-bulletin-pdf", "House of Delegates General Elections")),
    ],
  },
  {
    stateCode: "VT", stateName: "Vermont",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in August.",
      evidence: on("vt-stat-17-2351-html", "A primary election shall be held on the second Tuesday in August in each even-numbered year"),
      backCheck: { year: 2026, date: "2026-08-11", evidence: fec26("Vermont 8/11 5/28") },
    }),
    deadline: {
      rule: { kind: "weekday_after_nth_weekday", month: 5, anchor: MONDAY, anchorNth: 1, weekday: THURSDAY, occurrence: 4 }, time: "5 p.m.", text: "The fourth Thursday after the first Monday in May.",
      evidence: on("vt-stat-17-2356-html", "not later than 5:00 p.m. on the fourth Thursday after the first Monday in May preceding the primary election"),
      backCheck: { year: 2026, date: "2026-05-28", primaryDate: "2026-08-11", evidence: fec26("Vermont 8/11 5/28") },
    },
    presidentialPrimary: note("Vermont holds its presidential primary separately and earlier (March 5 in 2024).", fec24("Vermont 3/05")),
  },
  {
    stateCode: "WA", stateName: "Washington",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 1 }, text: "The first Tuesday of August.",
      evidence: on("wa-rcw-29a-04-311-html", "must be held on the first Tuesday of the preceding August"),
      backCheck: { year: 2026, date: "2026-08-04", evidence: fec26("Washington 8/4 5/8") },
    }),
    deadline: {
      rule: { kind: "weekday_after_nth_weekday", month: 5, anchor: MONDAY, anchorNth: 1, weekday: FRIDAY, occurrence: 1 }, text: "Filing week: from the first Monday in May to the Friday of that week.",
      evidence: on("wa-rcw-29a-24-050-html", "beginning the first Monday in May and ending the following Friday"),
      backCheck: { year: 2026, date: "2026-05-08", primaryDate: "2026-08-04", evidence: fec26("Washington 8/4 5/8") },
    },
    presidentialPrimary: note("Washington holds its presidential primary separately and earlier (March 12 in 2024).", fec24("Washington 3/12")),
  },
  {
    stateCode: "WI", stateName: "Wisconsin",
    primary: statute({
      rule: { kind: "nth_weekday", month: 8, weekday: TUESDAY, nth: 2 }, text: "The second Tuesday in August.",
      evidence: on("wi-stat-5-02-12s-html", "the primary held the 2nd Tuesday in August"),
      backCheck: { year: 2026, date: "2026-08-11", evidence: fec26("Wisconsin 8/11 6/1") },
    }),
    deadline: {
      rule: { kind: "month_day", month: 6, day: 1 }, time: "5 p.m.", text: "June 1.",
      evidence: on("wi-stat-8-15-1-html", "filed no later than 5 p.m. on June 1 preceding the partisan primary"),
      backCheck: { year: 2026, date: "2026-06-01", primaryDate: "2026-08-11", evidence: fec26("Wisconsin 8/11 6/1") },
    },
    presidentialPrimary: note("Wisconsin holds its presidential primary separately and earlier (April 2 in 2024).", fec24("Wisconsin 4/02")),
    notes: [note("If an incumbent does not file or decline, that race gets 72 more hours.", on("wi-stat-8-15-1-html", "no later than 72 hours after the latest time prescribed in this subsection"))],
  },
  {
    stateCode: "WY", stateName: "Wyoming",
    primary: statute({
      rule: { kind: "weekday_after_nth_weekday", month: 8, anchor: MONDAY, anchorNth: 3, weekday: TUESDAY, occurrence: 1 }, text: "The Tuesday after the third Monday in August.",
      evidence: on("wy-statutes-title-22-pdf", "first Tuesday after the third Monday in August in general election years"),
      backCheck: { year: 2026, date: "2026-08-18", evidence: fec26("Wyoming S 8/18 5/29") },
    }),
    deadline: {
      rule: daysBefore(81), text: "The application is due no later than 81 days before the primary.",
      evidence: on("wy-statutes-title-22-pdf", "not later than eighty-one (81) days next preceding the primary election"),
      backCheck: { year: 2026, date: "2026-05-29", primaryDate: "2026-08-18", evidence: fec26("Wyoming S 8/18 5/29") },
    },
  },
];

const byDeadline = (left: PrimaryCalendarRow, right: PrimaryCalendarRow): number => {
  const a = left.filingDeadline.date ?? "9999", b = right.filingDeadline.date ?? "9999";
  return a.localeCompare(b) || left.stateCode.localeCompare(right.stateCode);
};
const CALENDAR: readonly PrimaryCalendarRow[] = ENTRIES.map(row).sort(byDeadline);

/** Every state read so far, earliest filing deadline first; states without a date come last. */
export const primaryCalendar2028 = (): readonly PrimaryCalendarRow[] => CALENDAR;
export const primaryCalendarFor = (stateCode: string): PrimaryCalendarRow | null => CALENDAR.find((entry) => entry.stateCode === stateCode.toUpperCase()) ?? null;
