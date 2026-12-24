import { describe, expect, it } from "vitest";

import { areaLabel, areaName, coversState, districtCode, largestPlaces, MOST_REGIONS, onlyArea, placesOf, regionCodes, regionLabel, searchAreas, seatsInRegion, seatsSharingVoters } from "./district-areas";
import { seatFacts, type SeatFacts } from "./seat-facts";

const all = seatFacts();
const seat = (label: string): SeatFacts => all.find((row) => row.label === label)!;
const labels = (codes: string[]): string[] => { const shares = seatsInRegion(codes); return all.filter(({ id }) => shares.has(id)).map(({ label }) => label); };

describe("a seat's district", () => {
  it("has a code for each office that is elected by district, and none for a statewide seat", () => {
    expect([districtCode(seat("NY-14")), districtCode(seat("NY Senate 18")), districtCode(seat("MN House 63A"))]).toEqual(["H3614", "U36018", "L2763A"]);
    const senator = all.find(({ chamber }) => chamber === "senate")!;
    expect(districtCode(senator)).toBeNull();
    expect(coversState(senator)).toBe(true);
    expect(coversState(seat("NY-14"))).toBe(false);
  });

  it("is missing only where the Census draws no district", () => {
    const missing = all.filter((row) => !coversState(row) && districtCode(row) === null);
    expect(new Set(missing.map(({ stateCode }) => stateCode))).toEqual(new Set(["ME", "NH"]));
    expect(missing.every((row) => placesOf(row) === null && row.peopleReason !== null)).toBe(true);
  });

  it("lists its counties and places by people, and they add up to the district", () => {
    const places = placesOf(seat("PA-10"))!;
    expect(places.counties.map(({ area }) => area.name)).toEqual(["Dauphin County", "York County", "Cumberland County"]);
    expect(places.counties.reduce((sum, { people }) => sum + people, 0)).toBe(places.people);
    expect(places.communities.reduce((sum, { people }) => sum + people, places.elsewhere)).toBe(places.people);
    expect(places.counties[0]).toMatchObject({ ofArea: 100 });
    expect(places.counties[1]!.ofArea).toBeLessThan(60);
  });

  it("covers the whole state for a statewide seat", () => {
    const places = placesOf(all.find(({ chamber, stateCode }) => chamber === "senate" && stateCode === "WY")!)!;
    expect(places.people).toBe(576_851);
    expect(places.counties).toHaveLength(23);
    expect(places.counties.every(({ ofArea }) => ofArea === 100)).toBe(true);
  });
});

describe("seats in a region", () => {
  it("finds every seat a county votes for and none elsewhere", () => {
    const found = labels(["C36047"]);
    expect(found).toEqual(expect.arrayContaining(["NY-08", "NY Senate 25", "NY House 57"]));
    expect(found.some((label) => !label.startsWith("NY"))).toBe(false);
    expect(found).not.toContain("NY-21");
    expect(all.filter(({ chamber, stateCode }) => stateCode === "NY" && (chamber === "senate" || chamber === "governor")).every(({ id }) => seatsInRegion(["C36047"]).has(id))).toBe(true);
  });

  it("measures the overlap both ways", () => {
    const share = seatsInRegion(["C36047"]).get(seat("NY House 57").id)!;
    expect(share.ofDistrict).toBe(100);
    expect(share.ofRegion).toBeGreaterThan(4);
    expect(share.ofRegion).toBeLessThan(6);
  });

  it("adds places together without counting anybody twice", () => {
    const together = seatsInRegion(["C36047", "P3651000"]).get(seat("NY House 57").id)!, city = seatsInRegion(["P3651000"]).get(seat("NY House 57").id)!;
    expect(together).toEqual(city);
  });

  it("answers the same for the same region after another was asked for", () => {
    const first = seatsInRegion(["C55025"]);
    seatsInRegion(["C36047"]);
    expect(seatsInRegion(["C55025"])).toEqual(first);
  });

  it("pairs each district with the ones for other offices that share its voters, largest first", () => {
    const shared = seatsSharingVoters(seat("NY House 57"));
    expect(shared[0]!.seats[0]!.label).toBe("NY Senate 25");
    expect(shared.every(({ seats }) => seats.every(({ chamber }) => chamber !== "state_house"))).toBe(true);
    expect(shared.map(({ share }) => share.people)).toEqual(shared.map(({ share }) => share.people).sort((left, right) => right - left));
    const back = seatsSharingVoters(shared[0]!.seats[0]!).find(({ seats }) => seats[0]!.label === "NY House 57")!;
    expect(back.share.people).toBe(shared[0]!.share.people);
    expect(seatsSharingVoters(all.find(({ chamber }) => chamber === "governor")!)).toEqual([]);
  });
});

describe("a state's largest places", () => {
  it("orders them by people and counts the seats their residents vote for", () => {
    const [first, second] = largestPlaces("NY", "community", 2), counties = largestPlaces("NY", "county", 100);
    expect(areaName(first!.area)).toBe("New York");
    expect(first!.ofState).toBeGreaterThan(40);
    expect(first!.seats).toBe(seatsInRegion([first!.area.code]).size - seatFacts().filter((seat) => seat.stateCode === "NY" && coversState(seat)).length);
    expect(second!.area.people).toBeLessThan(first!.area.people);
    expect(counties).toHaveLength(62);
    expect(counties.reduce((sum, { ofState }) => sum + ofState, 0)).toBeCloseTo(100, 5);
  });
  it("has none for a state it does not know", () => { expect(largestPlaces("ZZ", "county", 5)).toEqual([]); });
});

describe("names of places", () => {
  it("finds a place by its everyday name, with or without the state", () => {
    expect(onlyArea("Hennepin County, MN")?.code).toBe("C27053");
    expect(onlyArea("dane county wi")?.code).toBe("C55025");
    expect(searchAreas("brooklyn")[0]).toMatchObject({ code: "C36047" });
    expect(searchAreas("nyc")[0]).toMatchObject({ code: "P3651000" });
    expect(onlyArea("Philadelphia, PA")?.kind).not.toBe("county"); expect(onlyArea("Philadelphia County, PA")?.kind).toBe("county");
    expect(searchAreas("St. Paul, Minnesota")[0]).toMatchObject({ stateCode: "MN", name: "St. Paul" });
    expect(searchAreas("cañon city")[0]).toMatchObject({ stateCode: "CO" });
  });

  it("leaves a name with several meanings to the reader, and finds nothing for nonsense", () => {
    expect(onlyArea("Springfield")).toBeNull();
    expect(searchAreas("Springfield").length).toBeGreaterThan(5);
    expect(searchAreas("qqqqzz")).toEqual([]);
    expect(searchAreas("x")).toEqual([]);
    expect(searchAreas("Springfield, Nowhere")).toEqual([]);
  });

  it("adds the county to a town whose name repeats in its state", () => {
    const town = searchAreas("Derry township, PA").find(({ kind }) => kind === "town")!;
    expect(areaName(town)).toMatch(/\(.+ County\)$/);
    expect(areaLabel(town)).toBe(`${areaName(town)}, PA`);
  });

  it("reads codes from an address, dropping unknown and repeated ones", () => {
    expect(regionCodes("C36047, C36047,C99999,../etc,H3614")).toEqual(["C36047", "H3614"]);
    expect(regionCodes("")).toEqual([]);
    const counties = searchAreas("washington", 40).filter(({ kind }) => kind === "county").map(({ code }) => code);
    expect(counties.length).toBeGreaterThan(MOST_REGIONS);
    expect(regionCodes(counties.join(","))).toHaveLength(MOST_REGIONS);
    expect([regionLabel("C36047"), regionLabel("H3614")]).toEqual(["Kings County (Brooklyn), NY", "NY-14"]);
  });
});
