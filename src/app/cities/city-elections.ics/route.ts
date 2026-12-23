import { cityCalendarFile } from "@/lib/city-elections";
import { publicOrigin } from "@/lib/seo";
import { CITY_ELECTIONS_2027 } from "@/rapid-acquisition/city-elections";

/** Every city's 2027 dates as a calendar file, one state's with ?state=PA, or one city's with ?city=pa-pittsburgh. */
export function GET(request: Request): Response {
  const params = new URL(request.url).searchParams, state = params.get("state")?.toUpperCase() ?? "", id = params.get("city") ?? "";
  const cities = CITY_ELECTIONS_2027.filter((city) => (!state || city.stateCode === state) && (!id || city.id === id));
  if (cities.length === 0) return new Response("No city elections are held for that choice.\n", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });
  return new Response(cityCalendarFile(cities, `${publicOrigin}/cities`), { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="left-field-city-elections${cities.length === 1 ? `-${cities[0]!.id}` : state ? `-${state.toLowerCase()}` : ""}.ics"` } });
}
