import { contestedClause } from "./election-years";
import { readHouseScoreV12Projection, type HouseScoreV12Row } from "@/rapid-acquisition/house-score-v12";

import { formatPartisanMargin, type PriorityDriver, type PublicPriorityBrief } from "./house-priority-index";

/**
 * House briefs for the 120th Congress, read from the lock-verified v0.12
 * projection. The shape is the one `housePriorityBriefsV11()` returns, so the
 * public index can move from the 119th layer to this one without UI changes.
 */
const money = (value: number): string => `$${Math.round(value).toLocaleString("en-US")}`;
const points = (value: number | null): string => value === null ? "" : value.toFixed(1);

const lines = (row: HouseScoreV12Row): string => row.linesChanged ? "the lines drawn for the 2026 election" : "lines unchanged since 2024";

function primaryExplanation(row: HouseScoreV12Row): string {
  const share = points(row.primaryFeasibility === null ? null : 100 - row.primaryFeasibility);
  switch (row.primaryEvidenceStatus) {
    case "matched": return row.primaryFeasibility === 0
      ? `${row.officialName} had no opponent on the certified 2026 Democratic primary ballot, so the score is 0.`
      : `${row.officialName} took ${share}% of the vote for named candidates in the first round of the certified 2026 Democratic primary. The score is 100 minus that share.`;
    case "matched_all_party_democrats": return row.primaryFeasibility === 0
      ? `${row.stateCode} puts every party on one primary ballot. ${row.officialName} was the only Democrat on it in 2026, so the score is 0.`
      : `${row.stateCode} puts every party on one primary ballot. ${row.officialName} took ${share}% of the votes cast for Democrats in the certified 2026 primary. The score is 100 minus that share.`;
    default: return "No certified 2026 primary result that names this member is retained. The component is omitted, its weight is left out, and the lower coverage reduces the score.";
  }
}

function drivers(row: HouseScoreV12Row): PriorityDriver[] {
  const margin = formatPartisanMargin(row.presidentialDemocraticMargin2024);
  const cash: PriorityDriver = {
    key: "cash_vulnerability", label: "Cash vulnerability", score: row.cashVulnerability, coverage: row.cashOnHand === null ? 0 : 1, inferred: false,
    explanation: row.cashOnHand === null
      ? "The FEC candidate summary reports no cash on hand for this member, so finance is omitted and the available weights are renormalized."
      : `The FEC candidate summary reports ${money(row.cashOnHand)} cash on hand through ${row.financeCoverageThrough}. The inverse log scale is 100 at $50,000 or less and 0 at $5 million or more.`,
  };
  if (row.route !== "republican_fringe_general") {
    return [
      { key: "blue_baseline", label: "Blue baseline", score: row.blueBaseline, coverage: 1, inferred: false, explanation: `The 2024 presidential result in this district was ${margin}, on ${lines(row)}. The baseline is 0 at a 5-point Democratic margin and 100 at 30 points.` },
      { key: "primary_feasibility", label: "Primary feasibility", score: row.primaryFeasibility, coverage: row.primaryFeasibility === null ? 0 : 1, inferred: false, explanation: primaryExplanation(row) },
      { key: "aipac_support", label: "AIPAC support", score: row.aipacSupport, coverage: row.aipacSupport === null ? 0 : 1, inferred: false, explanation: row.aipacSupport === null ? "The retained AIPAC evidence covers Democrats who served in the 119th House and has no value for this member. Nothing is imputed." : `Retained FEC evidence on AIPAC support for this member scores ${points(row.aipacSupport)}. It was gathered while they served in the 119th House.${row.route === "aipac_supported_blue" ? " It sets this seat's route." : ""}` },
      { key: "incumbent_alignment_gap", label: "Incumbent alignment gap", score: row.alignmentGap, coverage: row.alignmentCoverage, inferred: row.alignmentGap !== null && row.alignmentCoverage < 1, explanation: row.alignmentGap === null ? "The retained voting trackers cover the 119th House and do not grade this member. The component is omitted, so the score says nothing about their politics." : `The voting trackers of the 119th House give this member a ${points(row.alignmentGap)}-point gap from full alignment.` },
      cash,
    ];
  }
  return [
    { key: "general_election_competitiveness", label: "General-election competitiveness", score: row.competitiveness, coverage: 1, inferred: false, explanation: `The 2024 presidential result in this district was ${margin}, on ${lines(row)}. A tied district begins at 100 and each Republican margin point subtracts four points.` },
    { key: "primary_feasibility", label: "Democratic primary", score: null, coverage: 0, inferred: false, explanation: "Not applicable to this Republican-held route; no Democratic-primary value is imputed." },
    { key: "aipac_support", label: "AIPAC support", score: null, coverage: 0, inferred: false, explanation: "Not used in this route; the retained AIPAC evidence covers Democratic House members." },
    { key: "incumbent_alignment_gap", label: "Incumbent alignment", score: null, coverage: 0, inferred: false, explanation: "Not used in this route; the retained voting trackers cover Democratic members." },
    cash,
    ...(row.localContext === null ? [] : [{ key: "local_context", label: "Local context", score: row.localContext, coverage: row.localContextCoverage, inferred: true, explanation: `This at-large district is the whole state, so county turnout, registration, demographics and the 2024 House-versus-presidential comparison apply to it exactly. They score ${points(row.localContext)}, carried from the 119th House model.` }]),
    { key: "state_primary_contestation", label: "State Democratic primary contestation", score: row.stateContestation, coverage: row.stateContestation === null ? 0 : 1, inferred: false, explanation: row.stateContestation === null ? "No retained state-legislative Democratic primary catalog records uncontested contests for this state, so the component is omitted and the available weight is renormalized." : `The retained ${row.stateContestationCycleYear} state-legislative Democratic primaries in this state score ${points(row.stateContestation)} on a scale where a 40% contested share is 100. This is state-level organizing context, not a district measure.` },
  ];
}

const ROUTE_LABEL = { deep_blue: "deep-blue route", aipac_supported_blue: "AIPAC-supported blue route", republican_fringe_general: "Republican-held flip route" } as const;

export function house120PriorityBrief(row: HouseScoreV12Row): PublicPriorityBrief {
  const margin = formatPartisanMargin(row.presidentialDemocraticMargin2024), democratic = row.route !== "republican_fringe_general";
  const partyLabel = row.incumbentParty === "Independent" ? `Independent (caucuses with ${row.caucus === "Democratic" ? "Democrats" : "Republicans"})` : row.incumbentParty;
  const omitted = democratic ? [...(row.primaryFeasibility === null ? ["primary"] : []), ...(row.alignmentGap === null ? ["voting-record"] : []), ...(row.cashOnHand === null ? ["cash"] : [])] : [];
  return {
    rank: 0,
    seatCycleId: row.seatCycleId,
    chamber: "house",
    nextElectionYear: row.nextElectionYear,
    openSeatSignal: null,
    districtLabel: row.districtLabel,
    stateCode: row.stateCode,
    districtCode: row.districtLabel.endsWith("-AL") ? "00" : row.districtLabel.slice(3),
    incumbentName: row.officialName,
    officialHouseName: row.officialName,
    bioguideId: row.bioguideId,
    birthYear: row.birthYear ?? 0,
    incumbentParty: row.caucus,
    ...(row.incumbentParty === "Independent" && { independent: true as const }),
    provisionalTargetScore: row.score,
    baselineTargetScore: row.structuralBaseline ?? row.competitiveness ?? row.score,
    formula: row.formula,
    qualifyingRoute: row.route,
    scoreDrivers: drivers(row),
    presidentialDemocraticMargin2024: row.presidentialDemocraticMargin2024,
    incumbentCashOnHand: row.cashOnHand,
    incumbentReceipts: row.receipts,
    incumbentDisbursements: row.disbursements,
    financeCoverageThrough: row.financeCoverageThrough,
    firstHouseServiceDate: row.firstHouseServiceDate,
    cumulativeHouseServiceYears: row.cumulativeHouseServiceYears,
    districtChangeCount: new Set(row.serviceHistory.map((term) => `${term.stateCode}-${term.district}`)).size - 1,
    serviceHistory: row.serviceHistory,
    scoreSummary: `${row.districtLabel} scores ${row.score.toFixed(1)} on the ${ROUTE_LABEL[row.route]} with ${Math.round(row.availableWeight * 100)}% of the component weight available.${omitted.length === 0 ? "" : ` No ${omitted.join(" or ")} evidence is retained for this member.`}`,
    personSummary: `${row.officialName} is the ${partyLabel} member for ${row.districtLabel} in the 120th Congress. The retained roster records ${row.cumulativeHouseServiceYears.toFixed(1)} years of House service through the source cutoff; ${contestedClause("seat", row.nextElectionYear)}.`,
    districtSummary: `${row.districtLabel} recorded a ${margin} presidential margin in 2024 on ${lines(row)}.${row.cashOnHand === null ? " No cash on hand is reported for the member." : ` The member reported ${money(row.cashOnHand)} cash on hand through ${row.financeCoverageThrough}.`}`,
    limitations: democratic
      ? `This is a comparative research index, not a forecast or endorsement.${row.alignmentGap === null ? " This member has no graded voting record yet, so a high score reflects the district, the primary and cash, not a judgment of the member." : ""}`
      : "This is a structural flip screen, not a forecast, endorsement, candidate-quality assessment, or claim that a Democratic challenger is present.",
  };
}

let cache: PublicPriorityBrief[] | undefined;
export function house120PriorityBriefs(): readonly PublicPriorityBrief[] {
  if (!cache) cache = readHouseScoreV12Projection().rows.map(house120PriorityBrief);
  return cache;
}
