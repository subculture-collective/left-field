import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemorySeatResearchRepository } from "@/repositories/in-memory";
import { canonicalManifest } from "@/data/canonical-manifest";
import type { SeatResearchRepository } from "@/domain/repository";

import { pageFailureCode } from "./page-failure";
import { loadPublishedRelease } from "./server-data";

const refused = Object.assign(new Error("connect ECONNREFUSED 10.0.0.9:5432"), { code: "ECONNREFUSED" });
const down = (): SeatResearchRepository => Object.assign(new InMemorySeatResearchRepository(canonicalManifest), { getActiveRelease: async () => { throw refused; } });

describe("a page whose database read fails", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs one line with the route and code, and nothing about the connection", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(loadPublishedRelease("/methodology", down())).resolves.toEqual({ ok: false, code: "unavailable" });
    expect(log.mock.calls).toEqual([[JSON.stringify({ event: "page_load_failed", route: "/methodology", code: "ECONNREFUSED" })]]);
  });

  it("reads only the published release", async () => {
    const { id, label, sourceCutoff } = canonicalManifest.release;
    await expect(loadPublishedRelease("/methodology", new InMemorySeatResearchRepository(canonicalManifest))).resolves.toEqual({ ok: true, value: { id, label, sourceCutoff } });
  });

  it("names a failure without repeating its message", () => {
    expect(pageFailureCode(Object.assign(new Error('password authentication failed for user "web"'), { code: "28P01" }))).toBe("28P01");
    expect(pageFailureCode(new Error("timeout exceeded when trying to connect"))).toBe("TIMEOUT");
    expect(pageFailureCode(Object.assign(new Error("x"), { code: "host db.internal:5432" }))).toBe("Error");
    expect(pageFailureCode("db.internal")).toBe("UNKNOWN");
  });
});
