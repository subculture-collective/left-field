import type { NextRequest } from "next/server";

import { seatFactsFor } from "@/lib/seat-facts";
import { goalPage, goalsCsv } from "@/lib/vote-goals";

export const dynamic = "force-dynamic";

/** Every precinct's part of one vote goal, as a spreadsheet. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const seat = seatFactsFor((await params).id);
  if (!seat) return new Response("Seat not found.\n", { status: 404 });
  const page = goalPage(seat, Object.fromEntries(request.nextUrl.searchParams));
  if (!page.goals) return new Response(`${page.problem ?? page.reason}\n`, { status: 404 });
  return new Response(goalsCsv(page), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="vote-goals-${seat.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.csv"`, "X-Robots-Tag": "noindex" },
  });
}
