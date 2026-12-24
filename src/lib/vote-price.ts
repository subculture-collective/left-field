/** What campaigns for a seat like this one have paid for each vote they got, so a count of votes can be turned into a range of dollars. */
export interface VotePrice { readonly low: number; readonly middle: number; readonly high: number; readonly campaigns: number; readonly who: string }

/** Two figures is all a range this wide can carry. */
export const roughly = (dollars: number): number => { const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(dollars, 1))) - 1); return Math.round(dollars / step) * step; };
export const costOf = (votes: number, { low, high }: Pick<VotePrice, "low" | "high">): readonly [number, number] => [roughly(votes * low), roughly(votes * high)];
