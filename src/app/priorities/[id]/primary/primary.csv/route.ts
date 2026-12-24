import type { NextRequest } from "next/server";

import { primariesFor, primaryCsv } from "@/lib/primary-precincts";
import { seatFactsFor } from "@/lib/seat-facts";

export const dynamic = "force-dynamic";

/** Every precinct's votes in one Democratic primary, as a spreadsheet. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const seat = seatFactsFor((await params).id);
  if (!seat) return new Response("Seat not found.\n", { status: 404 });
  const { contests, reason } = primariesFor(seat), asked = request.nextUrl.searchParams.get("contest");
  if (!contests) return new Response(`${reason}\n`, { status: 404 });
  const contest = asked === null ? contests[0] : contests.find(({ id }) => id === asked);
  if (!contest) return new Response("Left Field has no such primary for this seat.\n", { status: 404 });
  return new Response(primaryCsv(contest), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="primary-${contest.id}-${seat.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.csv"`, "X-Robots-Tag": "noindex" },
  });
}
