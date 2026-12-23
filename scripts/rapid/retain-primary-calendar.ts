/**
 * Download (only what is missing) and pin the sources behind
 * src/rapid-acquisition/primary-calendar-2028.ts. `--check` only verifies.
 */
import { retainStateReturns } from "./state-returns";
import { PRIMARY_CALENDAR_ADAPTERS } from "@/rapid-acquisition/primary-calendar-2028";

async function main(): Promise<void> {
  await retainStateReturns(PRIMARY_CALENDAR_ADAPTERS, { checkOnly: process.argv.includes("--check"), kind: "official_filing_rules" }, { log: (line) => process.stdout.write(`${line}\n`) });
}

main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
