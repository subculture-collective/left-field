/**
 * Check one state's general-election adapter against the files on disk, before they are pinned.
 *
 *   npm run rapid:check-state-general -- --state CO [--download] [--list] [--cycle 2026]
 *
 * `--download` first fetches every declared source that is not yet on disk (and writes PDF layout extracts)
 * without touching the source lock, so several adapters can be written at once and pinned together later with
 * `npm run rapid:state-returns`. The check then parses every declared source from its path (no lock needed) and
 * prints the contest count per source and chamber: paste the per-source counts into `expectedContests`.
 * `--list` prints every contest of the chosen cycle (default 2026) with its candidates, parties and votes, for
 * comparison with the publisher's own summary.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { STATE_GENERAL_ADAPTERS } from "@/rapid-acquisition/state-general";
import { generalPartyOf, parsedSourceId, pdfLayoutExtractPath, transcriptionPath, type StateGeneralSource } from "@/rapid-acquisition/state-legislative-general-results";
import { districtKey } from "@/rapid-acquisition/state-legislative-roster";

import { retainStateReturns } from "./state-returns";

const args = process.argv.slice(2);
const option = (name: string): string | undefined => { const index = args.indexOf(`--${name}`); return index >= 0 ? args[index + 1] : undefined; };
const state = option("state")?.toUpperCase() ?? (() => { throw new Error("CHECK_STATE_GENERAL_STATE_REQUIRED"); })();
const cycle = Number(option("cycle") ?? "2026");
const root = process.cwd();
const out = (line: string) => process.stdout.write(`${line}\n`);

async function main(): Promise<void> {
  const adapter = STATE_GENERAL_ADAPTERS.find((candidate) => candidate.stateCode === state) ?? (() => { throw new Error(`CHECK_STATE_GENERAL_NO_ADAPTER:${state}`); })();
  if (args.includes("--download")) await retainStateReturns([adapter], { downloadOnly: true }, { log: out });
  const pathOf = (source: StateGeneralSource): string => parsedSourceId(source) === source.id ? source.path : source.pdfLayoutExtract ? pdfLayoutExtractPath(source.path) : transcriptionPath(source.path);
  const read = (source: StateGeneralSource): Buffer => readFileSync(join(root, pathOf(source)));
  const readSource = (id: string): Buffer => read(adapter.sources.find((candidate) => candidate.id === id) ?? (() => { throw new Error(`CHECK_STATE_GENERAL_COMPANION:${id}`); })());
  const keys = new Map<string, string>();
  for (const source of adapter.sources) {
    const parsed = adapter.parse(read(source), source, readSource);
    const count = (chamber: string): number => parsed.filter((contest) => contest.chamber === chamber).length;
    const expected = adapter.expectedContests[source.id];
    out(`${source.id}: ${parsed.length} contests (expected ${expected ?? "unset"}${expected !== undefined && expected !== parsed.length ? ", MISMATCH" : ""}) - lower ${count("lower")}, upper ${count("upper")}${source.resultStatus === "unofficial" ? " - unofficial" : ""}`);
    for (const contest of parsed) {
      const key = `${source.cycleYear}|${contest.electionDate ?? source.electionDate}|${contest.chamber}|${districtKey(contest.district.trim())}|${contest.position ?? ""}`;
      if (keys.has(key)) out(`  DUPLICATE contest ${key} (${keys.get(key)} and ${source.id})`);
      keys.set(key, source.id);
    }
    if (!args.includes("--list") || source.cycleYear !== cycle) continue;
    for (const contest of parsed) {
      const candidates = [...contest.candidates].sort((left, right) => right.votes - left.votes);
      out(`  ${contest.chamber} ${contest.district}${contest.position ? ` pos ${contest.position}` : ""}${contest.seats && contest.seats > 1 ? ` (${contest.seats} seats)` : ""}${contest.electionKind === "special_general" ? " special" : ""}: ${candidates.map((candidate) => `${candidate.name} [${candidate.party ?? generalPartyOf(candidate.rawParty)}${candidate.writeIn ? ", write-in" : ""}] ${candidate.votes}`).join("; ")}`);
    }
  }
}

main().catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`); process.exit(1); });
