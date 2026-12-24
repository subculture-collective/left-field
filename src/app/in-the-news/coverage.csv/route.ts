import { newsCoverageCsv } from "@/lib/member-news";

export const dynamic = "force-dynamic";

/** How many stories name each Democrat, in the last 13 weeks and the 13 before. */
export function GET(): Response {
  return new Response(newsCoverageCsv(), { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-news-counts.csv"', "X-Robots-Tag": "noindex" } });
}
