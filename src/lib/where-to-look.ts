import type { SeatFacts } from "./seat-facts";
import { stateResearchFor } from "./state-research";

/** The public records a person opens to fill in a brief's money and holder sections. */
export interface RecordLink { readonly label: string; readonly url: string }
export interface SeatRecords { readonly money: readonly RecordLink[]; readonly holder: readonly RecordLink[] }

const slug = (name: string): string => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");

export function recordsFor(seat: SeatFacts, bioguideId: string | null): SeatRecords {
  if (seat.chamber === "house" || seat.chamber === "senate") {
    const year = seat.nextElection, race = seat.chamber === "senate" ? `senate/${seat.stateCode}` : `house/${seat.stateCode}/${/-(\d\d)$/.exec(seat.label)?.[1] ?? "00"}`;
    return {
      money: year === null ? [] : [{ label: `Federal Election Commission, ${seat.label} in ${year}`, url: `https://www.fec.gov/data/elections/${race}/${year}/` }],
      holder: [
        ...(bioguideId && /^[A-Z]\d{6}$/.test(bioguideId) ? [{ label: "Bills and votes on congress.gov", url: `https://www.congress.gov/member/${slug(seat.holder)}/${bioguideId}` }] : []),
        seat.chamber === "house" ? { label: "House financial disclosures", url: "https://disclosures-clerk.house.gov/FinancialDisclosure" } : { label: "Senate financial disclosures", url: "https://efdsearch.senate.gov/search/" },
      ],
    };
  }
  const research = stateResearchFor(seat.stateCode);
  if (!research) return { money: [], holder: [] };
  return {
    money: [{ label: research.campaignFinance.agency, url: research.campaignFinance.url }],
    holder: [
      ...(seat.chamber === "governor" ? [] : [{ label: "The legislature’s bills and votes", url: research.bills }]),
      ...(research.ethics.url ? [{ label: `Financial disclosures: ${research.ethics.agency}`, url: research.ethics.url }] : []),
    ],
  };
}
