import { blueBaselineScore, scoreSeat, SEAT_ROUTE_WEIGHTS, type SeatScoreDriver } from "@/lib/seat-score";

import { readFecCandidateSummary } from "./fec-candidate-summary";
import { ALL_PARTY_DEMOCRATS_SOURCE_IDS, readHouseAllPartyDemocrats2026 } from "./house-all-party-democrats-2026";
import type { HolderName } from "./holder-name-match";
import { HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES, readHouseDistrictPresidential2026Lines } from "./house-district-presidential-2026-lines";
import { readPinnedPackage, readRetainedSource, readSourceLock, type SourceLock } from "./intake/source-lock";
import { congressLegislatorsIdFor, readRefreshInputs, REFRESH_INPUTS } from "./refresh-inputs";
import { hash } from "./shared";
import { STATE_LEGISLATIVE_PRIMARY_CONTEXT, type StateLegislativePrimaryContext } from "./state-legislative-primary-context";
import { holderPrimaryShare, type HolderPrimaryShareStatus } from "./state-legislative-score-v01";
import { readStatePrimaryResults2026, STATE_PRIMARY_RESULTS_2026, type StatePrimaryContest } from "./state-primary-results-2026";

/**
 * House score v0.12: the 120th Congress on the lines it was elected on.
 *
 * v0.3 to v0.11 are overlays on a frozen 119th Congress. This model is built
 * from scratch like the Senate's: the Congress Legislators roster and FEC
 * summary named in the refresh pointer, the 2024 presidential margin of each
 * 2026 district, and the seat-score two-route model.
 *
 * - Primary feasibility is the holder's own 2026 Democratic primary, read by
 *   the state-legislative rule: 100 minus the holder's first-round share. In
 *   California's and Washington's top-two primaries the share is taken among
 *   the Democrats on the ballot, whose party the certified files print.
 * - A holder with no primary value loses that component's weight, as with any
 *   other missing component. The blue baseline does not stand in for it at
 *   full coverage, or seats without evidence would rank first.
 * - Alignment and AIPAC evidence describe a person, not a district. They are
 *   carried by Bioguide id for members the 119th House trackers cover and are
 *   missing for everyone else.
 * - The structural baseline is the stronger of the deep-blue route and, where
 *   AIPAC evidence exists, the AIPAC-supported route, as in v0.11.
 * - Exact at-large local context (ND, SD, WY) feeds the Republican route only.
 *
 * The builder refuses a roster that is not the seated 120th Congress.
 */
export const CONGRESS_120 = { number: 120, termEnd: "2029-01-03", nextElectionYear: 2028, maxVacancies: 10 } as const;
const AIPAC_WEIGHTS = { aipac: 0.6, blue: 0.25, feasibility: 0.15 } as const;

export type HouseV12Route = "deep_blue" | "aipac_supported_blue" | "republican_fringe_general";
export interface HouseScoreV12Row {
  readonly seatCycleId: string;
  readonly districtLabel: string;
  readonly stateCode: string;
  readonly bioguideId: string;
  readonly officialName: string;
  readonly birthYear: number | null;
  readonly incumbentParty: "Democratic" | "Republican" | "Independent";
  readonly caucus: "Democratic" | "Republican";
  readonly termStart: string;
  readonly termEnd: string;
  readonly nextElectionYear: number;
  readonly firstHouseServiceDate: string;
  readonly cumulativeHouseServiceYears: number;
  readonly serviceHistory: readonly Readonly<{ stateCode: string; district: number; start: string; end: string; currentAtCutoff: boolean }>[];
  readonly presidentialDemocraticMargin2024: number;
  readonly linesChanged: boolean;
  readonly fecCandidateId: string | null;
  readonly cashOnHand: number | null;
  readonly receipts: number | null;
  readonly disbursements: number | null;
  readonly financeCoverageThrough: string | null;
  /** Null for a Republican-caucus seat, whose route does not use it. `matched_all_party_democrats`: the share of the Democrats' votes on a top-two ballot. */
  readonly primaryEvidenceStatus: HolderPrimaryShareStatus | "matched_all_party_democrats" | "no_retained_primary" | null;
  readonly primaryEvidenceContestId: string | null;
  readonly primaryFeasibility: number | null;
  readonly aipacSupport: number | null;
  readonly alignmentGap: number | null;
  readonly alignmentCoverage: number;
  readonly localContext: number | null;
  readonly localContextCoverage: number;
  readonly stateContestation: number | null;
  readonly stateContestationCycleYear: number | null;
  readonly route: HouseV12Route;
  readonly score: number;
  readonly blueBaseline: number | null;
  readonly competitiveness: number | null;
  readonly structuralBaseline: number | null;
  readonly cashVulnerability: number | null;
  readonly availableWeight: number;
  readonly coverageMultiplier: number;
  readonly drivers: readonly SeatScoreDriver[];
  readonly formula: string;
  readonly rowSha256: string;
}

export interface HouseScoreV12Projection {
  readonly schema: "house-score-v12-projection-v1";
  readonly version: 1;
  readonly methodology: Readonly<{
    status: "active";
    congress: 120;
    routes: "seat-score two-route model with the v0.11 AIPAC-supported structural route";
    baselineInput: "2024_presidential_margin_on_the_2026_lines";
    primaryFeasibility: "holder_2026_democratic_primary_first_round_share";
    memberEvidence: "119th_house_trackers_and_aipac_evidence_carried_by_bioguide_id";
    localContext: "exact_at_large_republican_route_only";
    winnerInference: false;
  }>;
  readonly parents: readonly Readonly<{ id: string; packageSha256: string | null }>[];
  readonly sourceIds: readonly string[];
  readonly vacantDistricts: readonly string[];
  readonly rows: readonly HouseScoreV12Row[];
  readonly summary: Readonly<{ districts: 435; seats: number; vacancies: number; democraticCaucus: number; republicanCaucus: number; linesChanged: number; cashValues: number; primaryFeasibilityValues: number; alignmentValues: number; aipacValues: number; stateContestationValues: number; democraticMaxScore: number; republicanMaxScore: number }>;
  readonly rowSetSha256: string;
  readonly packageSha256: string;
}

const MEMBER_EVIDENCE_ID = "dsa-target-priority-briefs-20260807-v1";
const AT_LARGE_CONTEXT_ID = "house-score-v07-active-projection-v1";
export const HOUSE_SCORE_V12 = {
  id: "house-score-v12-projection-v1",
  path: "data/metadata/house-score-v12-projection-v1.json",
  url: "urn:dsa-seats:house-score-v12-projection:v1",
  staticParentIds: [HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES.id, STATE_PRIMARY_RESULTS_2026.id, ...ALL_PARTY_DEMOCRATS_SOURCE_IDS, STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, MEMBER_EVIDENCE_ID, AT_LARGE_CONTEXT_ID, REFRESH_INPUTS.id],
  parentIds: (root: string, lock: SourceLock): string[] => { const inputs = readRefreshInputs(root, lock); return [congressLegislatorsIdFor(inputs), ...HOUSE_SCORE_V12.staticParentIds, inputs.fecCandidateSummaryId]; },
} as const;

export type Legislator = Readonly<{
  id?: { bioguide?: string; fec?: readonly string[] };
  name?: { official_full?: string; first?: string; last?: string; nickname?: string };
  bio?: { birthday?: string };
  terms?: readonly Readonly<{ type?: string; state?: string; district?: number; party?: string; caucus?: string; start?: string; end?: string }>[];
}>;

const NON_VOTING = new Set(["AS", "DC", "GU", "MP", "PR", "VI"]);
const fail = (code: string): never => { throw new Error(`HOUSE_V12_${code}`); };
const one = (value: number): number => Math.round(value * 10) / 10;
const days = (start: string, end: string): number => (Date.parse(end) - Date.parse(start)) / 86_400_000;

/** Voting House members of a roster; throws unless every one of them sits in the 120th Congress. */
export function houseMembers120(roster: readonly Legislator[]): readonly Legislator[] {
  const members = roster.filter((person) => { const term = person.terms?.at(-1); return term?.type === "rep" && !NON_VOTING.has(term.state ?? ""); });
  const earlier = members.filter((person) => person.terms!.at(-1)!.end !== CONGRESS_120.termEnd).length;
  if (members.length === 0 || earlier > 0) fail(`ROSTER_NOT_SEATED:${earlier}_OF_${members.length}_TERMS_DO_NOT_END_${CONGRESS_120.termEnd}`);
  return members;
}

type MemberEvidence = Readonly<{ aipacSupport: number | null; alignmentGap: number | null; alignmentCoverage: number }>;
function memberEvidence(root: string, lock: SourceLock): Map<string, MemberEvidence> {
  const { briefs } = JSON.parse(readRetainedSource(lock, MEMBER_EVIDENCE_ID, root).bytes.toString("utf8")) as { briefs: { bioguideId: string; scoreDrivers: { key: string; score: number | null; coverage: number }[] }[] };
  return new Map(briefs.map((brief) => {
    const driver = (key: string) => brief.scoreDrivers.find((entry) => entry.key === key) ?? fail(`MEMBER_EVIDENCE_INVALID:${brief.bioguideId}:${key}`);
    const alignment = driver("incumbent_alignment_gap");
    return [brief.bioguideId, { aipacSupport: driver("aipac_support").score, alignmentGap: alignment.score, alignmentCoverage: alignment.score === null ? 0 : alignment.coverage }];
  }));
}

type PrimaryEvidence = Readonly<{ status: NonNullable<HouseScoreV12Row["primaryEvidenceStatus"]>; contestId: string | null; primaryFeasibility: number | null }>;
/** The holder's share of their first-round Democratic primary, or of the Democrats on a top-two ballot. */
function primaryEvidence(contests: readonly StatePrimaryContest[], holder: HolderName, democratsOf: (contest: StatePrimaryContest) => StatePrimaryContest | null): PrimaryEvidence {
  const own = holderPrimaryShare(contests, holder);
  if (own === null) return { status: "no_retained_primary", contestId: null, primaryFeasibility: null };
  if (own.status !== "all_party_primary") return own;
  const democrats = democratsOf(contests.find((contest) => contest.contestId === own.contestId)!), share = democrats && holderPrimaryShare([democrats], holder);
  return !share ? own : share.status === "matched" ? { ...share, status: "matched_all_party_democrats" } : share;
}

/** The AIPAC-supported structural route, renormalized when the holder has no primary value. */
const aipacStructural = (aipac: number, blue: number, feasibility: number | null): number =>
  one((AIPAC_WEIGHTS.aipac * aipac + AIPAC_WEIGHTS.blue * blue + AIPAC_WEIGHTS.feasibility * (feasibility ?? 0)) / (AIPAC_WEIGHTS.aipac + AIPAC_WEIGHTS.blue + (feasibility === null ? 0 : AIPAC_WEIGHTS.feasibility)));

/** The seat-score drivers carry the deep-blue weights; the AIPAC-supported route splits the structural weight its own way. */
const aipacDrivers = (drivers: readonly SeatScoreDriver[], aipacSupport: number): SeatScoreDriver[] => {
  const share = (weight: number): number => Math.round(SEAT_ROUTE_WEIGHTS.democratic.structural * weight * 10_000) / 10_000;
  return drivers.flatMap((driver) => driver.key === "blue_baseline" ? [{ ...driver, weight: share(AIPAC_WEIGHTS.blue) }]
    : driver.key === "primary_feasibility" ? [{ ...driver, weight: share(AIPAC_WEIGHTS.feasibility) }, { key: "aipac_support", label: "AIPAC support", score: aipacSupport, weight: share(AIPAC_WEIGHTS.aipac) }] : [driver]);
};

/** `roster` replaces the pinned Congress roster; tests and previews pass one before the 120th Congress is seated. */
export function buildHouseScoreV12Projection(root = process.cwd(), lock: SourceLock = readSourceLock(root), roster?: readonly Legislator[]): HouseScoreV12Projection {
  const inputs = readRefreshInputs(root, lock), cutoff = inputs.snapshotDate;
  const members = houseMembers120(roster ?? JSON.parse(readRetainedSource(lock, congressLegislatorsIdFor(inputs), root).bytes.toString("utf8")) as Legislator[]);
  const lines = readHouseDistrictPresidential2026Lines(root, lock), districts = new Map(lines.rows.map((row) => [row.districtLabel, row]));
  const finance = readFecCandidateSummary(lock, inputs.fecCandidateSummaryId, root);
  const evidence = memberEvidence(root, lock), democratsOf = readHouseAllPartyDemocrats2026(root, lock);
  const context = readPinnedPackage<StateLegislativePrimaryContext>(lock, STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, "dsa-seats:rapid-state-legislative-primary-context-package:v1", root).value;
  const contestation = new Map(context.stateContext.map((row) => [row.state, row]));
  const atLarge = new Map((JSON.parse(readRetainedSource(lock, AT_LARGE_CONTEXT_ID, root).bytes.toString("utf8")) as { rows: { districtLabel: string; localContext: number | null; localContextAvailableWeight: number }[] }).rows.filter((row) => row.localContext !== null).map((row) => [row.districtLabel, row]));
  const primaryResults = readStatePrimaryResults2026(root, lock), primaries = new Map<string, StatePrimaryContest[]>();
  for (const contest of primaryResults.contests) {
    if (contest.office !== "us_house" || contest.special || contest.stage !== "primary") continue;
    const label = `${contest.stateCode}-${/^\d+$/.test(contest.district ?? "") ? contest.district!.padStart(2, "0") : "AL"}`;
    if (!districts.has(label)) fail(`PRIMARY_DISTRICT_UNKNOWN:${contest.contestId}`);
    primaries.set(label, [...(primaries.get(label) ?? []), contest]);
  }

  const rows = members.map((person): HouseScoreV12Row => {
    const term = person.terms!.at(-1)!, bioguideId = person.id?.bioguide ?? fail("BIOGUIDE_MISSING");
    const stateCode = term.state ?? fail(`STATE_MISSING:${bioguideId}`), number = term.district ?? fail(`DISTRICT_MISSING:${bioguideId}`);
    const districtLabel = `${stateCode}-${number === 0 ? "AL" : String(number).padStart(2, "0")}`;
    const district = districts.get(districtLabel) ?? fail(`DISTRICT_UNKNOWN:${districtLabel}`);
    const partyOf = (value: string | undefined) => value === "Democrat" ? "Democratic" as const : value === "Republican" ? "Republican" as const : null;
    const incumbentParty = partyOf(term.party) ?? (term.party === "Independent" ? "Independent" as const : fail(`PARTY_INVALID:${bioguideId}:${term.party}`));
    const caucus = incumbentParty === "Independent" ? partyOf(term.caucus) ?? fail(`CAUCUS_MISSING:${bioguideId}`) : incumbentParty;
    const houseTerms = person.terms!.filter((item) => item.type === "rep" && item.start && item.end && item.state && item.district !== undefined);
    const serviceHistory = houseTerms.map((item) => ({ stateCode: item.state!, district: item.district!, start: item.start!, end: item.end!, currentAtCutoff: item === term }));
    const fec = (person.id?.fec ?? []).filter((id) => id.startsWith("H")).map((id) => finance.get(id)).filter((row) => row !== undefined).sort((left, right) => (right.coverageEndDate ?? "").localeCompare(left.coverageEndDate ?? ""))[0] ?? null;

    const democratic = caucus === "Democratic", margin = district.democraticMarginPercentagePoints;
    const primary = !democratic ? null : primaryEvidence(primaries.get(districtLabel) ?? [], { familyName: person.name?.last ?? "", givenName: person.name?.first ?? "", ...(person.name?.nickname ? { nickname: person.name.nickname } : {}) }, democratsOf);
    const primaryFeasibility = primary?.primaryFeasibility ?? null;
    const member = democratic ? evidence.get(bioguideId) ?? null : null, aipacSupport = member?.aipacSupport ?? null;
    const blue = blueBaselineScore(margin), deepBlue = primaryFeasibility === null ? blue : one(0.7 * blue + 0.3 * primaryFeasibility);
    const aipac = aipacSupport === null ? null : aipacStructural(aipacSupport, blue, primaryFeasibility);
    const onAipacRoute = aipac !== null && aipac > deepBlue;
    const stateRow = democratic ? null : contestation.get(stateCode) ?? null, local = democratic ? null : atLarge.get(districtLabel) ?? null, localContext = local?.localContext ?? null;
    const scored = scoreSeat({ caucus, presidentialDemocraticMargin2024: margin, primaryFeasibility, alignmentGap: member?.alignmentGap ?? null, cashOnHand: fec?.cashOnHandClose ?? null, localContext, stateContestation: stateRow?.contestationScore ?? null, ...(onAipacRoute ? { structuralBaseline: aipac } : {}), structuralCoverage: primaryFeasibility !== null ? 1 : 1 - (onAipacRoute ? AIPAC_WEIGHTS.feasibility : SEAT_ROUTE_WEIGHTS.democratic.structuralFeasibility) });
    const unsigned = {
      seatCycleId: `seat_house_${districtLabel.toLowerCase().replace("-", "_")}_current`,
      districtLabel,
      stateCode,
      bioguideId,
      officialName: person.name?.official_full ?? `${person.name?.first} ${person.name?.last}`,
      birthYear: person.bio?.birthday ? Number(person.bio.birthday.slice(0, 4)) : null,
      incumbentParty,
      caucus,
      termStart: term.start ?? fail(`TERM_INVALID:${bioguideId}`),
      termEnd: term.end!,
      nextElectionYear: CONGRESS_120.nextElectionYear,
      firstHouseServiceDate: serviceHistory.map((item) => item.start).sort()[0]!,
      cumulativeHouseServiceYears: one(serviceHistory.reduce((sum, item) => sum + Math.max(0, days(item.start, item.end < cutoff ? item.end : cutoff)), 0) / 365.2425),
      serviceHistory,
      presidentialDemocraticMargin2024: margin,
      linesChanged: district.linesChanged,
      fecCandidateId: fec?.candidateId ?? null,
      cashOnHand: fec?.cashOnHandClose ?? null,
      receipts: fec?.totalReceipts ?? null,
      disbursements: fec?.totalDisbursements ?? null,
      financeCoverageThrough: fec?.coverageEndDate ?? null,
      primaryEvidenceStatus: primary?.status ?? null,
      primaryEvidenceContestId: primary?.contestId ?? null,
      primaryFeasibility,
      aipacSupport,
      alignmentGap: member?.alignmentGap ?? null,
      alignmentCoverage: member?.alignmentCoverage ?? 0,
      localContext,
      localContextCoverage: local?.localContextAvailableWeight ?? 0,
      stateContestation: stateRow?.contestationScore ?? null,
      stateContestationCycleYear: stateRow?.cycleYear ?? null,
      route: !democratic ? "republican_fringe_general" as const : onAipacRoute ? "aipac_supported_blue" as const : "deep_blue" as const,
      score: scored.score,
      blueBaseline: scored.blueBaseline,
      competitiveness: scored.competitiveness,
      structuralBaseline: scored.structuralBaseline,
      cashVulnerability: scored.cashVulnerability,
      availableWeight: scored.availableWeight,
      coverageMultiplier: scored.coverageMultiplier,
      drivers: onAipacRoute ? aipacDrivers(scored.drivers, aipacSupport!) : scored.drivers,
      formula: scored.formula,
    };
    return { ...unsigned, rowSha256: hash("dsa-seats:house-score-v12-row:v1", unsigned) };
  }).sort((left, right) => left.seatCycleId.localeCompare(right.seatCycleId));

  const seated = new Set(rows.map((row) => row.districtLabel));
  if (seated.size !== rows.length) fail("DISTRICT_HELD_TWICE");
  const vacantDistricts = [...districts.keys()].filter((label) => !seated.has(label));
  if (vacantDistricts.length > CONGRESS_120.maxVacancies) fail(`VACANCIES:${vacantDistricts.length}`);
  const count = (test: (row: HouseScoreV12Row) => boolean): number => rows.filter(test).length;
  const maxScore = (caucus: string): number => Math.max(...rows.filter((row) => row.caucus === caucus).map((row) => row.score));
  const unsigned = {
    schema: "house-score-v12-projection-v1" as const,
    version: 1 as const,
    methodology: {
      status: "active" as const,
      congress: 120 as const,
      routes: "seat-score two-route model with the v0.11 AIPAC-supported structural route" as const,
      baselineInput: "2024_presidential_margin_on_the_2026_lines" as const,
      primaryFeasibility: "holder_2026_democratic_primary_first_round_share" as const,
      memberEvidence: "119th_house_trackers_and_aipac_evidence_carried_by_bioguide_id" as const,
      localContext: "exact_at_large_republican_route_only" as const,
      winnerInference: false as const,
    },
    parents: [
      { id: HOUSE_DISTRICT_PRESIDENTIAL_2026_LINES.id, packageSha256: lines.packageSha256 },
      { id: STATE_PRIMARY_RESULTS_2026.id, packageSha256: primaryResults.packageSha256 },
      { id: STATE_LEGISLATIVE_PRIMARY_CONTEXT.id, packageSha256: context.packageSha256 },
      { id: inputs.fecCandidateSummaryId, packageSha256: null },
    ],
    sourceIds: HOUSE_SCORE_V12.parentIds(root, lock),
    vacantDistricts,
    rows,
    summary: {
      districts: 435 as const,
      seats: rows.length,
      vacancies: vacantDistricts.length,
      democraticCaucus: count((row) => row.caucus === "Democratic"),
      republicanCaucus: count((row) => row.caucus === "Republican"),
      linesChanged: count((row) => row.linesChanged),
      cashValues: count((row) => row.cashOnHand !== null),
      primaryFeasibilityValues: count((row) => row.primaryFeasibility !== null),
      alignmentValues: count((row) => row.alignmentGap !== null),
      aipacValues: count((row) => row.aipacSupport !== null),
      stateContestationValues: count((row) => row.stateContestation !== null),
      democraticMaxScore: maxScore("Democratic"),
      republicanMaxScore: maxScore("Republican"),
    },
    rowSetSha256: hash("dsa-seats:house-score-v12-row-set:v1", rows),
  };
  return { ...unsigned, packageSha256: hash("dsa-seats:house-score-v12-package:v1", unsigned) };
}

export function readHouseScoreV12Projection(root = process.cwd(), lock: SourceLock = readSourceLock(root)): HouseScoreV12Projection {
  const { value } = readPinnedPackage<HouseScoreV12Projection>(lock, HOUSE_SCORE_V12.id, "dsa-seats:house-score-v12-package:v1", root);
  if (value.schema !== "house-score-v12-projection-v1" || value.methodology.status !== "active" || value.rows.length + value.vacantDistricts.length !== 435) fail("PROJECTION_INVALID");
  return value;
}
