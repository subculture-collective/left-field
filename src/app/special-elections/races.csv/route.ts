import { specialElections, specialsCsv } from "@/lib/special-elections";

export const dynamic = "force-dynamic";

/** Every race on the page, one row each. */
export const GET = (): Response => new Response(specialsCsv(specialElections()), {
  headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-special-elections.csv"', "X-Robots-Tag": "noindex" },
});
