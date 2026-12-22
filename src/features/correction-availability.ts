import { parseCorrectionSecurityConfig } from "@/corrections/security";
import { readFeatureGates } from "./gates";
import { isolatedDatabaseReady } from "./runtime-readiness";

/** True when this deployment takes correction reports: the gate, its settings and its database are all in place. */
export async function correctionsOpen(): Promise<boolean> {
  const gates = await readFeatureGates().catch(() => undefined);
  if (gates?.correction?.mode !== "enabled") return false;
  try { parseCorrectionSecurityConfig(process.env, gates.correction); } catch { return false; }
  return isolatedDatabaseReady(process.env.CORRECTION_DATABASE_URL);
}
