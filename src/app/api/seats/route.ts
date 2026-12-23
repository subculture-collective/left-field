import { readBoundedJson } from "@/lib/bounded-json";
import { WATCH_LIMIT } from "@/lib/watch-list";
import { watchReply } from "@/lib/watched-seats";

export const runtime = "nodejs";

const MOST_BYTES = 16 * 1024;
const headers = { "cache-control": "no-store" };

/** Today's facts for a list of seats. The list comes in the body, so no address or server log holds it, and nothing is stored. */
export async function POST(request: Request): Promise<Response> {
  let body: unknown;
  try { body = await readBoundedJson(request, MOST_BYTES); }
  catch (error) { return error instanceof RangeError ? Response.json({ error: "too_large" }, { status: 413, headers }) : Response.json({ error: "malformed" }, { status: 400, headers }); }
  const ids = (body as { seats?: unknown } | null)?.seats;
  if (!Array.isArray(ids) || ids.length > WATCH_LIMIT || !ids.every((id): id is string => typeof id === "string")) return Response.json({ error: "malformed" }, { status: 400, headers });
  return Response.json(watchReply([...new Set(ids)]), { headers });
}
