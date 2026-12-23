import { execFileSync, spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { parseDistrictSheet } from "@/rapid-acquisition/house-district-presidential-2026-lines";
import { derivedArtifactEntry, findSourceLockEntry, readRetainedSource, readSourceLock, upsertSourceLockEntry, writeSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { allocatePresident, crossYearUnit, districtName, isCandidateRow, marginOf, PrecinctCollector, sameFileUnit, sideTotal, type DistrictTally, type PrecinctOffice, type PrecinctRow, type PrecinctUnit, type VoteSide } from "@/rapid-acquisition/precinct-vote-allocation";
import { hash } from "@/rapid-acquisition/shared";
import { ESTIMATE_SPLIT, ESTIMATE_UNPLACED, LINES_CHANGED_AFTER_2024, MEASURED_SPLIT, MEASURED_UNPLACED, PACKAGE_DOMAIN, REDRAWN_BETWEEN_2022_AND_2024, rowSetDigest, SAME_LINES, STATE_DISTRICT_PRESIDENTIAL_2024, UPPER_FROM_LOWER, type DistrictPresidentialMethod, type MethodCheck, type StateDistrictPresidential2024, type StateDistrictPresidentialRow, type WithheldDistrict } from "@/rapid-acquisition/state-district-presidential-2024";
import { readStateLegislativeRoster, STATE_LEGISLATIVE_ROSTER, type StateChamber } from "@/rapid-acquisition/state-legislative-roster";
import { readStatewidePresidential2024Pinned, STATEWIDE_PRESIDENTIAL_2024 } from "@/rapid-acquisition/statewide-presidential-2024";

/**
 * Builds the 2024 presidential vote by state legislative district from the
 * retained precinct returns. Takes about five minutes; the files are read as
 * streams because the largest state's is several hundred megabytes unpacked.
 *
 *   npx tsx scripts/rapid/generate-state-district-presidential-2024.ts [--check] [--state XX]
 */
const root = process.cwd(), lock = readSourceLock(root);
const only = process.argv.includes("--state") ? process.argv[process.argv.indexOf("--state") + 1] : undefined;
const CD_SOURCE = "downballot-presidential-cd-2024-csv", COUNTY_BALLOTS = "rapid-county-election-context-projection-v1";
const source2024 = (state: string): string => `medsl-2024-house-state-${state.toLowerCase()}`;
const source2022 = (state: string): string => `medsl-2022-house-state-${state.toLowerCase()}`;
const OFFICES: Readonly<Record<string, PrecinctOffice>> = { "US PRESIDENT": "president", "US HOUSE": "us_house", "STATE HOUSE": "lower", "STATE SENATE": "upper" };
const fail = (code: string): never => { throw new Error(`STATE_DISTRICT_PRESIDENTIAL_${code}`); };

function csvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(",");
  const fields: string[] = []; let field = "", quoted = false;
  for (let index = 0; index < line.length; index++) {
    const character = line[index]!;
    if (quoted) { if (character === '"' && line[index + 1] === '"') { field += '"'; index++; } else if (character === '"') quoted = false; else field += character; }
    else if (character === '"') quoted = true;
    else if (character === ",") { fields.push(field); field = ""; } else field += character;
  }
  fields.push(field);
  return fields;
}

async function* precinctRows(id: string, president: boolean): AsyncGenerator<PrecinctRow> {
  const { entry } = readRetainedSource(lock, id, root);
  const path = join(root, entry.retainedPath!), files = execFileSync("unzip", ["-Z1", path]).toString("utf8").split("\n").filter((name) => /\.csv$/i.test(name) && !name.startsWith("__MACOSX"));
  if (files.length !== 1) fail(`ARCHIVE_FILES:${id}:${files.length}`);
  const child = spawn("unzip", ["-p", path, files[0]!], { stdio: ["ignore", "pipe", "inherit"] });
  const closed = new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  let column: Record<string, number> | null = null;
  for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
    const cells = csvLine(line);
    if (!column) { column = Object.fromEntries(cells.map((name, index) => [name.trim(), index])); continue; }
    const at = (name: string): string => cells[column![name] ?? fail(`COLUMN_MISSING:${id}:${name}`)] ?? "";
    const office = OFFICES[at("office")];
    if (!office || (office === "president" && !president) || at("special") === "TRUE" || at("stage") !== "GEN") continue;
    const candidate = at("candidate"), votes = Number(at("votes"));
    if (!isCandidateRow(candidate) || !Number.isFinite(votes)) continue;
    const district = at("district");
    if (office !== "president" && (district === "" || district === "STATEWIDE" && office !== "us_house")) continue;
    const party = at("party_simplified");
    const side: VoteSide = office === "president"
      ? candidate.includes("HARRIS") ? "democratic" : candidate.includes("TRUMP") ? "republican" : "other"
      : party === "DEMOCRAT" ? "democratic" : party === "REPUBLICAN" ? "republican" : "other";
    yield { county: at("county_fips").replace(/\.0$/, "").padStart(5, "0"), jurisdiction: at("jurisdiction_name"), precinct: at("precinct"), office, district: office === "president" ? "" : office === "us_house" ? district.replace(/^0+(?=\d)/, "") : districtName(district), side, candidate, total: at("mode") === "TOTAL", votes };
  }
  if (await closed !== 0) fail(`UNZIP:${id}`);
}

const roster = readStateLegislativeRoster(root, lock);
const districts = new Map<string, { stateCode: string; chamber: StateChamber; districtKey: string; name: string }>();
for (const seat of roster.rows) districts.set(`${seat.stateCode}|${seat.chamber}|${seat.districtKey}`, { stateCode: seat.stateCode, chamber: seat.chamber, districtKey: seat.districtKey, name: districtName(seat.district) });
const clerk = new Map(readStatewidePresidential2024Pinned(root, lock).rows.map((row) => [row.stateCode, row]));
const published = parseDistrictSheet(readRetainedSource(lock, CD_SOURCE, root).bytes.toString("utf8"));
const ballots = new Map((JSON.parse(readRetainedSource(lock, COUNTY_BALLOTS, root).bytes.toString("utf8")) as { rows: { countyFips: string; cycleYear: number; ballotsCast: number | null }[] }).rows.filter((row) => row.cycleYear === 2024 && row.ballotsCast).map((row) => [row.countyFips, row.ballotsCast!]));

type Answer = Readonly<{ tally: DistrictTally; method: DistrictPresidentialMethod; sourceIds: readonly string[] }>;
const rows: StateDistrictPresidentialRow[] = [], withheld: WithheldDistrict[] = [], houseErrors: { share: number; error: number; label: string }[] = [], earlierErrors: typeof houseErrors = [], unreliable: StateDistrictPresidential2024["unreliableCounties"][number][] = [];
const round = (value: number, places: number): number => Math.round(value * 10 ** places) / 10 ** places;
const splitOf = (tally: DistrictTally): number => sideTotal(tally) > 0 ? tally.splitVotes / sideTotal(tally) : 1;
const unplacedOf = (tally: DistrictTally): number => tally.unplacedVotes / (tally.unplacedVotes + sideTotal(tally));
const add = (district: string, parts: readonly DistrictTally[]): DistrictTally => {
  const counties = new Map<string, number>();
  for (const part of parts) for (const [county, votes] of part.counties) counties.set(county, (counties.get(county) ?? 0) + votes);
  const sum = (pick: (part: DistrictTally) => number): number => parts.reduce((total, part) => total + pick(part), 0);
  return { district, democratic: sum((part) => part.democratic), republican: sum((part) => part.republican), other: sum((part) => part.other), splitVotes: sum((part) => part.splitVotes), unplacedVotes: sum((part) => part.unplacedVotes), counties };
};

async function state(stateCode: string): Promise<void> {
  const collector = new PrecinctCollector(sameFileUnit), earlier = new PrecinctCollector(crossYearUnit);
  for await (const row of precinctRows(source2024(stateCode), true)) collector.add(row);
  for await (const row of precinctRows(source2022(stateCode), false)) earlier.add(row);
  const units = collector.units(), before = earlier.units();

  // A county file that repeats or drops precincts would tilt every district it touches.
  const byCounty = new Map<string, number>(), total = { democratic: 0, republican: 0, other: 0 };
  for (const unit of units.values()) {
    byCounty.set(unit.county, (byCounty.get(unit.county) ?? 0) + sideTotal(unit.president));
    for (const side of ["democratic", "republican", "other"] as const) total[side] += unit.president[side];
  }
  // Election-office counts of ballots cast are missing city offices in a few states, so a county is
  // doubted only when the statewide vote is off too, by enough for that county to explain it.
  const official = clerk.get(stateCode)!, gap = total.democratic + total.republican - official.democraticVotes - official.republicanVotes;
  const reconciles = Math.abs(total.democratic / official.democraticVotes - 1) <= 0.003 && Math.abs(total.republican / official.republicanVotes - 1) <= 0.003;
  const bad = new Set<string>();
  for (const [county, votes] of byCounty) {
    const cast = ballots.get(county) ?? votes, ratio = votes / cast;
    if ((ratio > 1.3 || ratio < 0.9) && (!reconciles || (votes - cast) / gap > 0.6 && (votes - cast) / gap < 2)) { bad.add(county); unreliable.push({ countyFips: county, stateCode, presidentialVotesPerBallotCast: round(ratio, 2) }); }
  }
  const touchesBad = (tally: DistrictTally): boolean => [...tally.counties].reduce((sum, [county, votes]) => sum + (bad.has(county) ? votes : 0), 0) > 0.02 * sideTotal(tally);

  const direct = (office: PrecinctOffice): Map<string, DistrictTally> => allocatePresident(units.values(), { office, turnout: "president", districtsFor: (unit) => unit, overlapping: stateCode === "NH" && office === "lower" });
  for (const [district, tally] of direct("us_house")) {
    const label = published.has(`${stateCode}-AL`) ? `${stateCode}-AL` : `${stateCode}-${district.padStart(2, "0")}`, answer = published.get(label);
    if (!answer || touchesBad(tally)) continue;
    // Only districts the file covers: a missing county is a gap in the file, not an error of the method.
    if (Math.abs(sideTotal(tally) / answer.total - 1) > 0.05) { console.log(`  ${label} covers ${round(sideTotal(tally) / answer.total * 100, 1)}% of the published vote; left out of the check`); continue; }
    houseErrors.push({ label, share: splitOf(tally), error: marginOf(tally) - ((answer.harris - answer.trump) / answer.total) * 100 });
  }

  // The 2022 file can place a 2024 precinct only if it covers the county and names precincts the same way.
  const countiesBefore = new Map<string, PrecinctUnit[]>();
  for (const unit of before.values()) countiesBefore.set(unit.county, [...(countiesBefore.get(unit.county) ?? []), unit]);
  let matched = 0, dark = 0, all = 0;
  for (const unit of units.values()) {
    const votes = sideTotal(unit.president); all += votes;
    if (before.has(crossYearUnit(unit))) matched += votes;
    if (!countiesBefore.has(unit.county)) dark += votes;
  }
  const usable2022 = matched / all >= 0.75 && dark / all <= 0.01;
  /** Every 2022 voter in the county chose the same district, so a precinct renamed since then did too. */
  const wholeCounty = (office: PrecinctOffice): Map<string, PrecinctUnit> => {
    const out = new Map<string, PrecinctUnit>();
    for (const [county, list] of countiesBefore) {
      const names = new Set(list.flatMap((unit) => [...(unit.offices.get(office)?.keys() ?? [])]));
      const votes = (unit: PrecinctUnit, of: PrecinctOffice): number => [...(unit.offices.get(of)?.values() ?? [])].reduce((sum, side) => sum + sideTotal(side), 0);
      const everyone = list.reduce((sum, unit) => sum + votes(unit, "us_house"), 0), inRace = list.filter((unit) => unit.offices.has(office)).reduce((sum, unit) => sum + votes(unit, "us_house"), 0);
      if (names.size === 1 && inRace >= 0.98 * everyone) out.set(county, list.find((unit) => unit.offices.has(office))!);
    }
    return out;
  };
  const chambers: Record<"lower" | "upper", { now: Map<string, DistrictTally>; then: Map<string, DistrictTally> }> = { lower: { now: new Map(), then: new Map() }, upper: { now: new Map(), then: new Map() } };
  for (const office of ["lower", "upper"] as const) {
    chambers[office].now = direct(office);
    if (!usable2022 || (REDRAWN_BETWEEN_2022_AND_2024[office] ?? []).includes(stateCode) || (stateCode === "NH" && office === "lower")) continue;
    const counties = wholeCounty(office);
    chambers[office].then = allocatePresident(units.values(), { office, turnout: "us_house", districtsFor: (unit) => before.get(crossYearUnit(unit)) ?? counties.get(unit.county) });
  }

  const now = [source2024(stateCode)], both = [source2024(stateCode), source2022(stateCode)];
  const candidates = (office: "lower" | "upper", name: string): Answer[] => {
    const unitName = stateCode === "ID" && office === "lower" ? name.replace(/[ab]$/, "") : name, out: Answer[] = [];
    const current = chambers[office].now.get(unitName), prior = chambers[office].then.get(unitName);
    if (current) out.push({ tally: current, method: "precincts_2024", sourceIds: now });
    if (prior) out.push({ tally: prior, method: "precincts_2022_districts", sourceIds: both });
    if ((SAME_LINES as readonly string[]).includes(stateCode)) {
      const other = office === "lower" ? "upper" : "lower", same = chambers[other].now.get(unitName);
      const halves = [`${unitName}a`, `${unitName}b`].map((key) => chambers[other].now.get(key));
      if (same) out.push({ tally: same, method: "same_lines_other_chamber", sourceIds: now });
      else if (office === "upper" && halves.every((half) => half)) out.push({ tally: add(name, halves as DistrictTally[]), method: "whole_house_districts", sourceIds: now });
    }
    return out;
  };
  for (const office of ["lower", "upper"] as const) for (const [name, prior] of chambers[office].then) {
    const current = chambers[office].now.get(name);
    if (current && matched / all >= 0.9 && splitOf(current) <= 0.05 && splitOf(prior) <= MEASURED_SPLIT && !touchesBad(current)) earlierErrors.push({ label: `${stateCode} ${office} ${name}`, share: unplacedOf(prior), error: marginOf(prior) - marginOf(current) });
  }
  /** Where many precincts were renamed since 2022, the ones that still match include some redrawn under an old name. */
  const trusted = (answer: Answer): boolean => matched / all >= 0.9 || !answer.sourceIds.includes(source2022(stateCode));
  const measured = (answer: Answer): boolean => trusted(answer) && splitOf(answer.tally) <= MEASURED_SPLIT && unplacedOf(answer.tally) <= MEASURED_UNPLACED;
  const best = (answers: readonly Answer[]): Answer | undefined => {
    const sound = answers.filter((answer) => !touchesBad(answer.tally));
    return sound.find(measured) ?? sound.filter((answer) => splitOf(answer.tally) <= ESTIMATE_SPLIT && unplacedOf(answer.tally) <= ESTIMATE_UNPLACED).sort((left, right) => splitOf(left.tally) + unplacedOf(left.tally) - splitOf(right.tally) - unplacedOf(right.tally))[0];
  };

  const lines: string[] = [];
  for (const [id, district] of [...districts].filter(([, item]) => item.stateCode === stateCode)) {
    const office = district.chamber === "lower" ? "lower" : "upper", answers = candidates(office, district.name);
    const lower = UPPER_FROM_LOWER[stateCode]?.[district.name];
    if (office === "upper" && lower) {
      const parts = lower.map((key) => best(candidates("lower", key)));
      if (parts.every((part) => part)) answers.push({ tally: add(district.name, parts.map((part) => part!.tally)), method: "whole_house_districts", sourceIds: [...new Set(parts.flatMap((part) => part!.sourceIds))] });
    }
    const key = { stateCode, chamber: district.chamber, districtKey: district.districtKey };
    if (LINES_CHANGED_AFTER_2024.has(id)) { withheld.push({ ...key, reason: "lines_changed_after_2024" }); continue; }
    if (stateCode === "DC") { withheld.push({ ...key, reason: /^\d$/.test(district.districtKey) || district.districtKey.startsWith("ward") ? "no_district_in_precinct_files" : "elected_at_large" }); continue; }
    const answer = best(answers);
    if (!answer) {
      withheld.push({ ...key, reason: answers.length === 0 ? "no_district_in_precinct_files" : answers.some((item) => touchesBad(item.tally)) ? "county_file_unreliable" : answers.every((item) => unplacedOf(item.tally) > ESTIMATE_UNPLACED) ? "too_many_unplaced_precincts" : "too_many_split_precincts" });
      lines.push(`${district.chamber[0]}${district.districtKey}:${withheld.at(-1)!.reason.slice(0, 22)}`);
      continue;
    }
    const tally = answer.tally, votes = { harrisVotes: Math.round(tally.democratic), trumpVotes: Math.round(tally.republican), otherVotes: Math.round(tally.other) };
    rows.push({ ...key, ...votes, democraticMarginPercentagePoints: round(marginOf(tally), 1), splitShare: round(splitOf(tally), 3), unplacedShare: round(unplacedOf(tally), 3), method: answer.method, quality: measured(answer) ? "measured" : "estimate", sourceIds: answer.sourceIds });
  }
  const mine = rows.filter((row) => row.stateCode === stateCode);
  console.log(`${stateCode} ${mine.filter((row) => row.quality === "measured").length} measured, ${mine.filter((row) => row.quality === "estimate").length} estimated, ${withheld.filter((row) => row.stateCode === stateCode).length} withheld; vote vs Clerk ${round((sideTotal(total) / official.totalVotes - 1) * 100, 2)}%; 2022 names match ${round(matched / all * 100, 1)}%${usable2022 ? "" : " (not used)"}${bad.size ? `; unreliable counties ${[...bad].join(",")}` : ""}`);
  if (only) console.log(lines.join(" "));
}

async function main(): Promise<void> {
  const states = [...new Set(roster.rows.map((row) => row.stateCode))].sort().filter((code) => !only || code === only);
  for (const code of states) await state(code);
  const band = (list: typeof houseErrors) => (limit: number): MethodCheck => {
    const errors = list.filter((row) => row.share <= limit).map((row) => Math.abs(row.error)).sort((left, right) => left - right);
    return { shareAtMost: limit, districts: errors.length, meanAbsoluteError: round(errors.reduce((sum, value) => sum + value, 0) / Math.max(errors.length, 1), 2), ninetyFifthPercentile: round(errors[Math.floor(errors.length * 0.95)] ?? 0, 2), largest: round(errors.at(-1) ?? 0, 2) };
  };
  const worst = (list: typeof houseErrors, limit: number): string => list.filter((row) => row.share <= limit).sort((left, right) => Math.abs(right.error) - Math.abs(left.error)).slice(0, 14).map((row) => `${row.label} ${round(row.error, 2)} (${round(row.share * 100, 1)}%)`).join("; ");
  const houseCheck = [MEASURED_SPLIT, ESTIMATE_SPLIT].map(band(houseErrors)), earlierDistrictCheck = [MEASURED_UNPLACED, ESTIMATE_UNPLACED].map(band(earlierErrors));
  console.log(JSON.stringify(houseCheck), worst(houseErrors, MEASURED_SPLIT));
  console.log(JSON.stringify(earlierDistrictCheck), worst(earlierErrors, MEASURED_UNPLACED));
  if (only) return;
  const order = (left: { stateCode: string; chamber: string; districtKey: string }, right: typeof left): number => left.stateCode.localeCompare(right.stateCode) || left.chamber.localeCompare(right.chamber) || left.districtKey.localeCompare(right.districtKey, "en", { numeric: true });
  rows.sort(order); withheld.sort(order);
  if (rows.length + withheld.length !== districts.size) fail(`DISTRICTS_UNACCOUNTED:${rows.length + withheld.length}:${districts.size}`);
  if (houseCheck[0]!.districts < 300 || houseCheck[0]!.meanAbsoluteError > 0.2 || earlierDistrictCheck[0]!.meanAbsoluteError > 0.5) fail("HOUSE_CHECK");
  const parentIds = [...states.flatMap((code) => [source2024(code), source2022(code)]), CD_SOURCE, COUNTY_BALLOTS, STATEWIDE_PRESIDENTIAL_2024.id, STATE_LEGISLATIVE_ROSTER.id];
  for (const id of parentIds) if (!findSourceLockEntry(lock, id)) fail(`PARENT_MISSING:${id}`);
  const unsigned = {
    schema: "state-district-presidential-2024-v1" as const, version: 1 as const, sourceIds: parentIds,
    methodology: { election: "2024-11-05" as const, marginDefinition: "harris_minus_trump_share_of_all_presidential_votes" as const, splitPrecincts: "each_candidates_votes_follow_that_partys_legislative_votes" as const, measuredSplitShareAtMost: MEASURED_SPLIT, estimateSplitShareAtMost: ESTIMATE_SPLIT, measuredUnplacedShareAtMost: MEASURED_UNPLACED, estimateUnplacedShareAtMost: ESTIMATE_UNPLACED },
    houseCheck, earlierDistrictCheck, unreliableCounties: unreliable, rows, withheld,
    summary: { districts: districts.size, measured: rows.filter((row) => row.quality === "measured").length, estimates: rows.filter((row) => row.quality === "estimate").length, withheld: withheld.length, harrisDistricts: rows.filter((row) => row.harrisVotes > row.trumpVotes).length, trumpDistricts: rows.filter((row) => row.trumpVotes > row.harrisVotes).length },
    rowSetSha256: rowSetDigest(rows),
  };
  const value: StateDistrictPresidential2024 = { ...unsigned, packageSha256: hash(PACKAGE_DOMAIN, unsigned) };
  const bytes = Buffer.from(`${JSON.stringify(value)}\n`), path = join(root, STATE_DISTRICT_PRESIDENTIAL_2024.path);
  console.log(value.summary, value.packageSha256);
  if (process.argv.includes("--check")) { if (!bytes.equals(readFileSync(path))) fail("CHECK_MISMATCH"); return; }
  writeFileSync(path, bytes);
  // Read again: the run takes minutes, and another package may have been pinned meanwhile.
  writeSourceLock(upsertSourceLockEntry(readSourceLock(root), derivedArtifactEntry({ id: STATE_DISTRICT_PRESIDENTIAL_2024.id, url: STATE_DISTRICT_PRESIDENTIAL_2024.url, retainedPath: STATE_DISTRICT_PRESIDENTIAL_2024.path, bytes, kind: "derived_artifact", parentIds })), root);
}

main().catch((error: unknown) => { console.error(error); process.exitCode = 1; });
