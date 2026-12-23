import { describe, expect, it } from "vitest";

import { seatFacts } from "./seat-facts";
import { recordsFor } from "./where-to-look";

const seat = (label: string) => seatFacts().find((row) => row.label === label)!;
const urls = (label: string, bioguideId: string | null = null) => { const { money, holder } = recordsFor(seat(label), bioguideId); return { money: money.map(({ url }) => url), holder: holder.map(({ url }) => url) }; };

describe("the public records behind a seat", () => {
  it("opens the race at the FEC and the member at congress.gov", () => {
    expect(urls("NY-07", "V000081")).toEqual({ money: ["https://www.fec.gov/data/elections/house/NY/07/2028/"], holder: ["https://www.congress.gov/member/nydia-velazquez/V000081", "https://disclosures-clerk.house.gov/FinancialDisclosure"] });
    expect(urls("MD-S1", "not an id")).toMatchObject({ money: [expect.stringMatching(/\/senate\/MD\/20\d\d\/$/)], holder: ["https://efdsearch.senate.gov/search/"] });
  });
  it("sends a statewide House seat to the FEC's district 00", () => {
    const single = seatFacts().filter(({ chamber, label }) => chamber === "house" && !/-\d\d$/.test(label));
    expect(single.length).toBeGreaterThan(0);
    for (const row of single) expect(recordsFor(row, null).money[0]!.url).toContain(`/house/${row.stateCode}/00/`);
  });
  it("opens the state's own sites for state seats and no bill search for a governor", () => {
    const house = urls("NY House 57"), governor = urls("NY-Gov");
    expect(house.money).toHaveLength(1);
    expect(house.holder.length).toBeGreaterThan(0);
    expect(governor.money).toEqual(house.money);
    expect(governor.holder).not.toContain(house.holder[0]);
  });
  it("gives every seat an official address and never a blank one", () => {
    for (const row of seatFacts()) for (const { label, url } of Object.values(recordsFor(row, null)).flat()) { expect(label.trim(), row.id).not.toBe(""); expect(new URL(url).protocol, row.id).toMatch(/^https?:$/); }
  });
});
