import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { Notice, Shell } from "@/components/presentational";
import { correctionReleaseIdSchema, correctionSeatCycleIdSchema } from "@/domain/corrections";
import { correctionsOpen } from "@/features/correction-availability";
import { ReportByEmail } from "@/components/report-error";

type Props = { searchParams: Promise<{ release?: string | string[]; seat?: string | string[] }> };

const one = (value: string | string[] | undefined) => typeof value === "string" ? value : undefined;

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = pageMetadata("/corrections", "Corrections");

function DisabledCorrections({ seat }: { seat?: string }) {
  return <Shell><main id="content" className="page prose correction-page">
    <p className="eyebrow">RELEASE CORRECTION / DEPLOYMENT STATUS</p>
    <h1>Corrections are not enabled here</h1>
    <Notice title="Private collection is privacy-gated"><p>This shared deployment does not collect correction reports. No report details, source links, or submission controls are available until the approved privacy review enables this feature.</p></Notice>
    <section className="record-section"><h2>Report an error by email</h2><p>Write to <ReportByEmail seat={seat} />. Name the seat or page, say what is wrong and where you saw the right figure.</p></section>
    <section className="record-section"><h2>Privacy boundary</h2><p>This status page has no correction form, client-side collection code, or correction-service request. Email goes to the publisher&apos;s mailbox, not into this site.</p></section>
    <section className="record-section"><h2>Activation status</h2><dl><dt>Collection</dt><dd>Disabled by the checked-in feature gate.</dd><dt>Review</dt><dd>Not available in this shared deployment.</dd></dl></section>
  </main></Shell>;
}

export default async function CorrectionsPage({ searchParams }: Props) {
  const query = await searchParams;
  const release = one(query.release);
  const seat = one(query.seat);
  if (!await correctionsOpen()) return <DisabledCorrections seat={correctionSeatCycleIdSchema.safeParse(seat).data} />;

  // Keep collection code out of disabled responses, including the client manifest boundary.
  const { CorrectionForm } = await import("@/components/correction-form");
  return <Shell><main id="content" className="page correction-page">
    <p className="eyebrow">RELEASE CORRECTION / REVIEW QUEUE</p>
    <h1>Submit a correction</h1>
    <p className="lede">Point us to a specific published record and explain what needs review.</p>
    <CorrectionForm releaseId={correctionReleaseIdSchema.safeParse(release).data} seatCycleId={correctionSeatCycleIdSchema.safeParse(seat).data} />
  </main></Shell>;
}
