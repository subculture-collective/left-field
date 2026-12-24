import { racesCsv, stateRaces } from "@/lib/races-2027";

export const dynamic = "force-dynamic";

/** Every seat on a 2027 ballot, one row each, in the order of the page. */
export function GET(): Response {
  return new Response(racesCsv(stateRaces()), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="left-field-2027-seats.csv"', "X-Robots-Tag": "noindex" },
  });
}
