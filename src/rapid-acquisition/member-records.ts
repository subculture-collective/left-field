import { XMLParser, XMLValidator } from "fast-xml-parser";

import { readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { readDelimitedTable } from "./intake/table";
import { byteCompare, hash } from "./shared";

/**
 * Each current House member's and senator's public record: the VoteView
 * DW-NOMINATE first dimension, and which of a fixed list of bills they have
 * sponsored or cosponsored in the 118th and 119th Congresses, read from
 * GovInfo's bill status files.
 *
 * "Not signed" is a fact about the listed bills only. It is set when one of an
 * issue's bills was open in a chamber the member served in and they are on none
 * of the issue's bills from that Congress.
 */

export type MemberRecordTopic = "economy" | "labor" | "health" | "housing" | "climate" | "democracy" | "foreign_policy";
export type MemberRecordChamber = "house" | "senate";

export interface MemberRecordIssueDefinition {
  readonly id: string;
  readonly name: string;
  /** What the bills would do, from their CRS summaries or text. */
  readonly summary: string;
  readonly topic: MemberRecordTopic;
  /** `congress:type+number`, for example `119:hr3069`. */
  readonly bills: readonly string[];
  /** Each bill's display title must contain one of these, so a wrong number cannot pass. */
  readonly titles: readonly string[];
  readonly scopeNote?: string;
}

export const MEMBER_RECORD_ISSUES: readonly MemberRecordIssueDefinition[] = [
  { id: "medicare-for-all", name: "Medicare for All", topic: "health", titles: ["Medicare for All Act"], bills: ["119:hr3069", "119:s1506", "118:hr3421", "118:s1655"],
    summary: "Would establish a national health insurance program, run by the Department of Health and Human Services, covering all U.S. residents." },
  { id: "pro-act", name: "PRO Act", topic: "labor", titles: ["Protecting the Right to Organize Act"], bills: ["119:hr20", "119:s852", "118:hr20", "118:s567"],
    summary: "Would expand workers' rights to organize and collectively bargain." },
  { id: "raise-the-wage", name: "Raise the Wage Act", topic: "labor", titles: ["Raise the Wage Act"], bills: ["119:hr2743", "119:s1332", "118:hr4889", "118:s2488"],
    summary: "Would raise the federal minimum wage in steps to $17 an hour over five years, then tie it to the median wage, and phase out lower minimums for tipped, young and disabled workers." },
  { id: "social-security-expansion", name: "Social Security Expansion Act", topic: "economy", titles: ["Social Security Expansion Act"], bills: ["119:hr1700", "119:s770", "118:hr1046", "118:s393"],
    summary: "Would increase Social Security benefits and expand the payroll taxes that pay for them." },
  { id: "public-housing-green-new-deal", name: "Green New Deal for Public Housing", topic: "housing", titles: ["Green New Deal for Public Housing Act"], bills: ["119:hr10063", "119:s5284", "118:hr7782", "118:s4012"],
    summary: "Would fund grants to repair and upgrade public housing, improve its energy efficiency and cut its carbon emissions." },
  { id: "homes-act", name: "Homes Act (social housing)", topic: "housing", titles: ["Homes Act"], bills: ["119:hr11224", "119:s5838", "118:hr9662", "118:s5078"],
    summary: "Would set up an independent entity within the Department of Housing and Urban Development to acquire and maintain distressed property and increase affordable housing." },
  { id: "rent-price-coordination", name: "Ban on algorithmic rent coordination", topic: "housing", titles: ["End Rent Fixing Act", "Preventing the Algorithmic Facilitation of Rental Housing Cartels Act"], bills: ["119:hr6124", "119:s3207", "118:hr8622", "118:s3692"],
    summary: "Would bar owners of rental housing from using services or algorithms that coordinate rents between competitors." },
  { id: "thirty-two-hour-workweek", name: "Thirty-two hour workweek", topic: "labor", titles: ["Thirty-Two Hour Workweek Act"], bills: ["119:hr10323", "119:s5384", "118:hr1332", "118:s3947"],
    summary: "Would shorten the standard federal workweek from 40 to 32 hours over a phase-in period, with overtime pay beyond it." },
  { id: "ultra-millionaire-tax", name: "Ultra-Millionaire Tax Act", topic: "economy", titles: ["Ultra-Millionaire Tax Act"], bills: ["119:hr8085", "119:s4246", "118:hr7749", "118:s4017"],
    summary: "Would tax net worth above $50 million each year at 2 percent, with a higher rate above $1 billion." },
  { id: "excessive-ceo-pay-tax", name: "Tax Excessive CEO Pay Act", topic: "economy", titles: ["Tax Excessive CEO Pay Act"], bills: ["119:hr5298", "119:s2818", "118:hr7041", "118:s3620"],
    summary: "Would raise the corporate income tax rate on companies whose top executive pay is more than 50 times their median worker pay." },
  { id: "child-care-for-working-families", name: "Child Care for Working Families Act", topic: "economy", titles: ["Child Care for Working Families Act"], bills: ["119:hr4418", "119:s2295", "118:hr2976", "118:s1354"],
    summary: "Would create a child care entitlement with copayments on a sliding scale, free for families at or below 85 percent of state median income, and fund universal preschool." },
  { id: "universal-school-meals", name: "Universal school meals", topic: "health", titles: ["Universal School Meals Program Act"], bills: ["119:hr8798", "119:s4518", "118:hr3204", "118:s1568"],
    summary: "Would provide free breakfast and lunch to all school children." },
  { id: "college-for-all", name: "College for All Act", topic: "economy", titles: ["College for All Act"], bills: ["119:hr3543", "119:s1832", "118:hr4117", "118:s1963"],
    summary: "Would eliminate tuition and fees at community colleges for all students and at four-year public colleges for working- and middle-class students." },
  { id: "green-new-deal", name: "Green New Deal resolution", topic: "climate", titles: ["create a Green New Deal"], bills: ["118:hres319", "118:sres173"],
    summary: "A resolution calling for a ten-year national mobilization to cut greenhouse gas emissions, create union jobs and invest in infrastructure." },
  { id: "end-polluter-welfare", name: "End Polluter Welfare Act", topic: "climate", titles: ["End Polluter Welfare Act"], bills: ["119:hr4714", "119:s2444", "118:hr8554", "118:s4406"],
    summary: "Would eliminate a range of federal subsidies for fossil fuel production." },
  { id: "israel-weapons-limits", name: "Limits on weapons transfers to Israel", topic: "foreign_policy", titles: ["limitation on the transfer of defense articles and defense services to Israel"], bills: ["119:hr3565"],
    summary: "Would bar the President from transferring certain bombs, guidance kits and artillery ammunition to Israel unless a law specifies their use and Israel gives written assurances." },
  { id: "supreme-court-ethics", name: "Supreme Court ethics code", topic: "democracy", titles: ["Supreme Court Ethics, Recusal, and Transparency Act"], bills: ["119:hr3513", "119:s1814", "118:hr926", "118:s359"],
    summary: "Would require the Supreme Court to adopt a code of conduct, and set disclosure and recusal rules for the justices." },
  { id: "congressional-stock-ban", name: "Ban on members of Congress trading stocks", topic: "democracy",
    bills: [
      "119:hr253", "119:hr358", "119:hr396", "119:hr1908", "119:hr3182", "119:hr3388", "119:hr3779", "119:hr4890", "119:hr5106", "119:hr6731", "119:hr9222", "119:hr9429", "119:hr10199", "119:hr10450", "119:hr11236",
      "119:s1498", "119:s1879", "119:s2852", "119:s2877", "119:s3201", "119:s3649", "119:s5910", "119:s6058",
      "118:hr345", "118:hr389", "118:hr1138", "118:hr1463", "118:hr1679", "118:hr2678", "118:hr3003", "118:hr6141", "118:hr6842",
      "118:s58", "118:s439", "118:s1171", "118:s2463", "118:s2773", "118:s3555",
    ],
    titles: [
      "Bipartisan Restoring Faith in Government Act", "No Corruption in Government Act", "TRUST in Congress Act", "End Congressional Stock Trading Act",
      "prohibit Members of Congress and their spouses from trading stock", "PELOSI) Act", "STOCK Act 2.0", "ETHICS) Act", "Restore Trust in Congress Act",
      "Restore Trust in Government Act", "Drain the Swamp Act", "Public Service Accountability Act", "Sell Your Stocks or Step Down Act", "REVEAL Act",
      "Stock Trading Act", "Stock Transactions (HONEST) Act", "Restoring Trust in Public Servants Act", "No Stock Act", "Good Government Act",
      "prohibit Members of Congress, the President", "PORTFOLIO Act", "Prohibit Insider Trading Act", "Ban on Congressional Stock Ownership Act",
      "Insider Trading Prevention Act", "Ban Stock Trading for Government Officials Act",
    ],
    summary: "Bills that would stop members of Congress from owning or trading individual stocks, by requiring a sale or a blind trust or by banning purchases and sales.",
    scopeNote: "Counts any one of the listed bills; some are wider ethics packages. Bills that only ban new purchases, cover only some industries or assets, or cover only other officials are not counted." },
  { id: "freedom-to-vote", name: "Freedom to Vote Act", topic: "democracy", titles: ["Freedom to Vote Act"], bills: ["118:hr11", "118:s1", "118:s2344"],
    summary: "Would expand voter registration, early and mail voting, limit voter roll removals, set rules for redistricting and campaign finance, and make Election Day a federal holiday." },
  { id: "disclose-act", name: "DISCLOSE Act", topic: "democracy", titles: ["DISCLOSE Act"], bills: ["119:hr7802", "119:s3991", "118:hr1118", "118:s512"],
    summary: "Would require more disclosure of campaign spending and political advertising, and widen the ban on foreign money in elections." },
];

/** When the retained bill status files were fetched; set it again when re-running the acquisition. */
export const MEMBER_RECORDS_AS_OF = "2026-12-23";

export const CONGRESSES = [
  { congress: 119, start: "2025-01-03", end: "2027-01-03" },
  { congress: 118, start: "2023-01-03", end: "2025-01-03" },
] as const;

const BILL_TYPES = {
  hr: { chamber: "house", prefix: "H.R.", slug: "house-bill" },
  s: { chamber: "senate", prefix: "S.", slug: "senate-bill" },
  hres: { chamber: "house", prefix: "H.Res.", slug: "house-resolution" },
  sres: { chamber: "senate", prefix: "S.Res.", slug: "senate-resolution" },
} as const;
/** Delegates and the resident commissioner do not vote on passage and are not in the seat indexes. */
const NON_VOTING = new Set(["AS", "DC", "GU", "MP", "PR", "VI"]);
const PARTY_CODES: Readonly<Record<string, string>> = { Democrat: "100", Republican: "200", Independent: "328" };

const fail = (code: string): never => { throw new Error(`MEMBER_RECORDS_${code}`); };

export function parseBillRef(ref: string) {
  const match = /^(118|119):(hr|s|hres|sres)([1-9]\d*)$/.exec(ref) ?? fail(`BILL_REF_INVALID:${ref}`);
  const congress = Number(match[1]) as 118 | 119, type = match[2] as keyof typeof BILL_TYPES, number = Number(match[3]);
  return {
    ref, congress, type, number, ...BILL_TYPES[type],
    sourceId: `govinfo-billstatus-${congress}-${type}-${number}`,
    path: `data/source/congress-record/billstatus/BILLSTATUS-${congress}${type}${number}.xml`,
    url: `https://www.govinfo.gov/bulkdata/BILLSTATUS/${congress}/${type}/BILLSTATUS-${congress}${type}${number}.xml`,
    congressUrl: `https://www.congress.gov/bill/${congress}th-congress/${BILL_TYPES[type].slug}/${number}`,
  };
}

export const BILL_REFS: readonly string[] = MEMBER_RECORD_ISSUES.flatMap((issue) => issue.bills);

export const VOTEVIEW_SOURCES = CONGRESSES.map(({ congress }) => ({
  congress,
  id: `voteview-hs${congress}-members`,
  path: `data/source/congress-record/voteview/HS${congress}_members.csv`,
  url: `https://voteview.com/static/data/out/members/HS${congress}_members.csv`,
}));

const PACKAGE_DOMAIN = "dsa-seats:member-records:v1";
export const MEMBER_RECORDS = {
  id: "member-records-v1",
  path: "data/metadata/member-records-v1.json",
  url: "urn:dsa-seats:member-records:v1",
  /** The roster is a further parent; which one is recorded in the package and its lock entry. */
  parentIds: [...VOTEVIEW_SOURCES.map((source) => source.id), ...BILL_REFS.map((ref) => parseBillRef(ref).sourceId)],
} as const;

export interface BillCosponsor {
  readonly bioguideId: string;
  readonly sponsorshipDate: string;
  readonly withdrawnDate: string | null;
}

export interface ParsedBill {
  readonly title: string;
  readonly officialTitle: string;
  readonly introducedDate: string;
  readonly sponsorBioguideId: string;
  readonly cosponsors: readonly BillCosponsor[];
}

type Node = Record<string, unknown>;
const xml = new XMLParser({ parseTagValue: false, ignoreAttributes: true, isArray: (name) => name === "item" });
const items = (node: unknown): Node[] => ((node as { item?: Node[] } | undefined)?.item ?? []);
const text = (value: unknown, where: string): string => typeof value === "string" && value.trim() ? value.trim() : fail(`FIELD_MISSING:${where}`);
const date = (value: unknown, where: string): string => /^\d{4}-\d{2}-\d{2}$/.test(text(value, where)) ? text(value, where) : fail(`DATE_INVALID:${where}`);
const bioguide = (value: unknown, where: string): string => /^[A-Z]\d{6}$/.test(text(value, where)) ? text(value, where) : fail(`BIOGUIDE_INVALID:${where}`);

/** Counts the cosponsor list in the raw file, without the parser, so a dropped element cannot pass. */
function rawActiveCosponsors(source: string, ref: string): number {
  const own = source.replace(/<(amendments|relatedBills)>[\s\S]*?<\/\1>/g, "");
  const blocks = [...own.matchAll(/<cosponsors>([\s\S]*?)<\/cosponsors>/g)];
  if (blocks.length > 1) fail(`COSPONSOR_BLOCKS:${ref}`);
  const block = blocks[0]?.[1] ?? "";
  return (block.match(/<item>/g)?.length ?? 0) - (block.match(/<sponsorshipWithdrawnDate>\s*[^<\s]/g)?.length ?? 0);
}

export function parseBillStatus(source: string, ref: string): ParsedBill {
  const expected = parseBillRef(ref);
  if (XMLValidator.validate(source) !== true) fail(`XML_INVALID:${ref}`);
  const bill = (xml.parse(source) as { billStatus?: { bill?: Node } }).billStatus?.bill ?? fail(`BILL_MISSING:${ref}`);
  if (Number(bill.congress) !== expected.congress || Number(bill.number) !== expected.number || String(bill.type).toLowerCase() !== expected.type) fail(`BILL_IDENTITY:${ref}`);
  // The 118th Congress files carry no link; where a file has one it must agree.
  if (bill.legislationUrl && bill.legislationUrl !== expected.congressUrl) fail(`BILL_URL:${ref}`);
  const titles = items(bill.titles);
  const title = (type: string): string => text(titles.find((item) => item.titleType === type)?.title, `${ref}:${type}`);
  const sponsors = items(bill.sponsors);
  if (sponsors.length !== 1) fail(`SPONSOR_COUNT:${ref}`);
  const sponsorBioguideId = bioguide(sponsors[0]!.bioguideId, ref);
  const cosponsors = items(bill.cosponsors).map((item): BillCosponsor => {
    const bioguideId = bioguide(item.bioguideId, ref);
    return { bioguideId, sponsorshipDate: date(item.sponsorshipDate, `${ref}:${bioguideId}`), withdrawnDate: item.sponsorshipWithdrawnDate ? date(item.sponsorshipWithdrawnDate, `${ref}:${bioguideId}`) : null };
  });
  if (new Set([sponsorBioguideId, ...cosponsors.map((row) => row.bioguideId)]).size !== cosponsors.length + 1) fail(`COSPONSOR_DUPLICATE:${ref}`);
  if (cosponsors.filter((row) => !row.withdrawnDate).length !== rawActiveCosponsors(source, ref)) fail(`COSPONSOR_COUNT:${ref}`);
  return {
    title: title("Display Title"),
    officialTitle: title("Official Title as Introduced"),
    introducedDate: date(bill.introducedDate, ref),
    sponsorBioguideId,
    cosponsors,
  };
}

interface RosterTerm { readonly type: "rep" | "sen"; readonly start: string; readonly end: string; readonly state: string; readonly district?: number; readonly party: string; readonly caucus?: string }
export interface RosterPerson { readonly id: { readonly bioguide: string }; readonly name: { readonly official_full?: string; readonly first: string; readonly last: string }; readonly terms: readonly RosterTerm[] }

export interface MemberRecordBill {
  readonly billId: string;
  readonly congress: 118 | 119;
  readonly chamber: MemberRecordChamber;
  readonly citation: string;
  readonly title: string;
  readonly officialTitle: string;
  readonly url: string;
  readonly introducedDate: string;
  readonly sponsorBioguideId: string;
  /** Cosponsors on the bill now, withdrawals excluded. */
  readonly cosponsorCount: number;
  readonly withdrawnCount: number;
  readonly sourceId: string;
}

export interface MemberRecordIssue {
  readonly id: string;
  readonly name: string;
  readonly summary: string;
  readonly topic: MemberRecordTopic;
  readonly scopeNote: string | null;
  readonly bills: readonly MemberRecordBill[];
}

export interface MemberSignature {
  readonly billId: string;
  readonly role: "sponsor" | "cosponsor" | "withdrawn";
  /** The bill's introduction for its sponsor, otherwise the day the member signed on. */
  readonly date: string;
  readonly withdrawnDate: string | null;
}

export type MemberIssueStanding =
  | { readonly congress: 118 | 119; readonly status: "sponsored"; readonly signatures: readonly MemberSignature[] }
  | { readonly congress: 118 | 119; readonly status: "cosponsored"; readonly date: string; readonly signatures: readonly MemberSignature[] }
  | { readonly congress: 118 | 119; readonly status: "withdrew"; readonly date: string; readonly signatures: readonly MemberSignature[] }
  /** `joinedOn` is set when the member arrived after every one of these bills was introduced. */
  | { readonly congress: 118 | 119; readonly status: "not_signed"; readonly billIds: readonly string[]; readonly joinedOn: string | null }
  | { readonly congress: 118 | 119; readonly status: "no_bill"; readonly reason: "no_bill_in_members_chamber" }
  | { readonly congress: 118 | 119; readonly status: "not_a_member_then"; readonly reason: "did_not_serve_in_this_congress" | "left_before_bill_was_introduced" };

export interface MemberRecordRow {
  readonly bioguideId: string;
  readonly name: string;
  readonly chamber: MemberRecordChamber;
  readonly stateCode: string;
  readonly districtNumber: number | null;
  readonly party: string;
  readonly voting: Readonly<{
    nominateDimension1: number;
    rollCallVotes: number;
    /** The party, or for an independent the party they caucus with. */
    rankGroup: "Democrat" | "Republican";
    /** 1 is the furthest left (lowest score) in the group; ties share a rank. */
    partyRank: number;
    partySize: number;
    sourceId: string;
  }> | null;
  readonly issues: readonly Readonly<{ issueId: string; congresses: readonly MemberIssueStanding[] }>[];
  readonly rowSha256: string;
}

export interface MemberRecords {
  readonly schema: "member-records-v1";
  readonly version: 1;
  readonly asOf: string;
  readonly rosterSourceId: string;
  readonly sourceIds: readonly string[];
  readonly methodology: Readonly<{
    members: "current_voting_members_of_the_roster_delegates_excluded";
    score: "voteview_dw_nominate_first_dimension_119th_congress";
    rank: "ascending_score_within_chamber_and_caucus_party_1_is_furthest_left";
    cosponsorship: "withdrawn_cosponsors_do_not_count";
    /** NOMINATE places votes, not platforms; anything showing the rank has to say so. */
    scoreCaveat: "score_measures_roll_call_patterns_so_members_who_vote_against_their_own_party_from_its_flank_can_appear_near_its_middle";
    notSigned: "a_listed_bill_was_open_in_a_chamber_the_member_served_in_and_they_are_on_none_from_that_congress";
  }>;
  readonly issues: readonly MemberRecordIssue[];
  readonly rows: readonly MemberRecordRow[];
  readonly summary: Readonly<{ members: number; house: number; senate: number; withoutVotingScore: number; issues: number; bills: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

export interface MemberRecordInputs {
  readonly rosterSourceId: string;
  readonly roster: readonly RosterPerson[];
  /** VoteView member files keyed by Congress. */
  readonly voteview: Readonly<Record<118 | 119, string>>;
  /** Bill status XML keyed by bill reference. */
  readonly bills: ReadonlyMap<string, string>;
  readonly issues?: readonly MemberRecordIssueDefinition[];
}

const chamberOf = (term: RosterTerm): MemberRecordChamber => term.type === "rep" ? "house" : "senate";
const latest = (values: readonly string[]): string => [...values].sort(byteCompare).at(-1)!;

function standing(person: RosterPerson, congress: (typeof CONGRESSES)[number], bills: readonly (ParsedBill & { billId: string; chamber: MemberRecordChamber })[]): MemberIssueStanding {
  const id = person.id.bioguide, number = congress.congress;
  const signatures = bills.flatMap((bill): MemberSignature[] => {
    const cosponsor = bill.cosponsors.find((row) => row.bioguideId === id);
    const signature: MemberSignature | null = bill.sponsorBioguideId === id
      ? { billId: bill.billId, role: "sponsor", date: bill.introducedDate, withdrawnDate: null }
      : cosponsor ? { billId: bill.billId, role: cosponsor.withdrawnDate ? "withdrawn" : "cosponsor", date: cosponsor.sponsorshipDate, withdrawnDate: cosponsor.withdrawnDate } : null;
    if (!signature) return [];
    if (!person.terms.some((term) => chamberOf(term) === bill.chamber && term.start <= signature.date && signature.date <= term.end)) fail(`SIGNATURE_OUTSIDE_SERVICE:${id}:${bill.billId}`);
    return [signature];
  });
  if (signatures.some((row) => row.role === "sponsor")) return { congress: number, status: "sponsored", signatures };
  const active = signatures.filter((row) => row.role === "cosponsor");
  if (active.length) return { congress: number, status: "cosponsored", date: active.map((row) => row.date).sort(byteCompare)[0]!, signatures };
  if (signatures.length) return { congress: number, status: "withdrew", date: latest(signatures.map((row) => row.withdrawnDate!)), signatures };

  const served = person.terms.filter((term) => term.start < congress.end && term.end > congress.start);
  if (!served.length) return { congress: number, status: "not_a_member_then", reason: "did_not_serve_in_this_congress" };
  const own = bills.filter((bill) => served.some((term) => chamberOf(term) === bill.chamber));
  if (!own.length) return { congress: number, status: "no_bill", reason: "no_bill_in_members_chamber" };
  const open = own.filter((bill) => served.some((term) => chamberOf(term) === bill.chamber && term.end > bill.introducedDate));
  if (!open.length) return { congress: number, status: "not_a_member_then", reason: "left_before_bill_was_introduced" };
  const joined = served.filter((term) => open.some((bill) => chamberOf(term) === bill.chamber)).map((term) => term.start).sort(byteCompare)[0]!;
  return { congress: number, status: "not_signed", billIds: open.map((bill) => bill.billId), joinedOn: open.every((bill) => joined > bill.introducedDate) ? joined : null };
}

export function buildMemberRecords(inputs: MemberRecordInputs): MemberRecords {
  const definitions = inputs.issues ?? MEMBER_RECORD_ISSUES;
  const voteview = new Map(CONGRESSES.map(({ congress }) => [congress, readDelimitedTable(inputs.voteview[congress]).records()]));
  const known = new Set([...inputs.roster.map((person) => person.id.bioguide), ...[...voteview.values()].flatMap((rows) => rows.map((row) => row.bioguide_id!))]);

  const used = new Set<string>();
  const issues = definitions.map((definition) => {
    if (!definition.bills.length) fail(`ISSUE_WITHOUT_BILL:${definition.id}`);
    const bills = definition.bills.map((ref) => {
      if (used.has(ref)) fail(`BILL_REPEATED:${ref}`);
      used.add(ref);
      const bill = parseBillStatus(inputs.bills.get(ref) ?? fail(`BILL_FILE_MISSING:${ref}`), ref), source = parseBillRef(ref);
      if (!definition.titles.some((title) => bill.title.includes(title))) fail(`BILL_TITLE:${ref}`);
      for (const id of [bill.sponsorBioguideId, ...bill.cosponsors.map((row) => row.bioguideId)]) if (!known.has(id)) fail(`BIOGUIDE_UNKNOWN:${ref}:${id}`);
      return { ...bill, billId: ref, congress: source.congress, chamber: source.chamber as MemberRecordChamber, citation: `${source.prefix} ${source.number}`, url: source.congressUrl, sourceId: source.sourceId };
    });
    return { definition, bills };
  });

  const members = inputs.roster
    .map((person) => ({ person, term: person.terms.at(-1) ?? fail(`ROSTER_TERM_MISSING:${person.id.bioguide}`) }))
    .filter(({ term }) => !(term.type === "rep" && NON_VOTING.has(term.state)))
    .sort((left, right) => byteCompare(left.person.id.bioguide, right.person.id.bioguide));
  if (new Set(members.map(({ person }) => person.id.bioguide)).size !== members.length) fail("MEMBER_DUPLICATE");

  const scores = members.map(({ person, term }) => {
    const rankGroup = term.party === "Independent" ? term.caucus : term.party;
    if (rankGroup !== "Democrat" && rankGroup !== "Republican") return fail(`RANK_GROUP:${person.id.bioguide}`);
    let found = voteview.get(119)!.filter((row) => row.bioguide_id === person.id.bioguide && row.chamber === (term.type === "rep" ? "House" : "Senate"));
    // A member who changed party has one row for each; take the one for the party they hold now.
    if (found.length > 1) found = found.filter((row) => row.party_code === PARTY_CODES[term.party]);
    if (found.length > 1) fail(`VOTEVIEW_AMBIGUOUS:${person.id.bioguide}`);
    const row = found[0];
    if (!row || !row.nominate_dim1) return null;
    const nominateDimension1 = Number(row.nominate_dim1), rollCallVotes = Number(row.nominate_number_of_votes);
    if (!Number.isFinite(nominateDimension1) || Math.abs(nominateDimension1) > 1 || !Number.isSafeInteger(rollCallVotes) || rollCallVotes <= 0) fail(`VOTEVIEW_VALUE:${person.id.bioguide}`);
    return { nominateDimension1, rollCallVotes, rankGroup: rankGroup as "Democrat" | "Republican", group: `${term.type}:${rankGroup}` };
  });

  const rows = members.map(({ person, term }, index): MemberRecordRow => {
    const score = scores[index]!;
    const peers = score ? scores.filter((other) => other?.group === score.group) : [];
    const unsigned = {
      bioguideId: person.id.bioguide,
      name: person.name.official_full ?? `${person.name.first} ${person.name.last}`,
      chamber: chamberOf(term),
      stateCode: term.state,
      districtNumber: term.type === "rep" ? term.district ?? fail(`DISTRICT_MISSING:${person.id.bioguide}`) : null,
      party: term.party,
      voting: score ? {
        nominateDimension1: score.nominateDimension1,
        rollCallVotes: score.rollCallVotes,
        rankGroup: score.rankGroup,
        partyRank: 1 + peers.filter((other) => other!.nominateDimension1 < score.nominateDimension1).length,
        partySize: peers.length,
        sourceId: "voteview-hs119-members",
      } : null,
      issues: issues.map(({ definition, bills }) => ({ issueId: definition.id, congresses: CONGRESSES.map((congress) => standing(person, congress, bills.filter((bill) => bill.congress === congress.congress))) })),
    };
    return { ...unsigned, rowSha256: hash(`${PACKAGE_DOMAIN}:row`, unsigned) };
  });

  const unsigned = {
    schema: "member-records-v1" as const,
    version: 1 as const,
    asOf: MEMBER_RECORDS_AS_OF,
    rosterSourceId: inputs.rosterSourceId,
    sourceIds: [inputs.rosterSourceId, ...MEMBER_RECORDS.parentIds],
    methodology: {
      members: "current_voting_members_of_the_roster_delegates_excluded" as const,
      score: "voteview_dw_nominate_first_dimension_119th_congress" as const,
      rank: "ascending_score_within_chamber_and_caucus_party_1_is_furthest_left" as const,
      cosponsorship: "withdrawn_cosponsors_do_not_count" as const,
      scoreCaveat: "score_measures_roll_call_patterns_so_members_who_vote_against_their_own_party_from_its_flank_can_appear_near_its_middle" as const,
      notSigned: "a_listed_bill_was_open_in_a_chamber_the_member_served_in_and_they_are_on_none_from_that_congress" as const,
    },
    issues: issues.map(({ definition, bills }): MemberRecordIssue => ({
      id: definition.id,
      name: definition.name,
      summary: definition.summary,
      topic: definition.topic,
      scopeNote: definition.scopeNote ?? null,
      bills: bills.map((bill) => ({
        billId: bill.billId, congress: bill.congress, chamber: bill.chamber, citation: bill.citation, title: bill.title, officialTitle: bill.officialTitle, url: bill.url,
        introducedDate: bill.introducedDate, sponsorBioguideId: bill.sponsorBioguideId,
        cosponsorCount: bill.cosponsors.filter((row) => !row.withdrawnDate).length,
        withdrawnCount: bill.cosponsors.filter((row) => row.withdrawnDate).length,
        sourceId: bill.sourceId,
      })),
    })),
    rows,
    summary: {
      members: rows.length,
      house: rows.filter((row) => row.chamber === "house").length,
      senate: rows.filter((row) => row.chamber === "senate").length,
      withoutVotingScore: rows.filter((row) => !row.voting).length,
      issues: issues.length,
      bills: used.size,
    },
    rowSetSha256: hash(`${PACKAGE_DOMAIN}:rows`, rows),
  };
  return { ...unsigned, packageSha256: hash(PACKAGE_DOMAIN, unsigned) };
}

export function memberRecordInputs(rosterSourceId: string, root = process.cwd(), lock: SourceLock = readSourceLock(root)): MemberRecordInputs {
  const read = (id: string): string => readRetainedSource(lock, id, root).bytes.toString("utf8");
  return {
    rosterSourceId,
    roster: JSON.parse(read(rosterSourceId)) as RosterPerson[],
    voteview: { 118: read("voteview-hs118-members"), 119: read("voteview-hs119-members") },
    bills: new Map(BILL_REFS.map((ref) => [ref, read(parseBillRef(ref).sourceId)])),
  };
}

export const readMemberRecords = (root = process.cwd(), lock: SourceLock = readSourceLock(root)): MemberRecords =>
  readPinnedPackage<MemberRecords>(lock, MEMBER_RECORDS.id, PACKAGE_DOMAIN, root).value;

let byBioguide: ReadonlyMap<string, MemberRecordRow> | undefined;
export function memberRecordFor(bioguideId: string): MemberRecordRow | undefined {
  byBioguide ??= new Map(readMemberRecords().rows.map((row) => [row.bioguideId, row]));
  return byBioguide.get(bioguideId);
}
