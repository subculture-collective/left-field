import file from "@/rapid-acquisition/challenger-spending.json";

/**
 * What challengers to sitting House Democrats paid for before the primary, from
 * the payments over $200 in their reports. Campaigns describe each one in their
 * own words and scripts/build-challenger-spending.py sorts the words.
 */
export const SPENDING_KINDS = {
  ads: "Ads, video and communications", mail: "Mail and printing", staff: "Staff", raising: "Raising money", running: "Office, travel, lawyers, software", advice: "General consultants",
  voters: "Canvassing, calls and texts", knowing: "Polls and research", unclear: "Not clear from the report",
} as const;
export type SpendingKind = keyof typeof SPENDING_KINDS;
export const SPENDING_ORDER = Object.keys(SPENDING_KINDS) as readonly SpendingKind[];
export interface Spending { /** The primary or, where there was one, the runoff. */ readonly through: string; readonly total: number; readonly kinds: Readonly<Partial<Record<SpendingKind, number>>>; readonly polls: number; readonly research: number }

interface FileCampaign { readonly year: number; readonly person: string; readonly to: string; readonly total: number; readonly kinds: Spending["kinds"]; readonly polls?: number; readonly research?: number }
const CAMPAIGNS = new Map((file.campaigns as readonly FileCampaign[]).map((one) => [`${one.year} ${one.person}`, one]));
export const SPENDING_READ_ON = file.readOn;
/** Below this much, a few bills would make up the whole campaign, so those are left out. */
export const SPENDING_FLOOR = 50_000;

/** Null for a campaign that paid out too little before the primary, or filed nothing. */
export function spendingOf({ year, person }: { readonly year: number; readonly person: string }): Spending | null {
  const one = CAMPAIGNS.get(`${year} ${person}`);
  return one ? { through: one.to, total: one.total, kinds: one.kinds, polls: one.polls ?? 0, research: one.research ?? 0 } : null;
}

export interface SpendingGroup {
  readonly label: string; readonly campaigns: number; readonly middle: number;
  /** For each kind, its share of a campaign's payments, averaged over the campaigns, and the middle amount. */
  readonly kinds: Readonly<Record<SpendingKind, { readonly share: number; readonly middle: number }>>;
  readonly polled: number; readonly researched: number;
}
