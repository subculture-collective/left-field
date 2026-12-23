import { ballotCsv } from "@/lib/ballot-access";

/** Every state and office, one row each. */
export function GET(): Response {
  return new Response(ballotCsv(), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-ballot-access.csv"', "X-Robots-Tag": "noindex" } });
}
