import { filingCalendar, filingCalendarFile } from "@/lib/filing-calendar";
import { publicOrigin } from "@/lib/seo";

/** Every filing deadline and primary as a calendar file, or one state's with ?state=NY. */
export function GET(request: Request): Response {
  const state = new URL(request.url).searchParams.get("state")?.toUpperCase() ?? "", entries = filingCalendar().filter((entry) => !state || entry.stateCode === state);
  if (entries.length === 0) return new Response("No filing dates are held for that state.\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return new Response(filingCalendarFile(entries, `${publicOrigin}/calendar`), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="left-field-filing-dates${state ? `-${state.toLowerCase()}` : ""}.ics"` } });
}
