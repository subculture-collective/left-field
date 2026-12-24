import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { Shell } from "@/components/presentational";
import { readFeatureGates } from "@/features/gates";
import { parseAddressConfig } from "@/address/config";
import { isolatedDatabaseReady } from "@/features/runtime-readiness";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = { ...pageMetadata("/lookup", "Address lookup"), robots: { index: false, follow: true } };

function DisabledLookup() {
  return <Shell><main id="content" className="page prose lookup-page">
    <p className="eyebrow">ADDRESS LOOKUP</p>
    <h1>Address lookup is off</h1>
    <p className="lede">Left Field does not ask for your address, because finding its districts would mean sending it to another service.</p>
    <p>You can find the seats without it: <Link href="/find">search by county, city or town</Link>, or <Link href="/shortlist">sort every seat in your area</Link> by where a primary challenge could matter.</p>
  </main></Shell>;
}

export default async function Lookup() {
  const gates = await readFeatureGates().catch(() => undefined);
  if (gates?.address?.mode !== "enabled") return <DisabledLookup />;
  let databaseUrl: string | undefined;
  try { databaseUrl = parseAddressConfig(process.env, gates.address.mode, gates.address).databaseUrl; } catch { return <DisabledLookup />; }
  if (!await isolatedDatabaseReady(databaseUrl)) return <DisabledLookup />;

  // Import only after the gate is verified so dark and canary responses need no form chunk.
  const { AddressForm } = await import("./address-form");
  return <Shell><main id="content" className="page prose lookup-page"><p className="eyebrow">ADDRESS LOOKUP / APPROVED ENVIRONMENT</p><h1>Find the federal seats for an address</h1><p className="lede">This tool returns the applicable House seat and Senate representation for the active release. It does not store your address in the browser.</p><AddressForm /></main></Shell>;
}
