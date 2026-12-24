import { describe, expect, it } from "vitest";

import { AHEAD_OF_HARRIS, costFor, filingDays, leanOf, NEW_LEAD, openCities, parseOffice, seatCase, shortlist, shortlistHref, SHORTLIST_GROUPS, verdictOf, type ShortlistGroup, type ShortlistSeat } from "./area-shortlist";
import { onlyArea, placesOf } from "./district-areas";
import { dsaFor, dsaLocalsIn, dsaSeats } from "./dsa-officeholders";
import { nextHolder } from "./next-holder";
import { seatFacts } from "./seat-facts";
import { specialFor } from "./special-elections";

/** Before any of the 2027 filing days, so the special elections below are still open. */
const NOW = new Date("2026-12-23T18:00:00Z"), of = (place: string, office: "" | "legislature" | "congress" = ""): readonly ShortlistSeat[] => shortlist([onlyArea(place)!.code], office, NOW);
const labels = (rows: readonly ShortlistSeat[], group: ShortlistGroup): string[] => rows.filter((row) => row.group === group).map(({ seat }) => seat.label);
const find = (rows: readonly ShortlistSeat[], label: string): ShortlistSeat => rows.find(({ seat }) => seat.label === label)!;

describe("every seat an area votes for, sorted", () => {
  it("puts close primaries first and says who nearly won", () => {
    const rows = of("Cambridge, MA"), decker = find(rows, "MA House 25th Middlesex");
    expect(labels(rows, "look")).toEqual(["MA House 25th Middlesex", "MA Senate Suffolk and Middlesex"]);
    expect(decker.openings[0]!.text).toBe("Marjorie Decker won the 2026 primary with 53.5%, 561 votes ahead of Evan MacKay.");
    expect(decker.helps.map(({ text }) => text)).toContain("The runner-up was endorsed by Democratic Socialists of America.");
    expect(find(rows, "MA Senate Suffolk and Middlesex").against.map(({ text }) => text)).toContain("Only 8% of the people it covers live in your area.");
  });
  it("counts a new member's primary as close only where it was won by less than ten points", () => {
    const rows = of("Chicago, IL"), ford = find(rows, "IL-07"), miller = find(rows, "IL-02");
    expect(ford).toMatchObject({ group: "look", next: { isNew: true } });
    expect(ford.openings.map(({ text }) => text).join(" ")).toContain("3.2 points ahead");
    expect(miller.group).toBe("leave"); expect(miller.openings).toEqual([]);
    for (const row of rows) for (const { text } of row.openings) { const lead = /([\d.]+) points ahead/.exec(text); if (lead) expect(Number(lead[1]), row.seat.label).toBeLessThan(NEW_LEAD); }
  });
  it("counts only the other Democrats on a ballot every party shared", () => {
    const why = (label: string): string => { const row = seatCase(seatFacts().find((seat) => seat.label === label)!, NOW); return [row.why, ...row.openings, ...row.against].map(({ text }) => text).join(" "); };
    expect(why("WA House 10")).toContain("No other Democrat ran against Dave Paul in 2026.");
    expect(why("AK House 38")).toContain("Nellie Jimmie got 47.5% of the votes for Democrats in the 2026 all-party primary, against one other.");
    expect(why("LA House 100")).toContain("Dana Henry was not on the October 2023 ballot.");
  });
  it("reads Louisiana's October ballot and November runoff by their own names", () => {
    const why = (label: string): string => seatCase(seatFacts().find((seat) => seat.label === label)!, NOW).why.text;
    expect(why("LA House 2")).toBe("Steven Jackson faced another Democrat in the October 2023 election and won with 51.5%.");
    expect(why("LA House 23")).toBe("Shaun Mena faced another Democrat in the November 2023 runoff and won with 57.9%.");
    expect(why("LA House 57")).toBe("Sylvia Taylor got 25.4% of the votes for Democrats on the October 2023 ballot, against 5 others.");
  });
  it("takes a nominee nobody else filed against for one nobody has tested, where the state then holds no primary", () => {
    const seat = (label: string) => seatFacts().find((one) => one.label === label)!, one = (label: string) => seatCase(seat(label), NOW);
    expect(one("VA House 10")).toMatchObject({ group: "untested", why: { text: "Nobody ran against Dan Helmer in the 2025 primary." } });
    expect(one("VA Senate 34").group).toBe("untested");
    // Utah's parties may settle a nomination at a convention, and a delegate elected in 2026 was on nobody's 2025 ballot.
    expect(one("UT Senate 10").group).toBe("unknown"); expect(one("VA House 11").group).toBe("unknown");
  });
  it("never points a group at its own members", () => {
    expect(find(of("Cambridge, MA"), "MA Senate Second Middlesex")).toMatchObject({ group: "defend", next: { name: "Erika Uyterhoeven", isNew: true } });
    expect(find(of("Cambridge, MA"), "MA-07")).toMatchObject({ group: "leave", why: { text: expect.stringContaining("one of the seven House members") } });
    for (const { seat } of dsaSeats()) {
      const one = seatFacts().find(({ id }) => id === seat)!, county = placesOf(one)?.counties[0]?.area.code, row = county && shortlist([county], "", NOW).find((found) => found.seat.id === seat);
      // Nobody defends a seat its holder is leaving, whoever they are.
      if (row && row.openings.every(({ page }) => page !== "Open seats")) expect(["defend", "leave"], one.label).toContain(row.group);
    }
  }, 120_000);
  it("names who serves until the election where a senator or a member leaves for another office", () => {
    const rows = of("Minneapolis, MN"), senate = find(rows, "MN-S1");
    expect(senate).toMatchObject({ group: "look", next: { name: "Kelly Morrison", party: "Democratic", appointed: true } });
    expect(senate.openings[0]!.text).toContain("Voters fill this seat early, on November 2, 2027. Candidates file by June 1, 2027. Amy Klobuchar is leaving");
    expect(find(of("Nashville-Davidson metropolitan government (balance), TN"), "TN-S1")).toMatchObject({ group: "leave", next: { name: null, party: "Republican", appointed: true } });
    expect(find(of("Overland Park, KS"), "KS Senate 8")).toMatchObject({ group: "look", next: { name: "Valerie Jennings", appointed: true } });
  });
  it("says where a safe seat may open, without moving it to another group", () => {
    const mfume = find(shortlist(["C24510"], "congress", NOW), "MD-07"), kaptur = find(shortlist(["C39095"], "congress", NOW), "OH-09");
    expect(mfume).toMatchObject({ group: "leave", why: { page: "Past elections" }, mayOpen: { page: "Seats that may open", text: expect.stringMatching(/^Kweisi Mfume will be 80 on Election Day 2028\. /) } });
    expect(mfume.helps).toContain(mfume.mayOpen);
    // Trump carried Ohio's 9th, so losing its member would put the seat at risk.
    expect(kaptur.mayOpen).toBeNull();
  });
  it("gives nobody two seats", () => {
    const held = new Map<string, string[]>(), twice = new Set(["Robert Garcia", "Mike Johnson"]);
    // A legislator elected to Congress stays on the record of the old seat until its special election, and two pairs of members share a name.
    for (const seat of seatFacts()) { const next = nextHolder(seat); if (next.name && !twice.has(next.name) && !specialFor(seat.id, NOW)) held.set(`${next.name} ${seat.stateCode}`, [...(held.get(`${next.name} ${seat.stateCode}`) ?? []), seat.label]); }
    expect([...held].filter(([, labels]) => labels.length > 1)).toEqual([]);
  });
  it("sets apart what it does not know, and gives every seat a reason", () => {
    for (const code of ["C17031", "C36061", "C06037", "C48201", "C50007", "C31055", "C55025", "C22071", "P1150000", "C02020", "C33011"]) {
      const rows = shortlist([code], "", NOW);
      expect(rows.length, code).toBeGreaterThan(0);
      for (const { seat, why, openings, helps, against, group } of rows) {
        for (const { text, href, page } of [why, ...openings, ...helps, ...against]) {
          expect(text, seat.label).toMatch(/^[\d“"A-Z].*\.$/); expect(text, seat.label).not.toMatch(/undefined|null|NaN|\b0 (?:people|votes ahead)/);
          expect(href, seat.label).toMatch(/^(?:\/|https:\/\/en\.wikipedia\.org\/)/); expect(page).not.toBe("");
        }
        expect(group in SHORTLIST_GROUPS).toBe(true);
        if (group === "look") expect(openings.length, seat.label).toBeGreaterThan(0);
        if (group === "general") expect(leanOf(seat), seat.label).not.toBeNull();
      }
    }
  });
  it("keeps the groups in order and filters by office", () => {
    const rows = of("Chicago, IL"), order = Object.keys(SHORTLIST_GROUPS), congress = of("Chicago, IL", "congress"), legislature = of("Chicago, IL", "legislature");
    expect(rows.map(({ group }) => order.indexOf(group))).toEqual(rows.map(({ group }) => order.indexOf(group)).sort((left, right) => left - right));
    expect(congress.length + legislature.length).toBe(rows.length);
    expect(congress.every(({ seat }) => !seat.chamber.startsWith("state"))).toBe(true);
    expect(find(rows, "IL-09").group).toBe("defend");
  });
  it("mentions a ballot question only where it ran well ahead of Harris", () => {
    for (const { helps } of of("Los Angeles County, CA")) for (const { text } of helps.filter(({ page }) => page === "Ballot questions")) expect(Number(/, (\d+) points more/.exec(text)![1])).toBeGreaterThanOrEqual(AHEAD_OF_HARRIS);
  });
  it("lists filing days once each, soonest first, for the seats still in play", () => {
    const rows = [...of("Cambridge, MA"), ...of("Chicago, IL")], days = filingDays(rows, NOW), dates = days.map(({ entry }) => entry.deadline.date ?? `${entry.year + 1}`);
    expect(dates).toEqual([...dates].sort()); expect(new Set(days.map(({ entry }) => entry.id)).size).toBe(days.length);
    expect(days.flatMap(({ seats }) => seats).map(({ label }) => label)).not.toContain("MA-07");
    expect(openCities(["P2511000"], NOW).map(({ city }) => city)).toEqual(["Cambridge"]);
  });
  it("quotes a cost only where reports have been counted", () => {
    const seat = (label: string) => seatFacts().find((one) => one.label === label)!;
    expect(costFor(seat("MA House 25th Middlesex"), false)!.text).toMatch(/^The middle winner of a contested house primary against a member spent \$\d+,000\.$/);
    expect(costFor(seat("NY House 57"), false)).toBeNull();
    // Where no reports are kept, the votes to win at the price paid in Massachusetts, and it says so.
    expect(costFor(seat("PA House 195"), false, 5389)!.text).toMatch(/^5,389 votes would cost \$\d+,000 to \$\d+,000 at the \$\d+ to \$\d+ a vote that the middle half of winners paid in Massachusetts\. No campaign totals for Pennsylvania are kept here\.$/);
    expect(costFor(seat("MI-07"), false, 100_000)).toBeNull();
    const open = seatFacts().find((one) => one.id === "seat_house_ny_14_current")!;
    expect(costFor(open, true)!.text).toMatch(/^The middle winner of an open primary for a safe House seat had paid out \$1,\d\d0,000 by primary day\.$/); expect(costFor(open, false)).toBeNull();
  });
  it("gives one seat the same answer without an area", () => {
    const one = (label: string) => seatCase(seatFacts().find((seat) => seat.label === label)!, NOW);
    expect(verdictOf(one("MA House 25th Middlesex"))).toBe("Look at this one first"); expect(verdictOf(one("MA-07"))).toBe("Not one to run against"); expect(verdictOf(one("GA-05"))).toBe("Leave it alone for now");
    // A new member the left backed, in a seat Trump carried by a point, is one to help and not one to pass over.
    expect(one("MI-07")).toMatchObject({ group: "defend", ally: true, why: { text: expect.stringMatching(/^William Lawrence is new, and Bernie Sanders, the Congressional Progressive Caucus and \d+ other left groups endorsed them\. Trump carried it by 1\.3 points/) } });
    for (const row of [...of("Cambridge, MA"), ...of("Minneapolis, MN")]) { const alone = seatCase(row.seat, NOW); expect(alone.group, row.seat.label).toBe(row.group); expect(alone.against.map(({ text }) => text).join(" "), row.seat.label).not.toMatch(/your area/); }
  });
  it("keeps its choices in the address", () => {
    expect(shortlistHref([])).toBe("/shortlist"); expect(shortlistHref(["P1714000", "C17031"], "congress")).toBe("/shortlist?area=P1714000,C17031&office=congress");
    expect(parseOffice("congress")).toBe("congress"); expect(parseOffice("mayor")).toBe(""); expect(parseOffice(["congress"])).toBe("");
  });
});

describe("DSA's members and endorsees", () => {
  it("are matched to seats the record gives them", () => {
    expect(dsaSeats().length).toBeGreaterThan(80); expect(new Set(dsaSeats().map(({ seat }) => seat)).size).toBe(dsaSeats().length);
    const seats = new Map(seatFacts().map((seat) => [seat.id, seat])), last = (name: string): string => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ (?:Jr|Sr)\.?$/, "").split(" ").pop()!.toLowerCase();
    for (const { seat, name } of dsaSeats()) { const one = seats.get(seat); expect(one, seat).toBeDefined(); const next = nextHolder(one!).name; if (next) expect(next.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(), one!.label).toContain(last(name)); }
  });
  it("leave out the seats people gave up in 2026", () => {
    expect(dsaFor("seat_state_ma_lower_27th-middlesex_1")).toBeUndefined();
    expect(dsaFor("seat_house_mi_13_current")).toMatchObject({ name: "Donavan McKinney", member: true, endorsed: true });
  });
  it("are found by city and by the county around it", () => {
    expect(dsaLocalsIn(["P2511000"]).map(({ name }) => name)).toEqual(["Ayah Al-Zubi", "Jivan Sobrinho-Wheeler"]);
    expect(dsaLocalsIn(["C25017"]).map(({ name }) => name)).toContain("Zac Bears");
    expect(dsaLocalsIn(["C56021"])).toEqual([]);
  });
});
