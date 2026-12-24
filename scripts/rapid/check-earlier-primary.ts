/**
 * Check one state's earlier primary adapter (state-primary-results-earlier.ts) against the files on disk, before
 * they are pinned.
 *
 *   npx tsx scripts/rapid/check-earlier-primary.ts --state CO
 *
 * Parses every declared source from its path (no lock needed) and prints the contest count per source (paste it into
 * `expectedContests`). It then reads the same year's general elections beside them: a district with a primary and no
 * general means a district the parser misnamed; a nominee without a primary means a primary the state did not hold or
 * print. Last, it matches each seat's holder to a candidate of their own party.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { readSourceLock } from "@/rapid-acquisition/intake/source-lock";
import { uniqueHolderMatch } from "@/rapid-acquisition/holder-name-match";
import { parsedSourcePath, readStateLegislativeGeneralResults } from "@/rapid-acquisition/state-legislative-general-results";
import { readStateLegislativeRoster } from "@/rapid-acquisition/state-legislative-roster";
import { holderNameOf } from "@/rapid-acquisition/state-legislative-score-v01";
import { EARLIER_STATE_PRIMARY_ADAPTERS } from "@/rapid-acquisition/state-primary-results-earlier";
import { normalizePrimaryContest } from "@/rapid-acquisition/state-primary-results-2026";

const fail = (code: string): never => { throw new Error(`CHECK_EARLIER_PRIMARY_${code}`); };
const at = process.argv.indexOf("--state"), state = at > 0 ? process.argv[at + 1]!.toUpperCase() : fail("STATE_REQUIRED");
const root = process.cwd(), lock = readSourceLock(root), out = (line: string) => process.stdout.write(`${line}\n`);
const adapter = EARLIER_STATE_PRIMARY_ADAPTERS.find((candidate) => candidate.stateCode === state) ?? fail(`NO_ADAPTER:${state}`);
const read = (id: string): Buffer => readFileSync(join(root, parsedSourcePath(adapter.sources.find((source) => source.id === id) ?? fail(`COMPANION:${id}`))));

const contests = adapter.sources.flatMap((source) => {
  const parsed = adapter.parse(read(source.id), source, read).map((raw) => normalizePrimaryContest(raw, source, adapter));
  out(`${source.id}: ${parsed.length} contests (expected ${adapter.expectedContests[source.id] ?? "unset"}), ${parsed.filter(({ stage }) => stage === "runoff").length} of them runoffs, ${parsed.reduce((sum, { totalVotes }) => sum + totalVotes, 0)} votes`);
  return parsed;
});
const ids = contests.map(({ contestId }) => contestId);
for (const id of ids.filter((one, index) => ids.indexOf(one) !== index)) out(`DUPLICATE ${id}`);

const first = contests.filter(({ stage, special }) => stage === "primary" && !special), office = (chamber: string): string => `state_${chamber}`;
const years = new Set(first.map(({ office: one, electionDate }) => `${one}|${electionDate.slice(0, 4)}`));
const generals = readStateLegislativeGeneralResults(root, lock).contests.filter((contest) => contest.stateCode === state && contest.electionKind === "general" && years.has(`${office(contest.chamber)}|${contest.cycleYear}`));
const keyOf = (one: string, district: string | null): string => `${one}|${district}`, held = new Set(generals.map((contest) => keyOf(office(contest.chamber), contest.districtKey)));
for (const contest of first) if (!held.has(keyOf(contest.office, contest.district))) out(`NO GENERAL FOR ${contest.contestId}`);
const roster = readStateLegislativeRoster(root, lock).rows.filter((row) => row.stateCode === state && held.has(keyOf(office(row.chamber), row.districtKey)));
for (const general of generals) {
  const own = first.filter((contest) => contest.office === office(general.chamber) && contest.district === general.districtKey);
  if (own.some(({ system }) => system !== "partisan")) continue;
  for (const party of ["Democratic", "Republican"] as const) {
    const nominees = general.candidates.filter((candidate) => candidate.party === party && !candidate.writeIn).map(({ name }) => name);
    if (nominees.length > 0 && !own.some((contest) => contest.party === party)) out(`no ${party} primary in ${general.districtKey}, whose nominee was ${nominees.join(", ")}`);
  }
}
let matched = 0;
for (const row of roster) {
  const own = first.filter((contest) => contest.office === office(row.chamber) && contest.district === row.districtKey && (contest.system !== "partisan" || contest.party === row.party));
  if (own.length === 0) continue;
  if (own.some((contest) => uniqueHolderMatch(holderNameOf(row), contest.candidates.filter(({ writeIn }) => !writeIn)))) { matched += 1; continue; }
  out(`HOLDER NOT MATCHED ${row.districtKey} ${row.name} (${row.party}): ${own.map((contest) => contest.candidates.map(({ name, votes }) => `${name} ${votes}`).join(", ")).join(" | ")}`);
}
out(`${generals.length} districts with a general that year; ${matched} of ${roster.length} holders matched to a primary candidate`);
