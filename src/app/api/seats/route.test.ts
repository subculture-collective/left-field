import { describe, expect, it } from "vitest";

import { WATCH_LIMIT, type WatchReply } from "@/lib/watch-list";

import { POST } from "./route";

const ask = (body: string) => POST(new Request("https://left-field.subcult.tv/api/seats", { method: "POST", headers: { "content-type": "application/json" }, body }));

describe("POST /api/seats", () => {
  it("answers with today's facts and is never stored by a cache", async () => {
    const response = await ask(JSON.stringify({ seats: ["seat_house_pa_10_current", "seat_house_pa_10_current"] })), reply = await response.json() as WatchReply;
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(reply.seats).toHaveLength(1);
  });
  it.each(["", "nonsense", "null", "{}", '{"seats":"seat_house_pa_10_current"}', '{"seats":[1]}', JSON.stringify({ seats: Array.from({ length: WATCH_LIMIT + 1 }, (_, index) => `s${index}`) })])("refuses %.40s", async (body) => { expect((await ask(body)).status).toBe(400); });
  it("refuses a body that is too large", async () => { expect((await ask(JSON.stringify({ seats: ["x".repeat(20_000)] }))).status).toBe(413); });
});
