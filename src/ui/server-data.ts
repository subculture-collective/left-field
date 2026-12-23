// Server-only: this module reads the database; do not import it from client components.
import { canonicalManifest } from "@/data/canonical-manifest";
import type { DataRelease } from "@/domain/contracts";
import type { SeatResearchRepository } from "@/domain/repository";
import { getPool } from "@/db/client";
import { PostgresSeatResearchRepository } from "@/repositories/postgres";
import { getRuntimeOperationalSignalSink } from "@/operations/runtime-signals";
import { reportPageFailure } from "./page-failure";

export type ReleaseResult = Readonly<{ ok: true; value: Pick<DataRelease, "id" | "label" | "sourceCutoff"> }> | Readonly<{ ok: false; code: "unavailable" | "configuration" }>;

class RouteDataConfigurationError extends Error { public readonly code = "CONFIGURATION"; public constructor() { super("WEB_DATABASE_URL is required in production for route data"); } }

async function repository(): Promise<Pick<SeatResearchRepository, "getActiveRelease">> {
  if (process.env.WEB_DATABASE_URL || (process.env.NODE_ENV !== "production" && process.env.DATABASE_URL)) return new PostgresSeatResearchRepository(getPool(), getRuntimeOperationalSignalSink());
  if (process.env.NODE_ENV === "production") throw new RouteDataConfigurationError();
  const { InMemorySeatResearchRepository } = await import("@/repositories/in-memory");
  return new InMemorySeatResearchRepository(canonicalManifest);
}

/**
 * The release the database holds. Only the Method page asks: it prints the label, and the production monitor reads
 * that label to know the site can still reach the database that address lookup and corrections need.
 */
export async function loadPublishedRelease(route: string, override?: Pick<SeatResearchRepository, "getActiveRelease">): Promise<ReleaseResult> {
  try {
    const { id, label, sourceCutoff } = await (override ?? await repository()).getActiveRelease();
    return { ok: true, value: { id, label, sourceCutoff } };
  } catch (error) {
    reportPageFailure(route, error);
    return { ok: false, code: error instanceof RouteDataConfigurationError ? "configuration" : "unavailable" };
  }
}
