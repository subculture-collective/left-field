import { Pool, type PoolConfig } from "pg";
import { AddressAdmissionMaintenanceRepository } from "@/address/admission";

type Deleted = Readonly<{ quotaBucketsDeleted: number; canaryNoncesDeleted: number }>;

export function parseAddressMaintenanceArguments(argv: readonly string[]): void {
  if (argv.length !== 1 || argv[0] !== "cleanup") throw new Error("Require cleanup operation");
}

export function addressMaintenancePoolConfig(env: Readonly<Record<string, string | undefined>>): PoolConfig {
  const connectionString = env.ADDRESS_MAINTENANCE_DATABASE_URL;
  if (!connectionString) throw new Error("ADDRESS_MAINTENANCE_DATABASE_URL is required");
  const url = new URL(connectionString);
  if (!(url.protocol === "postgres:" || url.protocol === "postgresql:") || !url.username) throw new Error("ADDRESS_MAINTENANCE_DATABASE_URL must be a PostgreSQL URL with a LOGIN username");
  return { connectionString, max: 1, connectionTimeoutMillis: 5_000, statement_timeout: 15_000, lock_timeout: 1_000, query_timeout: 15_000 };
}

/** The database deletes at most 1,000 expired rows of each kind a call, so this calls it until a call finds none. */
export async function deleteExpiredAddressRecords(repository: Pick<AddressAdmissionMaintenanceRepository, "cleanup">): Promise<Deleted> {
  let quotaBucketsDeleted = 0, canaryNoncesDeleted = 0;
  for (;;) {
    const batch = await repository.cleanup();
    if (![batch.quotaBucketsDeleted, batch.canaryNoncesDeleted].every((value) => Number.isSafeInteger(value) && value >= 0)) throw new Error("Invalid address maintenance result");
    if (batch.quotaBucketsDeleted + batch.canaryNoncesDeleted === 0) return { quotaBucketsDeleted, canaryNoncesDeleted };
    quotaBucketsDeleted += batch.quotaBucketsDeleted;
    canaryNoncesDeleted += batch.canaryNoncesDeleted;
  }
}

export async function main(argv = process.argv.slice(2), env = process.env): Promise<void> {
  parseAddressMaintenanceArguments(argv);
  const pool = new Pool(addressMaintenancePoolConfig(env));
  try {
    process.stdout.write(`${JSON.stringify({ operation: "cleanup", ...await deleteExpiredAddressRecords(new AddressAdmissionMaintenanceRepository(pool)) })}\n`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1]?.endsWith("maintain-address-admission.ts")) void main().catch(() => {
  process.stderr.write("Address maintenance failed\n");
  process.exitCode = 1;
});
