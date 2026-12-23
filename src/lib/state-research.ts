import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

/**
 * Where a researcher finds what the site cannot hold, and the state's rules for
 * getting its voter list, for all 50 states. The seat brief, the polling page and
 * a page per state read it. It describes rules as the state prints them; it is not
 * legal advice, and the site holds no voter records.
 *
 * Every field the state's own pages did not confirm is null, and `gaps` says why.
 * "official" means the rules were read on a state page or in the statute; "secondary"
 * means at least part of them rests on a search engine's summary or another site, and the gaps
 * name which part.
 */
export const STATE_RESEARCH_CHECKED_ON = "2026-12-23";

/** "anyone"; "voters_or_residents_of_state"; "candidates_parties_and_listed_groups" (named buyers only); "restricted_other". */
export type VoterListBuyer = "anyone" | "voters_or_residents_of_state" | "candidates_parties_and_listed_groups" | "restricted_other";

export interface ResearchLink { readonly agency: string; readonly url: string }
export type EthicsRecords = ResearchLink | { readonly agency: string | null; readonly url: null; readonly reason: string };

export interface VoterListRules {
  /** Who may get the statewide list, in one sentence; null when the state's pages do not say. */
  readonly whoMayGet: { readonly kind: VoterListBuyer; readonly text: string } | null;
  /** Permitted and forbidden uses: campaign, survey and commercial. Null when not found. */
  readonly uses: string | null;
  /** false where the state has no party registration. */
  readonly partyOnList: boolean | null;
  readonly partyNote?: string;
  readonly voteHistory: boolean | null;
  readonly phone: boolean | null;
  /** The price as the state prints it. Null when not found. */
  readonly cost: string | null;
  /** The official page or form that states the rules. */
  readonly url: string;
  readonly authority: string | null;
  readonly confidence: "official" | "secondary";
}

export interface StateResearch {
  readonly stateCode: string;
  readonly campaignFinance: ResearchLink;
  /** The legislature's bill or roll-call search. */
  readonly bills: string;
  readonly ethics: EthicsRecords;
  readonly voterList: VoterListRules;
  /** A short plain reason for each field that could not be confirmed. */
  readonly gaps: readonly string[];
  readonly checkedOn: typeof STATE_RESEARCH_CHECKED_ON;
  /** The pages that were read, with no duplicates. */
  readonly sources: readonly string[];
}

/**
 * States whose own pages, or the federal registration form, say the list shows no party.
 * It is not every state without party registration: where nothing we read says what the
 * list shows, `partyOnList` is null and `partyNote` says how voters choose a party.
 */
export const NO_PARTY_REGISTRATION_STATES: readonly string[] = ["AL", "GA", "MN", "MS", "MT", "ND", "SC", "VT"];

const CHECKED_ON = STATE_RESEARCH_CHECKED_ON;
type Entry = Omit<StateResearch, "checkedOn">;
function build(entries: Readonly<Record<string, Entry>>): Readonly<Record<string, StateResearch>> {
  const rows: Record<string, StateResearch> = {};
  for (const code of Object.keys(entries)) rows[code] = { ...entries[code]!, checkedOn: CHECKED_ON };
  return rows;
}

const STATE_RESEARCH_BY_CODE = build({
  AK: {
    stateCode: "AK",
    campaignFinance: { agency: "Alaska Public Offices Commission", url: "https://aws.state.ak.us/ApocReports/" },
    bills: "https://www.akleg.gov/basis/",
    ethics: { agency: "Alaska Public Offices Commission", url: "https://aws.state.ak.us/ApocReports/POFD/POFDForms.aspx" },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The Division of Elections says Alaska law allows any person to request a statewide or house district voting list." },
      uses: null,
      partyOnList: true,
      voteHistory: true,
      phone: null,
      cost: null,
      url: "https://www.elections.alaska.gov/doc/info/PFD%20AVR%20FAQ.pdf", authority: null,
      confidence: "official",
    },
    gaps: ["No page the state publishes states permitted or forbidden uses, a price, or whether phone numbers are on the list; the statute (AS 15.07.195) sits on a site that refused automated reading."],
    sources: ["https://aws.state.ak.us/ApocReports/", "https://www.elections.alaska.gov/research/", "https://www.elections.alaska.gov/doc/info/PFD%20AVR%20FAQ.pdf"],
  },
  AL: {
    stateCode: "AL",
    campaignFinance: { agency: "Alabama Secretary of State, Fair Campaign Practices Act reporting system", url: "https://fcpa.alabamavotes.gov/page.request.do?page=page.acfPublicSearchTheFcpaReportingSystemDatabase" },
    bills: "https://alaleg.gov/legislation?session=current",
    ethics: { agency: "Alabama Ethics Commission", url: "https://ethics.alabama.gov/search/SearchLinks.aspx" },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: false, partyNote: "Alabama does not register voters by party, and the state's request form has no party field.",
      voteHistory: true,
      phone: true,
      cost: "$0.01 per voter record for an electronic copy, quoted before payment",
      url: "https://www.sos.alabama.gov/sites/default/files/voter-pdfs/VR%20LIST%20REQUEST%20FORM.pdf", authority: "Ala. Code § 17-4-38 (fee, as cited by the state's fee schedule)",
      confidence: "secondary",
    },
    gaps: ["The state's pages do not say who may request the list or what it may be used for, and the statute text could not be read. The EAC chart calls Alabama open."],
    sources: ["https://fcpa.alabamavotes.gov/page.request.do?page=page.acfPublicSearchTheFcpaReportingSystemDatabase", "https://alaleg.gov/legislation?session=current", "https://ethics.alabama.gov/search/SearchLinks.aspx", "https://www.sos.alabama.gov/sites/default/files/voter-pdfs/VR%20LIST%20REQUEST%20FORM.pdf", "https://www.sos.alabama.gov/sites/default/files/form-files/FeeSchedule.pdf", "https://www.eac.gov/sites/default/files/voters/Available_Voter_File_Information.pdf"],
  },
  AR: {
    stateCode: "AR",
    campaignFinance: { agency: "Arkansas Secretary of State, financial disclosure system", url: "https://ethics-disclosures.sos.arkansas.gov/" },
    bills: "https://www.arkleg.state.ar.us/Bills/Search",
    ethics: { agency: "Arkansas Secretary of State", url: null, reason: "The Secretary of State's ethics page links no search of current statements of financial interest. It says filings are viewed by calling or emailing the office, and only links a search of reports from 2017 and earlier." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The state's request form sets no eligibility test for the person who fills in the form." },
      uses: "The state says no state law restricts how the data is used. Federal and state law keep some fields out of the file.",
      partyOnList: true, partyNote: "Registering with a party is optional in Arkansas. The state lists party \"if applicable\".",
      voteHistory: true,
      phone: true,
      cost: "Free",
      url: "https://www.sos.arkansas.gov/uploads/elections/Data_Request_Form_05-2022_revised.pdf", authority: "Ark. Const. amend. 51, § 8(e) (fields kept out of the file)",
      confidence: "official",
    },
    gaps: ["The state's search for current campaign finance reports could not be confirmed by script. The portal is a script-driven page.", "The bill search page is the official one; it timed out for one reader and loaded for another."],
    sources: ["https://www.sos.arkansas.gov/elections/for-ethics-filings", "https://www.sos.arkansas.gov/elections/for-voters", "https://www.sos.arkansas.gov/uploads/elections/Data_Request_Form_05-2022_revised.pdf", "https://ethics-disclosures.sos.arkansas.gov/", "https://www.arkleg.state.ar.us/Bills/Search"],
  },
  AZ: {
    stateCode: "AZ",
    campaignFinance: { agency: "Arizona Secretary of State, See the Money", url: "https://seethemoney.az.gov/" },
    bills: "https://www.azleg.gov/bills/",
    ethics: { agency: "Arizona Secretary of State, officeholder financial disclosure statements", url: "https://azsos.gov/elections/campaign-finance/officeholder-fds" },
    voterList: {
      whoMayGet: { kind: "anyone", text: "Election officers must furnish copies to any person who asks for an authorized use and pays the fee." },
      uses: "Only for political or party activity, a political campaign, an election, redrawing districts or another use the law names; commercial use is forbidden, and the law does not mention surveys or research.",
      partyOnList: true,
      voteHistory: true,
      phone: true,
      cost: "$328.13 for one million or more records (the fee is set by record count)",
      url: "https://www.azleg.gov/ars/16/00168.htm", authority: "A.R.S. § 16-168",
      confidence: "official",
    },
    gaps: ["The statute covers precinct lists and the officers who prepare them. The Secretary of State's own request page refused automated reading, so the statewide request form was not read."],
    sources: ["https://www.azleg.gov/bills/", "https://www.azleg.gov/ars/16/00168.htm", "https://seethemoney.az.gov/"],
  },
  CA: {
    stateCode: "CA",
    campaignFinance: { agency: "California Secretary of State, Power Search", url: "https://powersearch.sos.ca.gov/" },
    bills: "https://leginfo.legislature.ca.gov/faces/billSearchClient.xhtml",
    ethics: { agency: "California Fair Political Practices Commission, Form 700 filings", url: "https://form700.fppc.ca.gov/" },
    voterList: {
      whoMayGet: { kind: "restricted_other", text: "Only an applicant whose stated purpose the Secretary of State approves as an election, scholarly, journalistic, political or governmental use, with a copy of a driver license or state ID and proof of the use." },
      uses: "Use is allowed only for the purpose approved on the application; commercial, advertising and marketing use, harassing voters and passing the data on without approval are forbidden, and surveys are not named.",
      partyOnList: true,
      voteHistory: true,
      phone: null,
      cost: "$15 per thousand records, up to $100",
      url: "https://elections.cdn.sos.ca.gov/pdfs/voter-file-application.pdf", authority: "Cal. Elec. Code §§ 2188 and 2194; Cal. Gov. Code § 7924.000",
      confidence: "official",
    },
    gaps: ["The state's application does not say whether phone numbers are on the file."],
    sources: ["https://powersearch.sos.ca.gov/", "https://form700.fppc.ca.gov/", "https://elections.cdn.sos.ca.gov/pdfs/voter-file-application.pdf"],
  },
  CO: {
    stateCode: "CO",
    campaignFinance: { agency: "Colorado Secretary of State, TRACER", url: "https://tracer.sos.colorado.gov/PublicSite/homepage.aspx" },
    bills: "https://leg.colorado.gov/bills/bill-search",
    ethics: { agency: "Colorado Secretary of State", url: null, reason: "The Secretary of State sends copies of personal financial disclosures to anyone who asks by email (CPFHelp@coloradosos.gov); its page links no search." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The Secretary of State says it must give public voter information to any member of the public who asks, whatever they plan to do with it." },
      uses: "The state names no limit on campaign, survey or commercial use in its pages.",
      partyOnList: true,
      voteHistory: true,
      phone: true,
      cost: "$50 for the statewide registered voter list, or $1,000 for a 2025-2026 cycle subscription",
      url: "https://www.coloradosos.gov/pubs/elections/FAQs/VoterRegistrationData.html", authority: null,
      confidence: "official",
    },
    gaps: ["The state's pages cite no statute for the release of the list or for use limits, and none was read."],
    sources: ["https://tracer.sos.colorado.gov/PublicSite/homepage.aspx", "https://leg.colorado.gov/bills/bill-search", "https://coloradosos.gov/pubs/elections/CampaignFinance/requestCopy.html", "https://www.coloradosos.gov/pubs/elections/FAQs/VoterRegistrationData.html", "https://www.coloradosos.gov/pubs/info_center/fees/elections.html", "https://www.coloradosos.gov/pubs/elections/forms/dataRequests.pdf"],
  },
  CT: {
    stateCode: "CT",
    campaignFinance: { agency: "Connecticut State Elections Enforcement Commission, eCRIS", url: "https://seec.ct.gov/Portal/eCRIS/eCRISlanding" },
    bills: "https://www.cga.ct.gov/asp/cgabillstatus/cgabillstatus.asp",
    ethics: { agency: "Connecticut Office of State Ethics", url: null, reason: "The Office of State Ethics says filed statements of financial interests are public under the Freedom of Information Act, and its page links no search of them." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null,
      voteHistory: null,
      phone: null,
      cost: "$300",
      url: "https://portal.ct.gov/sots/election-services/election-services/centralized-voter-registration-information---voter-privacy-program", authority: null,
      confidence: "official",
    },
    gaps: ["The state's page tells buyers to send a written request and pay $300 but says nothing about who may buy, permitted uses, or which fields the file holds. Only the year of birth is released, because the month and day are exempt from disclosure.", "The legislature's website has a certificate that our script could not verify, so its bill search address is the one the legislature publishes."],
    sources: ["https://seec.ct.gov/Portal/eCRIS/eCRISlanding", "https://portal.ct.gov/ethics/program-and-services/public-state-reports/public-state-reports", "https://portal.ct.gov/sots/election-services/election-services/centralized-voter-registration-information---voter-privacy-program"],
  },
  DE: {
    stateCode: "DE",
    campaignFinance: { agency: "Delaware Department of Elections, Campaign Finance Reporting System", url: "https://cfrs.elections.delaware.gov/Public/ViewFiledReportsMain" },
    bills: "https://legis.delaware.gov/",
    ethics: { agency: "Delaware Public Integrity Commission", url: null, reason: "The commission's site links no search of legislators' financial disclosure reports; a news report says they are obtained by a public records request." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The state's request form has a requester type for the public, and the law sets a fee for people and groups outside the free categories (parties, candidates, legislators, agencies)." },
      uses: "Neither the statute nor the form states a limit on campaign, survey or commercial use.",
      partyOnList: true,
      voteHistory: true,
      phone: false,
      cost: "$25 per request, free to parties, candidates, legislators and agencies",
      url: "https://elections.delaware.gov/public/forms/pdfs/statewide_vreg_order_form.pdf", authority: "15 Del. C. § 304",
      confidence: "official",
    },
    gaps: ["Phone numbers go only to parties, candidates, legislators and agencies. The list given to the public leaves them out."],
    sources: ["https://legis.delaware.gov/", "https://elections.delaware.gov/public/forms/pdfs/statewide_vreg_order_form.pdf", "https://elections.delaware.gov/candidates/purchasereports.html", "https://delcode.delaware.gov/title15/c003/index.html"],
  },
  FL: {
    stateCode: "FL",
    campaignFinance: { agency: "Florida Division of Elections, campaign finance database", url: "https://dos.elections.myflorida.com/campaign-finance/contributions/" },
    bills: "https://www.flsenate.gov/Session/Bills",
    ethics: { agency: "Florida Commission on Ethics, Form 6 public search", url: "https://disclosure.floridaethics.gov/PublicSearch/Filings" },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: true,
      voteHistory: true,
      phone: true,
      cost: null,
      url: "https://files.floridados.gov/media/708728/final-voter-extract-disk-file-layout-rev-20250516.pdf", authority: "Fla. Stat. § 97.0585",
      confidence: "official",
    },
    gaps: ["The Division of Elections' request page refused automated reading, so who may request the extract, permitted uses and the fee were not read.", "The state's file layout shows party, a daytime phone field, and ten years of voting history; the phone field is filled only for voters who gave a number."],
    sources: ["https://dos.elections.myflorida.com/campaign-finance/contributions/", "https://www.flsenate.gov/Session/Bills/2027", "https://disclosure.floridaethics.gov/Account/Login", "https://files.floridados.gov/media/708728/final-voter-extract-disk-file-layout-rev-20250516.pdf", "https://www.flsenate.gov/Laws/Statutes/2025/97.0585"],
  },
  GA: {
    stateCode: "GA",
    campaignFinance: { agency: "Georgia Government Transparency and Campaign Finance Commission", url: "https://media.ethics.ga.gov/search/Campaign/Campaign_Name.aspx" },
    bills: "https://www.legis.ga.gov/legislation/all",
    ethics: { agency: "Georgia Government Transparency and Campaign Finance Commission", url: null, reason: "No public search of legislators' personal financial disclosures was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: "State law forbids using the list for commercial purposes. The page that states it refused automated reading.",
      partyOnList: false, partyNote: "Georgia has no registration by party.",
      voteHistory: null,
      phone: false,
      cost: "$485 for the statewide list (price schedule of July 1, 2024)",
      url: "https://sos.ga.gov/page/order-voter-registration-lists-and-files", authority: "O.C.G.A. § 21-2-225",
      confidence: "secondary",
    },
    gaps: ["The Secretary of State's order page refused automated reading. The price, the commercial-use ban and the missing phone numbers come from a search engine's summary of that page, not from a page we read.", "The federal voter registration form says Georgians need not register with a party; no state page was read on this.", "Who may buy the list was not found."],
    sources: ["https://media.ethics.ga.gov/search/Campaign/Campaign_Name.aspx", "https://www.legis.ga.gov/legislation/all", "https://www.eac.gov/sites/default/files/eac_assets/1/6/Federal_Voter_Registration_ENG.pdf"],
  },
  HI: {
    stateCode: "HI",
    campaignFinance: { agency: "Hawaii Campaign Spending Commission", url: "https://ags.hawaii.gov/campaign/cc/view-searchable-data/" },
    bills: "https://www.capitol.hawaii.gov/session/",
    ethics: { agency: "Hawaii State Ethics Commission", url: "https://ethics.hawaii.gov/publicdata/" },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null,
      voteHistory: null,
      phone: null,
      cost: null,
      url: "https://elections.hawaii.gov/resources/election-laws/", authority: "HRS chapter 11",
      confidence: "secondary",
    },
    gaps: ["No Office of Elections page read states who may get the list, its uses, fields or price; the statute (HRS 11-97) refused automated reading.", "The EAC chart lists Hawaii as mixed access, with names, addresses and districts public and other personal data confidential except for election or government purposes."],
    sources: ["https://ags.hawaii.gov/campaign/", "https://elections.hawaii.gov/resources/election-laws/", "https://www.eac.gov/sites/default/files/voters/Available_Voter_File_Information.pdf"],
  },
  IA: {
    stateCode: "IA",
    campaignFinance: { agency: "Iowa Ethics and Campaign Disclosure Board", url: "https://webapp.iecdb.iowa.gov/PublicView/" },
    bills: "https://www.legis.iowa.gov/legislation/findLegislation",
    ethics: { agency: "Iowa House and Senate", url: null, reason: "The Ethics Board's FAQ says legislators file with the Chief Clerk of the House and the Secretary of the Senate, not with the board." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null,
      voteHistory: null,
      phone: null,
      cost: null,
      url: "https://www.legis.iowa.gov/docs/code/48A.38.pdf", authority: "Iowa Code § 48A.38",
      confidence: "secondary",
    },
    gaps: ["The Secretary of State's site refused automated reading, and the Iowa Code section 48A.38 could not be read as text, so nothing about the list was confirmed.", "The EAC chart lists Iowa as mixed access at $1,100."],
    sources: ["https://webapp.iecdb.iowa.gov/PublicView/", "https://www.legis.iowa.gov/legislation/findLegislation", "https://ethics.iowa.gov/frequently-asked-questions/personal-financial-disclosure-faqs", "https://www.eac.gov/sites/default/files/voters/Available_Voter_File_Information.pdf"],
  },
  ID: {
    stateCode: "ID",
    campaignFinance: { agency: "Idaho Secretary of State, Sunshine", url: "https://sunshine.sos.idaho.gov/" },
    bills: "https://legislature.idaho.gov/sessioninfo/",
    ethics: { agency: "Idaho Secretary of State", url: null, reason: "No page read shows where legislators' financial disclosures can be searched." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "Any person who asks for the statewide list must be given a copy." },
      uses: "The list may not be used to mail or deliver advertisements or offers of property, products or services, or solicitations for money; any political purpose is allowed, and surveys are not named.",
      partyOnList: null, partyNote: "Idaho voters can register with a party or as unaffiliated, but no page read says whether the list shows it.",
      voteHistory: null,
      phone: null,
      cost: null,
      url: "https://legislature.idaho.gov/statutesrules/idstat/Title34/T34CH4/SECT34-437A/", authority: "Idaho Code § 34-437A(3)",
      confidence: "official",
    },
    gaps: ["The statute sets the price at the cost of reproducing the copy and prints no amount; the Secretary of State's order form was not found.", "No page read says which fields the list holds."],
    sources: ["https://sunshine.sos.idaho.gov/", "https://legislature.idaho.gov/sessioninfo/", "https://legislature.idaho.gov/statutesrules/idstat/Title34/T34CH4/SECT34-437A/", "https://voteidaho.gov/frequently-asked-questions/"],
  },
  IL: {
    stateCode: "IL",
    campaignFinance: { agency: "Illinois State Board of Elections", url: "https://www.elections.il.gov/CampaignDisclosure/ContributionsSearchByAllContributions.aspx" },
    bills: "https://www.ilga.gov/Legislation",
    ethics: { agency: "Illinois Secretary of State, statements of economic interests", url: "https://apps.ilsos.gov/econinterest/" },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "State and local political committees and governments get the statewide list; the public may only view it on a screen at the Board's Springfield office or ask for a redacted copy." },
      uses: "The public copy may be used only to keep voter lists accurate under the National Voter Registration Act, and no copy may be used for personal, private or commercial purposes, including advertising and sales.",
      partyOnList: null, partyNote: "Illinois voters pick a party at the primary; no page read says the list shows a party.",
      voteHistory: null,
      phone: false,
      cost: "Cost of duplication plus 15 percent, no amount printed",
      url: "https://www.ilga.gov/Documents/legislation/ilcs/documents/001000050K1A-25.htm", authority: "10 ILCS 5/1A-25",
      confidence: "official",
    },
    gaps: ["The public copy has telephone numbers, birth dates and street numbers redacted; what committees receive was not read.", "The State Board of Elections site refused automated reading, so its request form and price were not read."],
    sources: ["https://www.ilga.gov/Documents/legislation/ilcs/documents/001000050K1A-25.htm"],
  },
  IN: {
    stateCode: "IN",
    campaignFinance: { agency: "Indiana Secretary of State, Election Division", url: "https://campaignfinance.in.gov/" },
    bills: "https://iga.in.gov/legislative/2026/bills",
    ethics: { agency: "Indiana State Ethics Commission", url: null, reason: "The Inspector General's page says it has no jurisdiction over the legislative branch, and no page read shows where legislators' disclosures are posted." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null,
      voteHistory: null,
      phone: null,
      cost: null,
      url: "https://www.in.gov/sos/elections/", authority: "IC 3-7-26.3",
      confidence: "secondary",
    },
    gaps: ["Indiana Code 3-7-26.3 did not render for our reader and the state's request form was an unreadable PDF, so nothing about the list was confirmed.", "Indiana has no party registration; no page read says so, and the federal voter registration form tells Indiana voters to leave the party box blank."],
    sources: ["https://www.in.gov/sos/elections/", "https://www.in.gov/sos/elections/campaign-finance", "https://iga.in.gov/legislative/2026/bills"],
  },
  KS: {
    stateCode: "KS",
    campaignFinance: { agency: "Kansas Public Disclosure Commission", url: "https://kpdc.kansas.gov/campaign-finance/view-submitted-forms-and-reports/" },
    bills: "https://www.kslegislature.gov/b2025_26/measures/",
    ethics: { agency: "Kansas Public Disclosure Commission", url: null, reason: "No public search of statements of substantial interest was confirmed on the commission's site." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The statute lets any person make a written request to the county election officer for a copy of the registration books, except on an election day." },
      uses: "The statute names no permitted or forbidden uses; it only requires Social Security and license numbers to be removed.",
      partyOnList: null,
      voteHistory: null,
      phone: null,
      cost: "Not more than actual cost, set by the county election officer",
      url: "https://www.ksrevisor.gov/statutes/chapters/ch25/025_023_0020.html", authority: "K.S.A. 25-2320",
      confidence: "official",
    },
    gaps: ["The statute covers requests to county election officers. The Secretary of State's statewide list page refused automated reading.", "The commission was renamed the Kansas Public Disclosure Commission."],
    sources: ["https://www.kslegislature.gov/b2025_26/measures/", "https://www.ksrevisor.gov/statutes/chapters/ch25/025_023_0020.html"],
  },
  KY: {
    stateCode: "KY",
    campaignFinance: { agency: "Kentucky Registry of Election Finance", url: "https://secure.kentucky.gov/kref/publicsearch/CandidateSearch" },
    bills: "https://legislature.ky.gov/Legislation/Pages/default.aspx",
    ethics: { agency: "Kentucky Legislative Ethics Commission", url: null, reason: "No public search of legislators' financial disclosure statements was confirmed." },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "Qualified candidates, political parties, and committees for or against a ballot question may request lists; the State Board of Elections may also approve others at its discretion." },
      uses: "Commercial use is forbidden; scholarly, journalistic, political (fund raising included) and government use do not count as commercial, and surveys are not named.",
      partyOnList: true,
      voteHistory: true,
      phone: null,
      cost: "Priced by precinct from a $40 minimum; paper lists are $10 a precinct",
      url: "https://elect.ky.gov/Candidates/Pages/Request-Voter-Registration-Data.aspx", authority: "KRS 117.025(3); 31 KAR 3:010",
      confidence: "official",
    },
    gaps: ["The board prices lists by precinct and prints no single statewide price.", "No page read says whether phone numbers are on the list.", "A public search of legislators' financial disclosure statements was not found."],
    sources: ["https://secure.kentucky.gov/kref/publicsearch/CandidateSearch", "https://legislature.ky.gov/Legislation/Pages/default.aspx", "https://elect.ky.gov/Candidates/Pages/Request-Voter-Registration-Data.aspx", "https://elect.ky.gov/Candidates/Documents/SBE%2084%20%20Request%20for%20Voter%20Registration%20Data%2010.2025.pdf", "https://elect.ky.gov/Candidates/Documents/Request%20for%20Voter%20Registration%20Data%20Pricing%20and%20Report%20Formatting.pdf", "https://apps.legislature.ky.gov/law/kar/titles/031/003/010/"],
  },
  LA: {
    stateCode: "LA",
    campaignFinance: { agency: "Louisiana Ethics Administration Program", url: "https://ethics.la.gov/CampaignFinanceSearch/" },
    bills: "https://legis.la.gov/legis/BillSearch.aspx",
    ethics: { agency: "Louisiana Ethics Administration Program", url: null, reason: "No public search of legislators' personal financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "restricted_other", text: "A person needs the consent of the Secretary of State or the registrar before getting a list of registered voters, and pays the actual cost the Secretary of State sets." },
      uses: null,
      partyOnList: null,
      voteHistory: null,
      phone: null,
      cost: null,
      url: "https://legis.la.gov/legis/Law.aspx?d=81501", authority: "La. R.S. 18:175(C)",
      confidence: "official",
    },
    gaps: ["The Secretary of State's price sheet and purchase page did not load for our reader, so the price, fields and any use limits were not read.", "A search engine's summary of the Secretary of State's sheet gave one cent a name for text lists plus a $5 order fee; that was not read directly."],
    sources: ["https://ethics.la.gov/CampaignFinanceSearch/", "https://legis.la.gov/legis/BillSearch.aspx", "https://legis.la.gov/legis/Law.aspx?d=81501"],
  },
  MA: {
    stateCode: "MA",
    campaignFinance: { agency: "Massachusetts Office of Campaign and Political Finance", url: "https://www.ocpf.us/Reports/SearchItems" },
    bills: "https://malegislature.gov/Bills/Search",
    ethics: { agency: "Massachusetts State Ethics Commission", url: null, reason: "No public search of legislators' statements of financial interests was confirmed." },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "The Secretary of the Commonwealth limits the statewide voter file to statewide campaigns and political parties that sign a licensing agreement; state law names state party committees, statewide candidate committees and state ballot question committees." },
      uses: null,
      partyOnList: true, partyNote: "Massachusetts voters enroll in a party or stay unenrolled.",
      voteHistory: null,
      phone: null,
      cost: "A fair and reasonable cost no higher than the cost of preparing the file",
      url: "https://www.sec.state.ma.us/divisions/elections/voting-information/access-to-voter-information.htm", authority: "M.G.L. c. 51, § 47C",
      confidence: "secondary",
    },
    gaps: ["The Secretary's access page and the statute page did not load as text, so the rules come from a search engine's summary of them, not a page we read.", "The state's fee for the statewide file, its permitted uses and its fields were not found."],
    sources: ["https://www.ocpf.us/Reports/SearchItems", "https://malegislature.gov/Bills/Search"],
  },
  MD: {
    stateCode: "MD",
    campaignFinance: { agency: "Maryland State Board of Elections, campaign finance database", url: "https://campaignfinance.maryland.gov/" },
    bills: "https://mgaleg.maryland.gov/mgawebsite/Search/Legislation",
    ethics: { agency: "Maryland State Ethics Commission", url: "https://ethics.maryland.gov/boards-commissions/financial-disclosure/" },
    voterList: {
      whoMayGet: { kind: "voters_or_residents_of_state", text: "The State Board of Elections says it may sell the list to qualified voters; applicants sign under penalty of perjury." },
      uses: "Only for the electoral process (registering voters, forming a party, running for office, petitions, elections, campaign finance); commercial solicitation and investigating voters' behavior in a specific election are forbidden, and surveys are not named.",
      partyOnList: true,
      voteHistory: true,
      phone: null,
      cost: "$125 for each statewide list",
      url: "https://elections.maryland.gov/voter_registration/data.html", authority: "Md. Code, Election Law § 3-506; COMAR 33.03.02",
      confidence: "official",
    },
    gaps: ["A 2023 Board proposal would drop the voter-only rule after a court decision; the current page still says qualified voters.", "No page read says whether phone numbers are on the list. The ethics link is the commission's financial disclosure page; whether it holds a search was not confirmed."],
    sources: ["https://campaignfinance.maryland.gov/", "https://mgaleg.maryland.gov/mgawebsite/Search/Legislation", "https://ethics.maryland.gov/boards-commissions/financial-disclosure/", "https://elections.maryland.gov/voter_registration/data.html", "https://elections.maryland.gov/voter_registration/documents/VR_List_Request_Form.pdf"],
  },
  ME: {
    stateCode: "ME",
    campaignFinance: { agency: "Maine Commission on Governmental Ethics and Election Practices", url: "https://mainecampaignfinance.com/" },
    bills: "https://legislature.maine.gov/legis/bills/",
    ethics: { agency: "Maine Commission on Governmental Ethics and Election Practices", url: null, reason: "No public search of legislators' statements of sources of income was confirmed." },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "A political party, a person or group running get-out-the-vote work or other activity directly related to a campaign, or a sitting elected or appointed official may buy the list; any person may buy a voter file to check compliance with voting-rights, election and registration laws." },
      uses: "Buyers may not sell the data or use it for anything not directly related to party, campaign or get-out-the-vote work; commercial use is not allowed, and surveys are not named.",
      partyOnList: true, partyNote: "The list shows each voter's enrollment status; Maine voters may be unenrolled.",
      voteHistory: true,
      phone: false,
      cost: "$2,200 for 900,001 or more records (fee is set by record count)",
      url: "https://legislature.maine.gov/statutes/21-A/title21-Asec196-A.html", authority: "21-A M.R.S. § 196-A",
      confidence: "official",
    },
    gaps: ["The statute lists the fields buyers receive and phone numbers are not among them.", "The bill search address is the legislature's published page; no public search of legislators' financial statements was confirmed."],
    sources: ["https://legislature.maine.gov/legis/bills/", "https://legislature.maine.gov/statutes/21-A/title21-Asec196-A.html"],
  },
  MI: {
    stateCode: "MI",
    campaignFinance: { agency: "Michigan Department of State, campaign finance committee search", url: "https://www.michigan.gov/sos/elections/disclosure/cfr/committee-search/intro/welcome-to-the-michigan-campaign-finance-searchable-database" },
    bills: "https://www.legislature.mi.gov/",
    ethics: { agency: "Michigan Department of State", url: null, reason: "A state page lists a personal financial disclosure search, but its address and coverage were not confirmed." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null, partyNote: "Michigan voters do not register by party; they pick a party ballot at each primary.",
      voteHistory: null, phone: null, cost: null,
      url: "https://www.michigan.gov/sos/elections/admin-info/qvf", authority: "MCL 168.509gg",
      confidence: "secondary",
    },
    gaps: ["The state's Qualified Voter File page loaded but no price, buyer rule or field list appeared in its text.", "A 2025 state letter says the file is obtained through a Freedom of Information Act request on a data request form, with some data exempt; we did not read the form or the statute.", "Who may buy the file, its permitted uses, its fee and whether it carries vote history and phone numbers are not confirmed."],
    sources: ["https://www.michigan.gov/sos/elections/admin-info/qvf", "https://www.michigan.gov/sos/elections/disclosure/cfr/committee-search/intro/welcome-to-the-michigan-campaign-finance-searchable-database"],
  },
  MN: {
    stateCode: "MN",
    campaignFinance: { agency: "Minnesota Campaign Finance and Public Disclosure Board", url: "https://cfb.mn.gov/reports-and-data/viewers/" },
    bills: "https://www.revisor.mn.gov/bills/",
    ethics: { agency: "Minnesota Campaign Finance and Public Disclosure Board", url: null, reason: "No public search of legislators' economic interest statements was confirmed." },
    voterList: {
      whoMayGet: { kind: "voters_or_residents_of_state", text: "A state page, as summarized by a search result we could not open, says the data is open to registered Minnesota voters who state in writing that they will use it only for elections, political activities or law enforcement." },
      uses: "Only for elections, political activities or law enforcement; recipients may not post the data online in a searchable form or sell, lend or pass it on, but may combine it with other data for election or political use, and surveys are not named.",
      partyOnList: false, partyNote: "Minnesota has no party registration; the statute's list fields leave out party, and a separate state list records which party ballot a voter took in a presidential primary.",
      voteHistory: true,
      phone: true,
      cost: null,
      url: "https://www.sos.mn.gov/election-administration-campaigns/campaigning/registered-voter-list-requests/", authority: "Minn. Stat. § 201.091, subd. 4",
      confidence: "secondary",
    },
    gaps: ["The Secretary of State's request page blocked automated reading, so the buyer rule comes from a search engine's summary of it, and the price and form were not read.", "The statute says the public information list holds name, address, year of birth, voting history and phone number if the voter gave one.", "The ethics search was not found; legislators' economic interest statements were not confirmed online."],
    sources: ["https://www.revisor.mn.gov/statutes/cite/201.091", "https://www.revisor.mn.gov/bills/", "https://cfb.mn.gov/reports-and-data/viewers/"],
  },
  MO: {
    stateCode: "MO",
    campaignFinance: { agency: "Missouri Ethics Commission", url: "https://mec.mo.gov/MEC/Campaign_Finance/CFSearch.aspx" },
    bills: "https://www.house.mo.gov/billsummary.aspx",
    ethics: { agency: "Missouri Ethics Commission, personal financial disclosure search", url: "https://mec.mo.gov/MEC/PFD/PFD_Search.aspx" },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "The 2022 statute text says that in even-numbered years election authorities supply the voter list to candidates and party committees on request; other users are not named." },
      uses: "A county form says the data may not be used for commercial purposes; the statute text we saw states no other use limits.",
      partyOnList: null, partyNote: "Since 2023 a Missouri voter may name a party when registering.",
      voteHistory: null, phone: null,
      cost: "A charge set under Missouri's open records law; a county form quotes $15 for a USB copy",
      url: "https://revisor.mo.gov/main/OneSection.aspx?section=115.157", authority: "RSMo § 115.157",
      confidence: "secondary",
    },
    gaps: ["The statute page did not load as text, so the buyer rule comes from a search engine's summary, and we did not find a state price for a statewide list.", "Whether the Secretary of State or each election authority sells the statewide list was not confirmed.", "The fields on the list, including vote history, party and phone, were not confirmed."],
    sources: ["https://mec.mo.gov/MEC/PFD/PFD_Search.aspx"],
  },
  MS: {
    stateCode: "MS",
    campaignFinance: { agency: "Mississippi Secretary of State, campaign finance portal", url: "https://cfportal.sos.ms.gov/online/portal/cf/page/cf-search/Portal.aspx" },
    bills: "https://billstatus.ls.state.ms.us/",
    ethics: { agency: "Mississippi Ethics Commission", url: null, reason: "No public search of statements of economic interest was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "A search engine's summary of the Secretary of State's rules says any person may request a redacted statewide file as a public record." },
      uses: "The summary says the data may not be used to send solicitations for money, services or anything of value; campaign and survey use are not named.",
      partyOnList: false, partyNote: "The federal registration form instructions say Mississippi does not have party registration.",
      voteHistory: true,
      phone: null,
      cost: "$1,000 for a statewide list, per a summary of the Secretary of State's fee rule; the state also lists a free weekly file for people who sign up",
      url: "https://www.sos.ms.gov/content/documents/pol_res/PRR%20Form.pdf", authority: "Miss. Code Ann. § 23-15-165",
      confidence: "secondary",
    },
    gaps: ["The statute and fee rule did not load as text, so the buyer rule, the use limit and the price come from a search engine's summary, not a page we read.", "The state's weekly file program exists, but its page did not load, so who may join it is not confirmed.", "Whether phone numbers are on the file was not found."],
    sources: ["https://billstatus.ls.state.ms.us/"],
  },
  MT: {
    stateCode: "MT",
    campaignFinance: { agency: "Montana Commissioner of Political Practices", url: "https://cers-ext.mt.gov/CampaignTracker/public/search" },
    bills: "https://bills.legmt.gov/",
    ethics: { agency: "Montana Commissioner of Political Practices", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "On request the Secretary of State must furnish available extracts and reports from the statewide voter registration system to any individual." },
      uses: "Noncommercial use only; the statute does not otherwise limit campaign or survey use.",
      partyOnList: false, partyNote: "The federal registration form instructions say Montana does not require party registration.",
      voteHistory: null, phone: null,
      cost: "$1,000 for a single copy of the complete voter file, or $5,000 for a one-year subscription, per a summary of the Secretary of State's page; the statute caps the charge at actual cost",
      url: "https://mca.legmt.gov/bills/mca/title_0130/chapter_0020/part_0010/section_0220/0130-0020-0010-0220.html", authority: "Mont. Code Ann. § 13-2-122",
      confidence: "official",
    },
    gaps: ["The Secretary of State's page blocked automated reading, so the $1,000 and $5,000 prices come from a search engine's summary of it.", "The fields on the extract, including vote history and phone, were not confirmed."],
    sources: ["https://mca.legmt.gov/bills/mca/title_0130/chapter_0020/part_0010/section_0220/0130-0020-0010-0220.html", "https://bills.legmt.gov/"],
  },
  NC: {
    stateCode: "NC",
    campaignFinance: { agency: "North Carolina State Board of Elections, campaign finance reports", url: "https://cf.ncsbe.gov/CFOrgLkup/" },
    bills: "https://www.ncleg.gov/",
    ethics: { agency: "North Carolina State Ethics Commission", url: null, reason: "No public search of legislators' statements of economic interest was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The State Board posts the statewide voter registration files for anyone to download, and no request is needed." },
      uses: null,
      partyOnList: true,
      voteHistory: true,
      phone: null,
      cost: "Free",
      url: "https://www.ncsbe.gov/results-data/voter-registration-data", authority: null,
      confidence: "official",
    },
    gaps: ["The State Board's page states no limits on use, so permitted and forbidden uses are not stated there.", "Vote history is a separate downloadable file that links to the registration file; it is not part of the registration file.", "The page leaves out birth date, Social Security number and driver's license number; it does not say whether phone numbers are in the file.", "The ethics search was not found."],
    sources: ["https://www.ncsbe.gov/results-data/voter-registration-data", "https://cf.ncsbe.gov/CFOrgLkup/"],
  },
  ND: {
    stateCode: "ND",
    campaignFinance: { agency: "North Dakota Secretary of State, campaign finance search", url: "https://cf.sos.nd.gov/search/" },
    bills: "https://ndlegis.gov/assembly",
    ethics: { agency: "North Dakota Secretary of State", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "A 2026 compliance guide, read through a search engine's summary, says the central voter file lists go to candidates, political parties and political committees; a 2025 bill to open them to any person was not confirmed as law." },
      uses: "Recipients may not sell the list or use it for a purpose unrelated to elections, per the same summary.",
      partyOnList: false, partyNote: "North Dakota has no voter registration at all, so the central voter file carries no party.",
      voteHistory: null, phone: null,
      cost: null,
      url: "https://ndlegis.gov/cencode/t16-1c02.html", authority: "N.D.C.C. § 16.1-02-15",
      confidence: "secondary",
    },
    gaps: ["The statute page did not load the section text, so the buyer rule and the use limit come from a search engine's summary.", "The price was not confirmed: sources say $40 per county in a campaign manual and a $50 processing fee in older bill text.", "Whether the 2025 bill (HB 1616) that would open the lists to anyone passed was not confirmed.", "Vote history and phone fields were not confirmed."],
    sources: ["https://ndlegis.gov/cencode/t16-1c02.html", "https://cf.sos.nd.gov/search/", "https://ndlegis.gov/assembly"],
  },
  NE: {
    stateCode: "NE",
    campaignFinance: { agency: "Nebraska Accountability and Disclosure Commission", url: "https://nadc.nebraska.gov/" },
    bills: "https://nebraskalegislature.gov/bills/",
    ethics: { agency: "Nebraska Accountability and Disclosure Commission", url: null, reason: "No public search of legislators' statements of financial interest was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The statute has the Secretary of State make a list of registered voters available; the buyer gives a name, address, phone, email, the reason and signs an oath." },
      uses: "Solely for elections, political activities, voter registration, law enforcement or jury selection; commercial use and posting online are forbidden, and surveys are not named.",
      partyOnList: true,
      voteHistory: true,
      phone: true,
      cost: "$500, per a summary of the Secretary of State's page; the statute caps the price at three cents a name",
      url: "https://sos.nebraska.gov/sites/default/files/doc/elections/voter-file-affidavit.pdf", authority: "Neb. Rev. Stat. § 32-330",
      confidence: "official",
    },
    gaps: ["The $500 price comes from a search engine's summary of the Secretary of State's page, not a page we read.", "The Secretary of State's form is dated by the state; whether an affidavit is renewed each year comes from the same summary.", "The ethics search was not found."],
    sources: ["https://nebraskalegislature.gov/laws/statutes.php?statute=32-330", "https://sos.nebraska.gov/sites/default/files/doc/elections/voter-file-affidavit.pdf", "https://nebraskalegislature.gov/bills/"],
  },
  NH: {
    stateCode: "NH",
    campaignFinance: { agency: "New Hampshire Secretary of State, campaign finance system", url: "https://cfs.sos.nh.gov/" },
    bills: "https://gc.nh.gov/bill_status/",
    ethics: { agency: "New Hampshire Secretary of State", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "The Secretary of State gives the statewide list on request to a political party or political committee, and to a candidate for county, state or federal office for the candidate's district." },
      uses: "Commercial use is a crime; campaign use is the purpose of the sale, and survey use is not named.",
      partyOnList: true,
      voteHistory: true,
      phone: false,
      cost: "$25 plus $0.50 per thousand names over 2,500, plus shipping and the towns' fees",
      url: "https://gc.nh.gov/rsa/html/LXIII/654/654-31.htm", authority: "RSA 654:31, IV and VI",
      confidence: "official",
    },
    gaps: ["The statute lists name, addresses, town, party and two years of voting history; it names no phone number, so phone is false.", "Anyone else may only view the statewide data in person at the state archives center; copies of a town's checklist come from that town.", "The ethics search was not found."],
    sources: ["https://gc.nh.gov/rsa/html/LXIII/654/654-31.htm"],
  },
  NJ: {
    stateCode: "NJ",
    campaignFinance: { agency: "New Jersey Election Law Enforcement Commission", url: "https://www.elec.nj.gov/" },
    bills: "https://www.njleg.state.nj.us/bill-search",
    ethics: { agency: "New Jersey State Ethics Commission", url: null, reason: "No public search of legislators' financial disclosure statements was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: true,
      voteHistory: null, phone: null, cost: null,
      url: "https://law.justia.com/codes/new-jersey/title-19/section-19-31-18-1", authority: "N.J.S.A. 19:31-18.1",
      confidence: "secondary",
    },
    gaps: ["No state page on a statewide list request was found; the statute as summarized sends county lists through county clerks and the commissioner of registration.", "Who may buy a statewide list, its uses, price and fields were not confirmed; a 2017 news report said the file holds address, party and voting history.", "The campaign finance address is the commission's home page, not a search page."],
    sources: ["https://www.elec.nj.gov/", "https://www.njleg.state.nj.us/bill-search"],
  },
  NM: {
    stateCode: "NM",
    campaignFinance: { agency: "New Mexico Secretary of State, campaign finance information system", url: "https://www.cfis.state.nm.us/" },
    bills: "https://www.nmlegis.gov/Legislation/Legislation_List",
    ethics: { agency: "New Mexico Secretary of State", url: null, reason: "No public search of legislators' financial disclosure statements was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The Secretary of State says voter data may be purchased, and every buyer signs an authorization form." },
      uses: "A search engine's summary of the authorization form says buyers swear not to use the data for commercial or unlawful purposes; campaign and survey use are not named on the state page.",
      partyOnList: true,
      voteHistory: true,
      phone: true, 
      cost: "$4.00 per 1,000 records with voting history, plus a $15 setup fee, with a $600 maximum per request",
      url: "https://www.sos.nm.gov/voting-and-elections/data-and-maps/", authority: "NMSA § 1-4-5.5; 1.10.35.10 NMAC",
      confidence: "official",
    },
    gaps: ["Phone numbers are on the file only with the voter's consent.", "The authorization form was not read; its use limit comes from a search engine's summary.", "The ethics search was not found."],
    sources: ["https://www.sos.nm.gov/voting-and-elections/data-and-maps/", "https://www.cfis.state.nm.us/", "https://www.nmlegis.gov/Legislation/Legislation_List"],
  },
  NV: {
    stateCode: "NV",
    campaignFinance: { agency: "Nevada Secretary of State, campaign finance search", url: "https://www.nvsos.gov/SOSCandidateServices/AnonymousAccess/CEFDSearchUU/Search.aspx" },
    bills: "https://www.leg.state.nv.us/App/NELIS/REL/83rd2025/",
    ethics: { agency: "Nevada Secretary of State", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: "A search engine's summary of the Secretary of State's request form says the requester may not use the data for purposes unrelated to an election or sell it; surveys are not named.",
      partyOnList: true,
      voteHistory: null, phone: null, cost: null,
      url: "https://www.leg.state.nv.us/NRS/NRS-293.html", authority: "NRS 293.440",
      confidence: "secondary",
    },
    gaps: ["Pages from the Secretary of State and the statute did not load as text, so the use limit comes from a search engine's summary and the statute's current buyer rule, price and fields were not read.", "The state's request form was last revised in 2018 per the same summary.", "The statewide price, vote history and phone fields were not confirmed.", "The statute address is the legislature's chapter page and was not read for this entry."],
    sources: ["https://www.nvsos.gov/SOSCandidateServices/AnonymousAccess/CEFDSearchUU/Search.aspx", "https://www.leg.state.nv.us/App/NELIS/REL/83rd2025/"],
  },
  NY: {
    stateCode: "NY",
    campaignFinance: { agency: "New York State Board of Elections, campaign finance public reporting", url: "https://publicreporting.elections.ny.gov/" },
    bills: "https://www.nysenate.gov/search/legislation",
    ethics: { agency: "New York Commission on Ethics and Lobbying in Government", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "restricted_other", text: "The State Board's records page says a request for voter registration data must state that it serves an elections purpose; it names no other test." },
      uses: "Use for a non-election purpose is barred and is a misdemeanor; campaign use fits an elections purpose per the Board's wording, and survey use is not named.",
      partyOnList: true,
      voteHistory: null, phone: null, cost: null,
      url: "https://elections.ny.gov/node/86", authority: "N.Y. Election Law § 3-103(5)",
      confidence: "secondary",
    },
    gaps: ["No page on this list was read; the rules above come from search engine summaries of the Board's pages and statute.", "The state's price for the statewide file was not found; a third-party summary lists only a 25 cent per paper page rate.", "Whether the Board sells the statewide file to campaigns, and which fields it holds, were not confirmed."],
    sources: [],
  },
  OH: {
    stateCode: "OH",
    campaignFinance: { agency: "Ohio Secretary of State, campaign finance disclosure", url: "https://www6.ohiosos.gov/ords/f?p=CFDISCLOSURE:73" },
    bills: "https://www.legislature.ohio.gov/legislation/search",
    ethics: { agency: "Ohio Ethics Commission", url: null, reason: "No public search of legislators' financial disclosure statements was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null, partyNote: "Ohio voters have no party registration; a voter's party is set by the primary ballot they take.",
      voteHistory: null, phone: null, cost: null,
      url: "https://codes.ohio.gov/ohio-revised-code/section-3503.15", authority: "Ohio Rev. Code § 3503.15",
      confidence: "secondary",
    },
    gaps: ["No Secretary of State page on buying or downloading the statewide file was read; the statute names only governmental uses for confidential data and sends the rest to rules we did not find.", "Who may get the file, its uses, its price and its fields, including vote history and phone, were not confirmed."],
    sources: ["https://codes.ohio.gov/ohio-revised-code/section-3503.15"],
  },
  OK: {
    stateCode: "OK",
    campaignFinance: { agency: "Oklahoma Ethics Commission, campaign finance search", url: "https://guardian.ok.gov/" },
    bills: "https://www.oklegislature.gov/BasicSearchForm.aspx",
    ethics: { agency: "Oklahoma Ethics Commission", url: null, reason: "No public search of legislators' personal financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "voters_or_residents_of_state", text: "Since November 1, 2025, the full list goes to Oklahoma residents who are U.S. citizens, official representatives of recognized parties, candidates and their representatives, and others state law allows." },
      uses: "The state's request form says commercial marketing use is unlawful; campaign use is allowed for the listed requesters, and survey use is not stated.",
      partyOnList: null,
      voteHistory: null,
      phone: false,
      cost: "Free, per the State Election Board's request form as summarized in search results",
      url: "https://oklahoma.gov/elections/candidates/voter-registration-list.html", authority: "26 O.S. § 7-103.2",
      confidence: "official",
    },
    gaps: ["The state page says phone numbers and emails are not part of a voter's record and are not available.", "The free price comes from a search engine's summary of the request form, not a page we read.", "The page does not list the file's fields, so party and vote history are not confirmed.", "The ethics search was not found."],
    sources: ["https://oklahoma.gov/elections/candidates/voter-registration-list.html", "https://guardian.ok.gov/"],
  },
  OR: {
    stateCode: "OR",
    campaignFinance: { agency: "Oregon Secretary of State, ORESTAR campaign finance search", url: "https://secure.sos.state.or.us/orestar/gotoPublicHomePage.do" },
    bills: "https://olis.oregonlegislature.gov/liz/",
    ethics: { agency: "Oregon Government Ethics Commission", url: null, reason: "No public search of legislators' statements of economic interest was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "Any person may get an electronic copy of a statewide or smaller voter list from the Secretary of State's Elections Division." },
      uses: "A search engine's summary of the state rule and form says commercial use is forbidden and the requester agrees to that; campaign and survey use are not named.",
      partyOnList: null,
      voteHistory: null, phone: null,
      cost: "$500 for a statewide list; $25 setup plus 2.5 cents per 100 records for a smaller list",
      url: "https://sos.oregon.gov/elections/Pages/request-for-voter-list.aspx", authority: "ORS 247.945; OAR 165-002-0020",
      confidence: "official",
    },
    gaps: ["The use limit comes from a search engine's summary of the rule and the request form, which we did not read.", "The state page does not list the file's fields, so party, vote history and phone are not confirmed."],
    sources: ["https://sos.oregon.gov/elections/Pages/request-for-voter-list.aspx", "https://olis.oregonlegislature.gov/liz/"],
  },
  PA: {
    stateCode: "PA",
    campaignFinance: { agency: "Pennsylvania Department of State, campaign finance reporting", url: "https://www.campaignfinanceonline.pa.gov/" },
    bills: "https://www.palegis.us/legislation/bills",
    ethics: { agency: "Pennsylvania State Ethics Commission", url: null, reason: "No public search of statements of financial interests was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The Department of State sells the Full Voter Export online and its purchase page sets no test for buyers." },
      uses: "A 2016 court decision describes the request form as making the buyer affirm the data will not be used for anything unrelated to elections, political activities and law enforcement; the purchase page itself states no limits.",
      partyOnList: true,
      voteHistory: true,
      phone: null,
      cost: "$20",
      url: "https://www.pavoterservices.pa.gov/pages/purchasepafullvoterexport.aspx", authority: "25 Pa.C.S. § 1404",
      confidence: "official",
    },
    gaps: ["The purchase page does not list a phone number among its fields; a search engine's summary says phone is included when the voter gave one.", "The use limit comes from a court decision about the form, not the current form.", "The ethics search was not found."],
    sources: ["https://www.pavoterservices.pa.gov/pages/purchasepafullvoterexport.aspx", "https://www.campaignfinanceonline.pa.gov/", "https://www.palegis.us/legislation/bills"],
  },
  RI: {
    stateCode: "RI",
    campaignFinance: { agency: "Rhode Island Board of Elections, campaign finance", url: "https://www.ricampaignfinance.com/" },
    bills: "https://status.rilegislature.gov/",
    ethics: { agency: "Rhode Island Ethics Commission", url: null, reason: "No public search of legislators' financial statements was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null,
      voteHistory: null, phone: null, cost: null,
      url: "https://elections.ri.gov/faq", authority: null,
      confidence: "secondary",
    },
    gaps: ["No state page on buying the statewide central voter registry was found; the searches returned only city forms and the Board's public records form.", "Who may buy the list, its uses, price and fields were not confirmed.", "A Providence form lists $25 for a city list; that is a city price and does not apply statewide."],
    sources: ["https://www.ricampaignfinance.com/", "https://status.rilegislature.gov/"],
  },
  SC: {
    stateCode: "SC",
    campaignFinance: { agency: "South Carolina Ethics Commission, campaign reports", url: "https://ethicsfiling.sc.gov/public/campaign-reports/" },
    bills: "https://www.scstatehouse.gov/billsearch.php",
    ethics: { agency: "South Carolina Ethics Commission", url: null, reason: "No public search of legislators' statements of economic interests was confirmed." },
    voterList: {
      whoMayGet: { kind: "voters_or_residents_of_state", text: "The Election Commission says a buyer must be a registered South Carolina voter." },
      uses: null,
      partyOnList: false, partyNote: "South Carolina has no party registration; the state's field list for the electronic file leaves out party.",
      voteHistory: true,
      phone: false,
      cost: "From $25 for a small list, up to a $2,500 maximum for the largest lists",
      url: "https://scvotes.gov/resources/sale-of-voter-registration-lists/", authority: "S.C. Code § 7-3-20(D)(13)",
      confidence: "official",
    },
    gaps: ["The Commission's page states no permitted or forbidden uses.", "The file lists voter participation for the past two statewide primaries and general elections; it lists no phone number.", "A 2024 records request shows the Commission turned down a non-resident, and the requester argued federal law overrides the voter-only rule; the outcome was not found.", "The ethics search was not found."],
    sources: ["https://scvotes.gov/resources/sale-of-voter-registration-lists/", "https://ethicsfiling.sc.gov/public/campaign-reports/", "https://www.scstatehouse.gov/billsearch.php"],
  },
  SD: {
    stateCode: "SD",
    campaignFinance: { agency: "South Dakota Secretary of State, campaign finance", url: "https://sdsos.gov/elections-voting/campaign-finance/" },
    bills: "https://sdlegislature.gov/Session/Bills",
    ethics: { agency: "South Dakota Secretary of State", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The Secretary of State's request form takes any buyer's name and contact details and sets no eligibility test." },
      uses: "The file may not be sold, used for a commercial purpose or put online without limits; the law says commercial purpose does not include campaign or political polling activities.",
      partyOnList: null,
      voteHistory: null, phone: null,
      cost: "$225 for an electronic statewide file",
      url: "https://sdsos.gov/elections-voting/upcoming-elections/assets/20251203VoterFileRequestFormFILLABLE.pdf", authority: "SDCL 12-4-39 and 12-4-41; ARSD 5:04:06:07",
      confidence: "official",
    },
    gaps: ["The form does not list the file's fields, so party, vote history and phone are not confirmed.", "The campaign finance address was not read; confirm it before relying on it.", "The ethics search was not found."],
    sources: ["https://sdsos.gov/elections-voting/upcoming-elections/assets/20251203VoterFileRequestFormFILLABLE.pdf", "https://sdlegislature.gov/Session/Bills"],
  },
  TN: {
    stateCode: "TN",
    campaignFinance: { agency: "Tennessee Registry of Election Finance", url: "https://apps.tn.gov/tncamp/public/cesearch.htm" },
    bills: "https://www.capitol.tn.gov/legislation/",
    ethics: { agency: "Tennessee Ethics Commission", url: null, reason: "No public search of legislators' disclosure statements was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "A search engine's summary of the statute says any person who certifies on the state election commission's form that the list is for political purposes only may buy it." },
      uses: "Political purposes only, per the same summary; commercial use is outside that, and surveys are not named.",
      partyOnList: null, partyNote: "Tennessee voters do not register by party.",
      voteHistory: null, phone: null,
      cost: "Set by the Secretary of State, not above the cost of production",
      url: "https://sos.tn.gov/elections/faqs", authority: "Tenn. Code Ann. § 2-2-138",
      confidence: "secondary",
    },
    gaps: ["The statute and the state's form did not load as text, so the buyer rule, use limit and price rule come from a search engine's summary and county pages.", "The state's own price, the fields on the file, vote history and phone were not found."],
    sources: ["https://apps.tn.gov/tncamp/public/cesearch.htm", "https://www.capitol.tn.gov/legislation/"],
  },
  TX: {
    stateCode: "TX",
    campaignFinance: { agency: "Texas Ethics Commission, campaign finance search", url: "https://www.ethics.texas.gov/search/cf/" },
    bills: "https://capitol.texas.gov/",
    ethics: { agency: "Texas Ethics Commission, personal financial statements search", url: "https://www.ethics.texas.gov/search/pfs/" },
    voterList: {
      whoMayGet: { kind: "anyone", text: "A search engine's summary of Election Code § 18.066 says the Secretary of State must give statewide voter list information to any person who asks, within 15 days." },
      uses: "The state's request form carries an affidavit tied to Election Code § 18.067, which bars unlawful use of the list; the wording of that limit was not read.",
      partyOnList: null, partyNote: "Texas voters do not register by party.",
      voteHistory: null, phone: null,
      cost: "A fee that may not exceed the actual cost of reproducing the information",
      url: "https://statutes.capitol.texas.gov/Docs/EL/htm/EL.18.htm", authority: "Tex. Elec. Code §§ 18.066 and 18.067",
      confidence: "secondary",
    },
    gaps: ["The statute pages and the request form did not load as text, so the buyer rule, the fee rule and the affidavit come from search engine summaries.", "The state's current price, the fields on the file, vote history and phone were not found; an older form asked for a $75 deposit."],
    sources: ["https://www.ethics.texas.gov/search/cf/", "https://www.ethics.texas.gov/search/pfs/"],
  },
  UT: {
    stateCode: "UT",
    campaignFinance: { agency: "Utah Lieutenant Governor, campaign finance disclosures", url: "https://disclosures.utah.gov/Search/PublicSearch" },
    bills: "https://le.utah.gov/",
    ethics: { agency: "Utah Lieutenant Governor", url: null, reason: "No public search of legislators' conflict of interest disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "restricted_other", text: "The Lieutenant Governor says a buyer must count as a qualified person under state law or its request form; at-risk voter records go to no one outside government." },
      uses: null,
      partyOnList: true,
      voteHistory: true,
      phone: false,
      cost: "$1,050 for a one-time purchase",
      url: "https://vote.utah.gov/obtain-voter-registration-or-election-data/", authority: "Utah Code § 20A-2-104(4)",
      confidence: "official",
    },
    gaps: ["The state page does not say who counts as a qualified person; the statute text did not load.", "A county form says buyers attest to political use only; the state's own use limits were not read.", "The file lists an age range, not a birth date, and no phone number.", "The ethics search was not found."],
    sources: ["https://vote.utah.gov/obtain-voter-registration-or-election-data/", "https://disclosures.utah.gov/Search/PublicSearch"],
  },
  VA: {
    stateCode: "VA",
    campaignFinance: { agency: "Virginia Department of Elections, campaign finance reports", url: "https://cfreports.elections.virginia.gov/" },
    bills: "https://lis.virginia.gov/bill-search",
    ethics: { agency: "Virginia Conflict of Interest and Ethics Advisory Council", url: null, reason: "No public search of legislators' statements of economic interests was confirmed." },
    voterList: {
      whoMayGet: { kind: "candidates_parties_and_listed_groups", text: "The Department of Elections sells lists to candidates, party committees, registered political action committees, incumbent officeholders, voter-participation nonprofits, tax officials and courts, and to no one else." },
      uses: "Political purposes only for parties and committees, and no posting online as a searchable list; surveys are not named.",
      partyOnList: null, partyNote: "Virginia voters do not register by party.",
      voteHistory: null, phone: null,
      cost: "$33 minimum, then $0.30 per thousand records up to 100,000, $0.20 per thousand to 800,000 and $0.095 per thousand above that",
      url: "https://www.elections.virginia.gov/candidatepac-info/client-services/", authority: "Va. Code § 24.2-405",
      confidence: "official",
    },
    gaps: ["The Department checks that a buyer qualifies before it sends an invoice.", "The fields on the list, including vote history and phone, were not confirmed.", "Section 24.2-444 bars Social Security numbers from lists; its second version takes effect July 1, 2027.", "The ethics search was not found."],
    sources: ["https://law.lis.virginia.gov/vacode/title24.2/section24.2-405/", "https://www.elections.virginia.gov/candidatepac-info/client-services/", "https://cfreports.elections.virginia.gov/", "https://lis.virginia.gov/bill-search"],
  },
  VT: {
    stateCode: "VT",
    campaignFinance: { agency: "Vermont Secretary of State, campaign finance system", url: "https://campaignfinance.vermont.gov/" },
    bills: "https://legislature.vermont.gov/bill/search/2026",
    ethics: { agency: "Vermont State Ethics Commission", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "Any person wishing a copy of the statewide checklist swears under penalty of perjury and files the affirmation with the Secretary of State." },
      uses: "The buyer swears not to use it for commercial purposes or to pass it to a foreign government or a federal agency; campaign and survey use are not addressed.",
      partyOnList: false, partyNote: "The federal registration form instructions say Vermont does not require party registration.",
      voteHistory: null,
      phone: false,
      cost: null,
      url: "https://legislature.vermont.gov/statutes/section/17/043/02154", authority: "17 V.S.A. § 2154",
      confidence: "official",
    },
    gaps: ["The statute keeps phone numbers, email, driver's license number and the month and day of birth confidential, so phone is false.", "No price was found; the state's request form did not load.", "Whether the list carries vote history was not confirmed.", "The ethics search was not found."],
    sources: ["https://legislature.vermont.gov/statutes/section/17/043/02154", "https://campaignfinance.vermont.gov/", "https://legislature.vermont.gov/bill/search/2026"],
  },
  WA: {
    stateCode: "WA",
    campaignFinance: { agency: "Washington Public Disclosure Commission", url: "https://www.pdc.wa.gov/political-disclosure-reporting-data" },
    bills: "https://app.leg.wa.gov/billsummary",
    ethics: { agency: "Washington Public Disclosure Commission", url: null, reason: "The commission's financial affairs search address answered 404 in our check, so no working search address was confirmed." },
    voterList: {
      whoMayGet: { kind: "anyone", text: "The county auditor or Secretary of State must promptly furnish current lists of registered voters at actual reproduction cost to any person who asks." },
      uses: "The list may not be used to mail or deliver advertisements, offers or solicitations for money or services, but may be used for any political purpose, which the statute defines to include supporting or opposing a candidate or measure; survey use is not named.",
      partyOnList: null, partyNote: "Washington voters do not register by party.",
      voteHistory: null, phone: null,
      cost: "Actual reproduction cost",
      url: "https://app.leg.wa.gov/RCW/default.aspx?cite=29A.08.720", authority: "RCW 29A.08.720",
      confidence: "official",
    },
    gaps: ["No state price for the statewide file was found; the Secretary of State's public records page says it is not now charging for records but reserves the right to.", "The fields on the file, including vote history and phone, were not confirmed.", "The statute says a requester signs an agreement to its terms."],
    sources: ["https://app.leg.wa.gov/RCW/default.aspx?cite=29A.08.720", "https://www.pdc.wa.gov/political-disclosure-reporting-data", "https://app.leg.wa.gov/billsummary"],
  },
  WI: {
    stateCode: "WI",
    campaignFinance: { agency: "Wisconsin Ethics Commission, campaign finance information system", url: "https://campaignfinance.wi.gov/" },
    bills: "https://docs.legis.wisconsin.gov/",
    ethics: { agency: "Wisconsin Ethics Commission", url: null, reason: "No public search of legislators' statements of economic interests was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: null,
      partyOnList: null, partyNote: "Wisconsin voters do not register by party.",
      voteHistory: null, phone: null,
      cost: "$25 plus $5 per 1,000 voter records, per a search engine's summary of the Elections Commission's rule",
      url: "https://docs.legis.wisconsin.gov/document/administrativecode/EL%203.50", authority: "Wis. Stat. § 6.36(6); Wis. Admin. Code EL 3.50",
      confidence: "secondary",
    },
    gaps: ["The Elections Commission's records page blocked automated reading, so the price comes from a search engine's summary of it.", "Who may buy the list, its uses, its fields, vote history and phone were not confirmed.", "A 2023 bill to change the fee was vetoed, per its folder name; the current rule was not read."],
    sources: ["https://campaignfinance.wi.gov/", "https://docs.legis.wisconsin.gov/"],
  },
  WV: {
    stateCode: "WV",
    campaignFinance: { agency: "West Virginia Secretary of State, campaign finance reports", url: "https://cfrs.wvsos.gov/" },
    bills: "https://www.wvlegislature.gov/Bill_Status/bill_status.cfm",
    ethics: { agency: "West Virginia Ethics Commission", url: null, reason: "No public search of legislators' financial disclosure statements was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: "The state's voter data request form says West Virginia law bars selling or using the list for commercial or charitable solicitations or advertising, per a search engine's summary of it; campaign and survey use are not named.",
      partyOnList: true,
      voteHistory: true,
      phone: null,
      cost: "$500 for the statewide voter registration list, or $1,000 for an election cycle subscription, per a search engine's summary of the fee code",
      url: "https://code.wvlegislature.gov/59-1-2B/", authority: "W. Va. Code § 3-2-30 and § 59-1-2b",
      confidence: "secondary",
    },
    gaps: ["The fee code and the request form were seen only through search engine summaries.", "Who may buy the statewide list was not confirmed; the text of the section that limits lists did not come through.", "The master voter history list is sold separately for $500, per the same summary; whether phone numbers are on the list was not found."],
    sources: ["https://www.wvlegislature.gov/Bill_Status/bill_status.cfm"],
  },
  WY: {
    stateCode: "WY",
    campaignFinance: { agency: "Wyoming Secretary of State, campaign finance", url: "https://www.wycampaignfinance.gov/" },
    bills: "https://www.wyoleg.gov/Legislation",
    ethics: { agency: "Wyoming Secretary of State", url: null, reason: "No public search of legislators' financial disclosures was confirmed." },
    voterList: {
      whoMayGet: null,
      uses: "The Secretary of State's request form, per a search engine's summary, says the data may be used only for political purposes and not for commercial use.",
      partyOnList: true,
      voteHistory: null, phone: null, cost: null,
      url: "https://sos.wyo.gov/Forms/Elections/General/VoterProductOrderForm.pdf", authority: "W.S. 22-2-113",
      confidence: "secondary",
    },
    gaps: ["The state's order form refused our connection, so the use limit comes from a search engine's summary of it.", "Who may order the data, its price, its fields, vote history and phone were not confirmed.", "A county form lists county prices only; those do not apply statewide."],
    sources: ["https://www.wycampaignfinance.gov/", "https://www.wyoleg.gov/Legislation"],
  },
});

export const STATE_RESEARCH: readonly StateResearch[] = Object.keys(STATE_RESEARCH_BY_CODE).sort().map((code) => STATE_RESEARCH_BY_CODE[code]!);

/** The research for one state, or null for a code that is not one of the 50 states. */
export function stateResearchFor(code: string): StateResearch | null {
  const key = code.trim().toUpperCase();
  return Object.prototype.hasOwnProperty.call(STATE_RESEARCH_BY_CODE, key) && US_STATE_NAMES[key] ? STATE_RESEARCH_BY_CODE[key]! : null;
}

export interface VoterListFact { readonly label: string; readonly text: string }
/** Wording the notes use for something read in a summary and not on the state's page. */
const SECONDHAND = /\bsummar(?:y|ies|ized)\b/i;
/**
 * The rules as a reader should take them: what was read on a state page or in the
 * statute, and apart from it what was only read about. Everything known about a
 * "secondary" state is in the second list.
 */
export function voterListFacts({ whoMayGet, uses, cost, partyOnList, partyNote, voteHistory, phone, confidence }: VoterListRules): { readonly confirmed: readonly VoterListFact[]; readonly unconfirmed: readonly VoterListFact[] } {
  const fields = ([["party", partyOnList], ["past elections voted in", voteHistory], ["phone number", phone]] as const).filter(([, on]) => on !== null);
  const has = fields.filter(([, on]) => on).map(([name]) => name), lacks = fields.filter(([, on]) => !on).map(([name]) => name), words = (names: readonly string[], join: string) => names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} ${join} ${names[names.length - 1]}`;
  const shows = [has.length ? `It shows each voter’s ${words(has, "and")}.` : "", lacks.length ? `It leaves out ${words(lacks, "and")}.` : "", partyNote ?? ""].filter(Boolean).join(" ");
  const facts: VoterListFact[] = ([["Who may get it", whoMayGet?.text], ["What it may be used for", uses], ["What it costs", cost], ["What is on it", shows]] as const).flatMap(([label, text]) => text ? [{ label, text: /[.!?]$/.test(text) ? text : `${text}.` }] : []);
  const secondhand = ({ text }: VoterListFact): boolean => confidence === "secondary" || SECONDHAND.test(text);
  return { confirmed: facts.filter((fact) => !secondhand(fact)), unconfirmed: facts.filter(secondhand) };
}
