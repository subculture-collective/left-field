/**
 * Asks the real Census geocoder for a public building and checks the answer still has what address lookup needs: the
 * benchmark, the vintage, the state and the Congress district layer. Run by hand; it is part of the activation checklist
 * in docs/deployment/address-lookup-privacy-gate.md. It sends only the fixed address below.
 */
import { CENSUS_BENCHMARK, CENSUS_LAYERS, CENSUS_VINTAGE, CensusGeocoderAdapter, type CensusGeocoder } from "@/address/census-geocoder";

/** The Texas State Capitol. Texas redrew its map for 2026, so the district tells the 119th Congress lines from the 120th. */
export const CHECK_ADDRESS = "1100 Congress Ave, Austin, TX 78701";
export const EXPECTED = { stateGeoid: "48", congressionalDistrictGeoid: "4837" } as const;

export async function checkCensusGeocoder(geocoder: CensusGeocoder): Promise<string> {
  const { candidates } = await geocoder.geocode(CHECK_ADDRESS);
  const [candidate] = candidates;
  if (candidates.length !== 1 || !candidate) throw new Error(`Census returned ${candidates.length} matches for the check address, expected 1`);
  if (candidate.congressionalDistrictGeoid === null) throw new Error(`Census returned no "${CENSUS_LAYERS[1]}" layer: the vintage no longer carries those lines`);
  if (candidate.stateGeoid !== EXPECTED.stateGeoid || candidate.congressionalDistrictGeoid !== EXPECTED.congressionalDistrictGeoid) {
    throw new Error(`Census placed the check address in state ${candidate.stateGeoid}, district ${candidate.congressionalDistrictGeoid}; expected ${EXPECTED.stateGeoid} and ${EXPECTED.congressionalDistrictGeoid}`);
  }
  return `Census geocoder accepted ${CENSUS_BENCHMARK.name} / ${CENSUS_VINTAGE.name} and placed the check address in district ${candidate.congressionalDistrictGeoid} on the "${CENSUS_LAYERS[1]}" layer`;
}

if (process.argv[1]?.endsWith("check-census-geocoder.ts")) {
  checkCensusGeocoder(new CensusGeocoderAdapter({ timeoutMs: 30_000 }))
    .then((message) => process.stdout.write(`${message}\n`))
    .catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.message : "Census geocoder check failed"}\n`); process.exitCode = 1; });
}
