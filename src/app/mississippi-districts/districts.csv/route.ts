import { newLinesCsv, newLinesRows } from "@/lib/new-lines";

export const dynamic = "force-dynamic";

/** Mississippi's 174 legislative districts, one row each, with the presidential vote on the old and the new lines. */
export function GET(): Response {
  return new Response(newLinesCsv(newLinesRows()), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-mississippi-districts.csv"', "X-Robots-Tag": "noindex" },
  });
}
