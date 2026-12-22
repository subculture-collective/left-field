/**
 * Retain the official calendars, guides and statutes that
 * src/rapid-acquisition/filing-deadlines.ts quotes, and pin them in the
 * source lock.
 *
 *   npm run rapid:filing-deadlines                 retain every declared source that is not yet on disk
 *   npm run rapid:filing-deadlines -- --check      verify retained bytes against the lock; download nothing
 *
 * A re-issued calendar needs a new source id, as for the returns.
 */
import { FILING_ADAPTERS } from "@/rapid-acquisition/filing-deadlines";

import { retainStateReturns } from "./state-returns";

retainStateReturns(FILING_ADAPTERS, { checkOnly: process.argv.includes("--check"), kind: "official_filing_rules" }, { log: (line) => process.stdout.write(`${line}\n`) })
  .catch((error: unknown) => { process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`); process.exit(1); });
