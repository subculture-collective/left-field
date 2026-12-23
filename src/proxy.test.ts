import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getActiveRelease = vi.fn();
vi.mock("@/db/client", () => ({ getPool: () => ({}) }));
vi.mock("@/repositories/postgres", () => ({ PostgresSeatResearchRepository: class { public getActiveRelease = getActiveRelease; } }));

import { config, proxy } from "./proxy";

const request = (path: string): NextRequest => new NextRequest(`https://left-field.example${path}`);

describe("database page proxy", () => {
  beforeEach(() => { vi.stubEnv("WEB_DATABASE_URL", "postgres://web.invalid/db"); });
  afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); getActiveRelease.mockReset(); });

  it("lets a page through while the published release can be read", async () => {
    getActiveRelease.mockResolvedValue({});
    const response = await proxy(request("/methodology"));
    expect(response.status).toBe(200);
    expect(response.headers.get("x-middleware-next")).toBe("1");
  });

  it("answers 503 with the unavailable message and logs the route, never the connection", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    getActiveRelease.mockRejectedValue(Object.assign(new Error("connect ECONNREFUSED 10.0.0.9:5432"), { code: "ECONNREFUSED" }));
    const response = await proxy(request("/methodology"));
    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const body = await response.text();
    expect(body).toContain("Data temporarily unavailable");
    expect(body).not.toContain("10.0.0.9");
    expect(log.mock.calls).toEqual([[JSON.stringify({ event: "page_load_failed", route: "/methodology", code: "ECONNREFUSED" })]]);
  });

  it("serves the in-memory release in development without a database", async () => {
    vi.stubEnv("WEB_DATABASE_URL", ""); vi.stubEnv("DATABASE_URL", "");
    expect((await proxy(request("/methodology"))).status).toBe(200);
    expect(getActiveRelease).not.toHaveBeenCalled();
  });

  it("guards the Method page, the one page that reads the database", () => {
    expect(config.matcher.map((entry) => entry.source)).toEqual(["/methodology"]);
    // A prefetch does not render the page, so it must not reach the database either.
    expect(config.matcher.every((entry) => entry.missing.some((header) => header.key === "next-router-prefetch"))).toBe(true);
  });
});
