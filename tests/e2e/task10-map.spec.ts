import { expect, test } from "@playwright/test";

const mapPath = process.env.E2E_MAP_PROFILE_PATH;

// No page draws this boundary any more. The production monitor still reads the route to check the stored maps.
test("serves the released district boundary with its hash and a year of caching", async ({ request }) => {
  if (!mapPath) throw new Error("E2E_MAP_PROFILE_PATH is required for mandatory Task10 coverage");
  const response = await request.get(mapPath);
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["content-type"]).toContain("application/geo+json");
  expect(headers["cache-control"]).toBe("public, max-age=31536000, immutable");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers.etag).toMatch(/^"[a-f0-9]{64}"$/);
  expect(await response.json()).toMatchObject({ type: "Feature", properties: {}, geometry: { type: "MultiPolygon" } });
  expect((await request.get(`${mapPath}_missing`)).status()).toBe(404);
});
