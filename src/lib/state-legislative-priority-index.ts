import { contestedClause } from "./election-years";
import { formatPartisanMargin, type PublicPriorityBrief } from "./house-priority-index";
import { stateLegislativeSeatSummaries, type StateLegislativeSeatSummary } from "./state-legislative-seat-record";

/**
 * State-legislative briefs for the public index, written from the seat
 * records. Only scored seats become briefs; unscored seats keep their reason
 * in the record. `chamber` is
 * "state_house" or "state_senate" (Nebraska's unicameral counts as a senate).
 */
const chamberOf = (seat: StateLegislativeSeatSummary): "state_house" | "state_senate" => seat.chamber === "lower" ? "state_house" : "state_senate";
const chamberLabel = (seat: StateLegislativeSeatSummary): string => seat.stateCode === "DC" ? "Council" : seat.chamber === "lower" ? "state House" : seat.chamber === "unicameral" ? "Legislature" : "state Senate";

/** "a Democrat", "a Republican", or "a Democratic-Farmer-Labor member" for any other party name. */
const partyMember = (party: string): string => party === "Democratic" ? "a Democrat" : party === "Republican" ? "a Republican" : `a ${party} member`;

export function stateLegislativePriorityBrief(seat: StateLegislativeSeatSummary): PublicPriorityBrief {
  const holder = seat.holder.value, next = seat.nextElection.value, general = seat.generalMargin.value, scored = seat.score.value;
  if (!scored || !holder || !next || !general || holder.caucus === "Other") throw new Error(`STATE_LEG_BRIEF_UNSCORED:${seat.seatId}`);
  const margin = formatPartisanMargin(scored.margin), ownRace = scored.marginSource === "own_race";
  const democratic = scored.route === "democratic_incumbent_primary";
  const pct = Math.round(scored.availableWeight * 100);
  const has = (key: string): boolean => scored.components.some((component) => component.key === key && component.value.value !== null);
  const noDemocrat = next.noDemocratFiled ? ` The retained ${next.year} primaries list no Democratic candidate for this seat. A Democrat could still reach the ${next.year} general ballot by winning the primary as a write-in or through a nomination made after it.` : "";
  const mismatch = holder.ranAs ? ` The Open States roster lists ${holder.name} as ${holder.party}, but the ${general.year} returns show this holder on the ${holder.ranAs} line: either a party switch since that election or a roster error.` : "";
  return {
    rank: 0,
    seatCycleId: seat.seatId,
    chamber: chamberOf(seat),
    nextElectionYear: next.year,
    openSeatSignal: null,
    ...(next.noDemocratFiled ? { noDemocratFiled: true } : {}),
    districtLabel: seat.seatLabel,
    stateCode: seat.stateCode,
    districtCode: `${seat.chamber === "lower" ? "H" : "S"}${seat.district}`,
    incumbentName: holder.name,
    officialHouseName: holder.name,
    bioguideId: holder.personId,
    birthYear: 0,
    incumbentParty: holder.caucus,
    provisionalTargetScore: scored.score,
    baselineTargetScore: scored.baseline,
    formula: scored.formula,
    qualifyingRoute: scored.route,
    scoreDrivers: scored.components.map(({ key, label, value, explanation }) => ({ key, label, score: value.value, coverage: value.value === null ? 0 : 1, inferred: false, explanation })),
    presidentialDemocraticMargin2024: scored.margin,
    ...(ownRace ? { marginSource: "own_race" as const } : {}),
    ...(scored.marginMoved ? { marginMoved: true as const } : {}),
    incumbentCashOnHand: null,
    incumbentReceipts: null,
    incumbentDisbursements: null,
    financeCoverageThrough: null,
    firstHouseServiceDate: general.electionDate,
    cumulativeHouseServiceYears: next.termYears,
    districtChangeCount: 0,
    serviceHistory: [{ stateCode: seat.stateCode, district: seat.district, start: general.electionDate, end: String(next.year), currentAtCutoff: true }],
    scoreSummary: democratic
      ? `${seat.seatLabel} scores ${scored.score.toFixed(1)} on the Democratic incumbent route with ${pct}% of the component weight available: the ${ownRace ? "own-race" : "presidential"} ${margin} baseline${has("primary_feasibility") ? " and retained primary evidence" : " alone"}. No state finance or alignment evidence is retained.`
      : `${seat.seatLabel} enters through the Republican-held flip route at ${scored.score.toFixed(1)} with ${pct}% of the component weight available: ${ownRace ? "own-race competitiveness" : "competitiveness in the 2024 presidential vote"}${has("state_primary_contestation") ? " and state-level Democratic primary contestation" : ""}.${noDemocrat}`,
    personSummary: `${holder.name} holds ${seat.stateCode} ${chamberLabel(seat)} district ${seat.district} as ${partyMember(holder.party)}. The Open States roster is the identity source; ${contestedClause("seat", next.year, true)} on a ${next.termYears}-year term.${mismatch}`,
    districtSummary: `${scored.marginStatement}${ownRace ? " The margin here is the seat's own race, not the presidential vote." : " That vote is from 2024: seats contested in 2026 were about 9 to 14 points more Democratic."} State campaign-finance filings are not retained.`,
    limitations: `${ownRace ? "Own-race" : "2024 presidential"} margin and, where retained, primary evidence and state contestation only.${democratic ? "" : " With no state finance or alignment evidence retained, the score ranks Republican-held seats by that margin."}${general.unofficial && ownRace ? " The baseline rests on unofficial returns and will be rebuilt from the certified canvass." : ""} Term lengths are chamber defaults unless the retained returns or state guide give a shorter one, and special elections are not modelled. This is a comparative research index, not a forecast or endorsement.`,
  };
}

let cache: PublicPriorityBrief[] | undefined;
export function stateLegislativePriorityBriefs(): readonly PublicPriorityBrief[] {
  if (!cache) cache = stateLegislativeSeatSummaries().filter((seat) => seat.score.value !== null).map(stateLegislativePriorityBrief);
  return cache;
}
