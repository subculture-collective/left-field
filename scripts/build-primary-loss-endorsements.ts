/**
 * Fills in the summary and package hash of the primary-loss endorsement package and checks it (issue #82).
 *
 *   npx tsx scripts/build-primary-loss-endorsements.ts [--check]
 *
 * The people and records in data/metadata/primary-loss-endorsements-2026-v1.json are written by hand from
 * the research and the saved pages (docs/data/primary-loss-endorsements.md). This script recomputes the
 * summary and hash, runs the verifier, and writes the file; --check fails instead of writing.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { primaryLossSeatIds, signPackage, verifyEndorsementPackage, type PrimaryLossEndorsementPackage } from "../src/rapid-acquisition/primary-loss-endorsements";

const PACKAGE_PATH = "data/metadata/primary-loss-endorsements-2026-v1.json";
const LEDGER_PATH = "data/metadata/seat-outcome-ledger-v1.json";

const current = readFileSync(PACKAGE_PATH, "utf8");
const value = JSON.parse(current) as PrimaryLossEndorsementPackage;
const ledger = JSON.parse(readFileSync(LEDGER_PATH, "utf8")) as { rows: { seatId: string; outcome: string; route: string | null }[] };
// `ledger` records the ledger the people were drawn from; later ledger rebuilds keep it unless the losses change.
const built = signPackage(value);
const previous = value.packageSha256;
const errors = verifyEndorsementPackage(built, (path) => (existsSync(path) ? readFileSync(path) : null), primaryLossSeatIds(ledger.rows));
if (errors.length > 0) {
  process.stderr.write(`${errors.join("\n")}\n`);
  process.exit(1);
}
const text = `${JSON.stringify(built, null, 2)}\n`;
if (process.argv.includes("--check")) {
  if (text !== current) {
    process.stderr.write(`${PACKAGE_PATH} is out of date; run npx tsx scripts/build-primary-loss-endorsements.ts\n`);
    process.exit(1);
  }
} else {
  writeFileSync(PACKAGE_PATH, text);
}
const { summary } = built;
process.stdout.write(`${built.version}: ${summary.losses} losses, ${summary.records} records; winners endorsed ${summary.winners.endorsed}, listed only ${summary.winners.listedOnly}, not found ${summary.winners.notFound} of ${summary.winners.people}; holders endorsed ${summary.holders.endorsed}, listed only ${summary.holders.listedOnly} of ${summary.holders.people}; package ${built.packageSha256}${previous === built.packageSha256 ? "" : ` (was ${previous || "empty"})`}\n`);
