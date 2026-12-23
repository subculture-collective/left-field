import { publicOrigin } from "@/lib/seo";
import { specialElections, specialsCalendar } from "@/lib/special-elections";

export const dynamic = "force-dynamic";

/** Every race's dates as a calendar file, one state's with ?state=LA, or one race's with ?race=tx-lower-93. */
export function GET(request: Request): Response {
  const params = new URL(request.url).searchParams, state = params.get("state")?.toUpperCase() ?? "", id = params.get("race") ?? "";
  const races = specialElections().filter((race) => (!state || race.stateCode === state) && (!id || race.id === id) && race.date);
  if (races.length === 0) return new Response("No special election has a date yet for that choice.\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return new Response(specialsCalendar(races, `${publicOrigin}/special-elections`), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="left-field-special-elections${id ? `-${races[0]!.id}` : state ? `-${state.toLowerCase()}` : ""}.ics"` } });
}
