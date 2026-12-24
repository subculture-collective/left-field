/**
 * The arithmetic of a campaign plan: votes to win, votes to find, and the
 * conversations, hours and money that takes. Pure functions, shared by the
 * server's first render and the page's inputs.
 *
 * Nothing here predicts a result. Turnout and the target share come from
 * retained results; contact and support rates are starting guesses until a
 * campaign has its own.
 */
export type Race = "primary" | "general";

export const PLAN_FIELDS = ["turnout", "share", "base", "field", "convert", "vote", "doors", "doorAnswer", "calls", "callAnswer", "byDoor", "weeks", "shift", "households", "pieces", "pieceCost", "staff", "staffCost", "months", "other", "gift"] as const;
export type PlanField = (typeof PLAN_FIELDS)[number];
export type PlanValues = Readonly<Record<PlanField, number>>;

export interface FieldRule { readonly label: string; readonly help?: string; readonly unit?: "%" | "$" | "hours"; readonly min: number; readonly max: number; readonly step: number }
const percent = (label: string, help?: string, min = 0): FieldRule => ({ label, help, unit: "%", min, max: 100, step: 0.1 });
export const FIELD_RULES: Readonly<Record<PlanField, FieldRule>> = {
  turnout: { label: "Votes expected in this race", min: 1, max: 40_000_000, step: 1 },
  share: percent("Share of the vote to aim for", undefined, 0.1),
  base: percent("Votes you have before any contact", "People who would vote for you today without hearing from the campaign."),
  field: percent("Votes to find through conversations", "The rest have to come from mail, ads, press, endorsements and friends."),
  convert: percent("Conversations that end with a supporter", "Count only people who were not already with you.", 0.1),
  vote: percent("Supporters who actually vote", undefined, 1),
  doors: { label: "Doors knocked an hour", min: 1, max: 60, step: 1 },
  doorAnswer: percent("Doors that turn into a conversation", undefined, 1),
  calls: { label: "Calls dialed an hour", min: 1, max: 300, step: 1 },
  callAnswer: percent("Calls that turn into a conversation", undefined, 0.5),
  byDoor: percent("Conversations held at the door", "The rest are by phone."),
  weeks: { label: "Weeks of field work", min: 1, max: 104, step: 1 },
  shift: { label: "Hours in a volunteer shift", unit: "hours", min: 0.5, max: 8, step: 0.5 },
  households: { label: "Households to mail", min: 0, max: 20_000_000, step: 1 },
  pieces: { label: "Pieces of mail to each", min: 0, max: 40, step: 1 },
  pieceCost: { label: "Printing and postage for each piece", unit: "$", min: 0, max: 10, step: 0.01 },
  staff: { label: "Paid organizers", min: 0, max: 500, step: 0.5 },
  staffCost: { label: "Monthly cost of one organizer", help: "Pay, payroll tax and health insurance.", unit: "$", min: 0, max: 30_000, step: 50 },
  months: { label: "Months they work", min: 0, max: 24, step: 0.5 },
  other: { label: "Everything else", help: "Office, data, compliance, ads and events.", unit: "$", min: 0, max: 100_000_000, step: 100 },
  gift: { label: "Average donation", unit: "$", min: 1, max: 10_000, step: 1 },
};

/** Starting values that do not depend on the seat. The rates are guesses and the page says so. */
export const STARTING: Readonly<Record<Race, Omit<PlanValues, "turnout" | "share" | "households">>> = {
  primary: { base: 15, field: 60, convert: 30, vote: 75, doors: 15, doorAnswer: 25, calls: 40, callAnswer: 8, byDoor: 75, weeks: 20, shift: 3, pieces: 4, pieceCost: 0.8, staff: 1, staffCost: 5500, months: 5, other: 15000, gift: 45 },
  general: { base: 40, field: 50, convert: 8, vote: 85, doors: 15, doorAnswer: 25, calls: 40, callAnswer: 8, byDoor: 75, weeks: 12, shift: 3, pieces: 4, pieceCost: 0.8, staff: 2, staffCost: 5500, months: 4, other: 25000, gift: 45 },
};
/** Used only to turn expected voters into households to mail. */
export const VOTERS_PER_HOUSEHOLD = 1.6;

export interface Plan {
  readonly votesToWin: number;
  readonly baseVotes: number;
  readonly votesToFind: number;
  /** The part of them that field work has to find. */
  readonly fieldVotes: number;
  readonly supportersToFind: number;
  readonly conversations: number;
  readonly doorConversations: number;
  readonly callConversations: number;
  readonly doorsToKnock: number;
  readonly callsToMake: number;
  readonly hours: number;
  readonly shifts: number;
  readonly shiftsPerWeek: number;
  readonly mailCost: number;
  readonly staffCost: number;
  readonly total: number;
  readonly raisePerWeek: number;
  readonly donations: number;
}

export function planFor(values: PlanValues): Plan {
  const votesToWin = Math.floor((values.turnout * values.share) / 100) + 1, baseVotes = Math.round((values.turnout * values.base) / 100), votesToFind = Math.max(0, votesToWin - baseVotes), fieldVotes = Math.ceil((votesToFind * values.field) / 100);
  const supportersToFind = Math.ceil(fieldVotes / (values.vote / 100)), conversations = Math.ceil(supportersToFind / (values.convert / 100));
  const doorConversations = Math.round((conversations * values.byDoor) / 100), callConversations = conversations - doorConversations;
  const doorsToKnock = Math.ceil(doorConversations / (values.doorAnswer / 100)), callsToMake = Math.ceil(callConversations / (values.callAnswer / 100));
  const hours = Math.ceil(doorsToKnock / values.doors + callsToMake / values.calls), shifts = Math.ceil(hours / values.shift);
  const mailCost = Math.round(values.households * values.pieces * values.pieceCost), staffCost = Math.round(values.staff * values.staffCost * values.months), total = mailCost + staffCost + values.other;
  return { votesToWin, baseVotes, votesToFind, fieldVotes, supportersToFind, conversations, doorConversations, callConversations, doorsToKnock, callsToMake, hours, shifts, shiftsPerWeek: Math.ceil(shifts / values.weeks), mailCost, staffCost, total, raisePerWeek: Math.ceil(total / values.weeks), donations: Math.ceil(total / values.gift) };
}

/** Plain warnings about a plan that cannot be carried out as written. */
export function planWarnings(values: PlanValues, plan: Plan): string[] {
  const warnings: string[] = [];
  if (plan.conversations > values.turnout) warnings.push("This needs more conversations than there are expected voters. Field work cannot close this gap by itself: the campaign has to start with more support, win more of its votes another way, or bring in people who do not usually vote in this election.");
  else if (plan.conversations > values.turnout / 2) warnings.push("This needs a conversation with more than half of the expected voters. Few campaigns reach that many.");
  if (plan.votesToFind <= 0) warnings.push("You start with enough votes to win. Check that figure before you rely on it.");
  return warnings;
}

/** The same plan with turnout and starting support moved, since those two are the least certain. */
export const TURNOUT_STEPS = [-25, 0, 25] as const;
export const BASE_STEPS = [-10, 0, 10] as const;
export function planGrid(values: PlanValues): readonly Readonly<{ turnout: number; cells: readonly Readonly<{ base: number; plan: Plan }>[] }>[] {
  return TURNOUT_STEPS.map((step) => {
    const turnout = Math.max(1, Math.round(values.turnout * (1 + step / 100)));
    return { turnout, cells: BASE_STEPS.map((points) => { const base = Math.min(100, Math.max(0, values.base + points)); return { base, plan: planFor({ ...values, turnout, base }) }; }) };
  });
}

export type PlanOverrides = Readonly<Partial<Record<PlanField, number>>>;
const clamp = (field: PlanField, value: number): number => Math.min(FIELD_RULES[field].max, Math.max(FIELD_RULES[field].min, value));
/** One typed value; undefined when it is not a usable number. */
export function planNumber(field: PlanField, text: string): number | undefined {
  const cleaned = text.replace(/[,$%\s]/g, "");
  return cleaned === "" || !Number.isFinite(Number(cleaned)) ? undefined : clamp(field, Number(cleaned));
}
export function parseOverrides(params: Readonly<Record<string, string | string[] | undefined>>): PlanOverrides {
  const overrides: Partial<Record<PlanField, number>> = {};
  for (const field of PLAN_FIELDS) { const text = params[field], value = typeof text === "string" ? planNumber(field, text) : undefined; if (value !== undefined) overrides[field] = value; }
  return overrides;
}

/** What the retained results suggest for a seat; every number carries where it came from. */
export interface Evidence { readonly value: number; readonly label: string; readonly source: string }
export interface PlanSeat {
  readonly id: string;
  readonly label: string;
  readonly office: string;
  readonly holder: string;
  readonly party: "Democratic" | "Republican" | "Other";
  readonly nextElection: number | null;
  readonly race: Race;
  readonly turnout: Readonly<Record<Race, readonly Evidence[]>>;
  /** Party votes that show up without a campaign, for a general election. */
  readonly generalBase: Evidence | null;
  /** The percent that wins a primary outright, in the states that hold runoffs. */
  readonly runoffShare: number | null;
  /** Candidates who go on from the primary: more than one where every party shares the ballot. */
  readonly advance: number;
  /** Races where the district fills several places together and each voter can choose that many candidates. */
  readonly shared: readonly SharedRace[];
  /** One October ballot for every party decides, so there is no primary and no general election. */
  readonly october?: boolean;
}
/** The line between winning and missing in the last race that filled several places. `year` is null where no such count is retained; the votes are null where nobody missed. */
export interface SharedRace { readonly race: Race; readonly places: number; readonly year: number | null; readonly lastIn: number | null; readonly firstOut: number | null }
const votesText = (value: number): string => new Intl.NumberFormat("en-US").format(value);
export function sharedWords({ race, places, year, lastIn, firstOut }: SharedRace): string {
  const name = race === "general" ? "general election" : "Democratic primary", rule = `This district fills ${places} seats together, and each voter can choose ${places} candidates.`;
  if (year === null) return `${rule} Left Field has no count of a ${name} here, so there is no line to beat yet.`;
  return lastIn !== null && firstOut !== null
    ? `${rule} In the ${year} ${name} the last candidate to win a ${race === "general" ? "seat" : "nomination"} had ${votesText(lastIn)} votes and the first to miss had ${votesText(firstOut)}.`
    : `${rule} Nobody missed out in the ${year} ${name}, so it shows no line to beat.`;
}
/** By number of named candidates in 2026: the share that beat the first candidate to miss out in nine of ten primaries. */
export interface TargetShare {
  /** How many go on: one in a party primary, two in California, Nebraska and Washington. */
  readonly advance: number;
  readonly candidates: number;
  readonly contests: number;
  readonly share: number;
  /** The median share of the last candidate to go on. */
  readonly medianLast: number;
}

const COUNTS = [2, 3, 4, 5, 6] as const;
export const candidateCounts = (seat: PlanSeat | null): readonly number[] => COUNTS.filter((count) => count > (seat?.advance ?? 1));
export const defaultCandidates = (seat: PlanSeat | null): number => candidateCounts(seat)[0]!;
const oneDecimal = (value: number): number => Math.ceil(value * 10) / 10;

/** The share to aim for, and why. */
export function targetShare(race: Race, candidates: number, targets: readonly TargetShare[], seat: PlanSeat | null): Evidence {
  const advance = seat?.advance ?? 1, field = candidates >= 6 ? "six or more" : String(candidates);
  if (race === "general") return { value: 50, label: "Half, plus one vote", source: "Enough to win against one opponent." };
  // With one more candidate than there are places, this share cannot be beaten by everybody else.
  const certain = 100 / (advance + 1), row = targets.find((target) => target.advance === advance && target.candidates === candidates);
  if (candidates <= advance + 1 && advance === 1) return { value: 50, label: "Half, plus one vote", source: "Enough to win against one opponent." };
  if (advance === 1 && seat?.runoffShare === 50) return { value: 50, label: "Half, plus one vote", source: "This state holds a runoff when nobody passes half." };
  if (!row) return { value: oneDecimal(certain), label: `${oneDecimal(certain)}%`, source: `More than this always places a candidate in the top ${advance === 1 ? "spot" : advance}. Left Field has no results for a field like this one.` };
  if (seat?.runoffShare && advance === 1 && seat.runoffShare > row.share) return { value: seat.runoffShare, label: `${seat.runoffShare}%`, source: "Below this share the state can hold a runoff." };
  return advance === 1
    ? { value: row.share, label: `${row.share}%`, source: `In nine of ten Democratic primaries with ${field} candidates in 2026, second place finished below this (${row.contests} primaries). The median winner took ${row.medianLast}%.` }
    : { value: row.share, label: `${row.share}%`, source: `In nine of ten primaries of this kind with ${field} candidates in 2026, the first to miss out finished below this (${row.contests} primaries). The median candidate in place ${advance} took ${row.medianLast}%.` };
}

export function defaultsFor(race: Race, candidates: number, targets: readonly TargetShare[], seat: PlanSeat | null, turnout?: number): PlanValues {
  const votes = turnout ?? seat?.turnout[race][0]?.value ?? 20_000, start = STARTING[race];
  return { ...start, turnout: votes, share: targetShare(race, candidates, targets, seat).value, base: race === "general" && seat?.generalBase ? seat.generalBase.value : start.base, households: Math.round(votes / VOTERS_PER_HOUSEHOLD) };
}
