import { pageMetadata } from "@/lib/seo";
import type { Metadata } from "next";
import { Shell } from "@/components/presentational";
import { correctionReleaseIdSchema, correctionSeatCycleIdSchema } from "@/domain/corrections";
import { correctionsOpen } from "@/features/correction-availability";
import { CorrectedFigures } from "@/components/corrected-figures";
import { ReportByEmail } from "@/components/report-error";

type Props = { searchParams: Promise<{ release?: string | string[]; seat?: string | string[] }> };

const one = (value: string | string[] | undefined) => typeof value === "string" ? value : undefined;

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = pageMetadata("/corrections", "Corrections");

function DisabledCorrections({ seat }: { seat?: string }) {
  return <Shell><main id="content" className="page prose correction-page">
    <p className="eyebrow">CORRECTIONS</p>
    <h1>Report an error</h1>
    <p className="lede">Write to <ReportByEmail seat={seat} />.</p>
    <p>Name the seat or the page, say what is wrong and, if you can, where you saw the right figure. A link to an official source gets it fixed fastest.</p>
    <p>There is no form here, and the site keeps nothing you write. Your email goes to the publisher&apos;s mailbox.</p>
    <CorrectedFigures />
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
    <CorrectedFigures />
  </main></Shell>;
}
