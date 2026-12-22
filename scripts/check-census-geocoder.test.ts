import { describe, expect, it } from "vitest";
import { CENSUS_BENCHMARK, CENSUS_VINTAGE, type CensusCandidate } from "@/address/census-geocoder";
import { checkCensusGeocoder, EXPECTED } from "./check-census-geocoder";

const answering = (...candidates: CensusCandidate[]) => ({ geocode: async () => ({ benchmark: CENSUS_BENCHMARK, vintage: CENSUS_VINTAGE, candidates }) });
const austin: CensusCandidate = { longitude: -97.74, latitude: 30.27, ...EXPECTED };

describe("Census geocoder check", () => {
  it("passes only when the check address comes back in its district on the expected lines", async () => {
    await expect(checkCensusGeocoder(answering(austin))).resolves.toContain(EXPECTED.congressionalDistrictGeoid);
    await expect(checkCensusGeocoder(answering())).rejects.toThrow("0 matches");
    await expect(checkCensusGeocoder(answering({ ...austin, congressionalDistrictGeoid: null }))).rejects.toThrow("no longer carries those lines");
    await expect(checkCensusGeocoder(answering({ ...austin, congressionalDistrictGeoid: "4810" }))).rejects.toThrow("expected 48 and 4837");
  });
});
