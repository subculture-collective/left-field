import { seatFactsFor } from "@/lib/seat-facts";
import { precinctsCsv, precinctsFor } from "@/lib/seat-precincts";

export const dynamic = "force-dynamic";

/** Every precinct in the seat's district, as a spreadsheet. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }): Promise<Response> {
  const seat = seatFactsFor((await params).id);
  if (!seat) return new Response("Seat not found.\n", { status: 404 });
  const { list, reason } = precinctsFor(seat);
  if (!list) return new Response(`${reason}\n`, { status: 404 });
  return new Response(precinctsCsv(list), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="precincts-${seat.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.csv"`, "X-Robots-Tag": "noindex" },
  });
}
