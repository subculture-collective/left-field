import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { assertBrowserGuards, installBrowserGuards, navigate } from "./browser-guards";

const profilePath = process.env.E2E_MAP_PROFILE_PATH;
test.beforeEach(async ({ page }) => {
  installBrowserGuards(page);
});

test.afterEach(async ({ page }, testInfo) => {
  await assertBrowserGuards(page, testInfo);
});

test.beforeEach(() => {
  if (!profilePath) throw new Error("E2E_MAP_PROFILE_PATH is required for the mandatory Task13 gate");
});

test("browses the seeded nationwide record and public ledger routes", async ({ page }) => {
  for (const [path, heading] of [["/", "Where the field bends."], ["/browse", "Browse the active record"], [profilePath!, "Synthetic 0"], ["/sources", "What we have, and what we do not."], ["/methodology", "How the Priority Index works"], ["/outcomes", "How the index did in 2026"], ["/about", "Who publishes this"]] as const) {
    const response = await navigate(page, path);
    expect(response?.status(), path).toBeLessThan(500);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    if (path === "/browse") await expect(page.getByRole("region", { name: /Scroll horizontally to view all columns/ }).first()).toBeVisible();
  }
});

test("shows empty, invalid, and missing-record states without server failures", async ({ page }) => {
  await navigate(page, "/browse?stateCode=ZZ");
  await expect(page.getByRole("heading", { name: "No records match these factual filters." })).toBeVisible();
  await navigate(page, "/browse?stateCode=not-a-state");
  await expect(page.getByRole("status")).toContainText("every record is shown");
  await expect(page.locator(".browse-table caption")).toContainText("Showing 1–50 of");
});

test("answers 404 for unknown seats and briefs, with share images and security headers", async ({ page, request }) => {
  for (const path of ["/seats/seat_missing", "/seats/nope", "/priorities/nope"]) expect((await request.get(path)).status(), path).toBe(404);
  await navigate(page, "/about");
  for (const path of ["/", "/browse", "/priorities", "/map", "/about", "/methodology", "/sources", "/outcomes", profilePath!]) {
    const response = await request.get(path);
    const headers = response.headers();
    expect(headers["content-security-policy"], path).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"], path).toBe("nosniff");
    expect(headers["x-frame-options"], path).toBe("DENY");
    expect(headers["referrer-policy"], path).toBe("no-referrer");
    expect(headers["x-powered-by"], path).toBeUndefined();
    expect((await response.text()).match(/property="og:image"/g), path).toHaveLength(1);
  }
});

test("pages the browse table both ways and says which rows are shown", async ({ page }) => {
  await navigate(page, "/browse?sort=district");
  const caption = page.locator(".browse-table caption");
  await expect(caption).toContainText(/^Showing 1–50 of \d+/);
  const links = page.getByRole("navigation", { name: "Browse records" });
  await expect(links.getByRole("link", { name: /Previous/ })).toHaveCount(0);
  const firstRow = await page.locator(".browse-table tbody tr").first().innerText();
  await links.getByRole("link", { name: /Next 50/ }).click();
  await expect(caption).toContainText(/^Showing 51–100 of/);
  await links.getByRole("link", { name: /Next 50/ }).click();
  await expect(caption).toContainText(/^Showing 101–150 of/);
  await links.getByRole("link", { name: /Previous 50/ }).click();
  await expect(caption).toContainText(/^Showing 51–100 of/);
  await links.getByRole("link", { name: /Previous 50/ }).click();
  await expect(caption).toContainText(/^Showing 1–50 of/);
  await expect(page.locator(".browse-table tbody tr").first()).toHaveText(firstRow, { useInnerText: true });
});

test("offers only coming elections and never calls 2026 the next one", async ({ page }) => {
  await navigate(page, "/?cycle=2026&evidence=any");
  const cycle = page.getByRole("combobox", { name: "Next election" });
  await expect(cycle).toHaveValue("");
  await expect(cycle.locator("option")).toContainText(["Any year", "2027 elections", "2028 elections"]);
  await expect(cycle.locator("option", { hasText: "2026" })).toHaveCount(0);
  await expect(page.locator(".priority-list")).not.toContainText("next election 2026");
  await cycle.selectOption("2027");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page).toHaveURL(/cycle=2027/);
  await expect(page.locator(".priority-entry").first()).toContainText("next election 2027");
  await navigate(page, "/?chamber=house");
  await expect(page.locator(".priority-entry").first()).toContainText(/2026(:| result not retained)/);

  await navigate(page, "/map");
  const toggle = page.getByRole("checkbox", { name: "Only seats on the 2026 ballot" });
  await toggle.check();
  await expect(toggle).toBeChecked();
});

test("keeps default address lookup disabled and exposes the correction entry point", async ({ page }) => {
  const addressRequests: string[] = [];
  page.on("request", request => { if (request.url().includes("/api/address/")) addressRequests.push(request.url()); });
  await navigate(page, "/lookup");
  await expect(page.getByRole("heading", { name: "Address lookup is not enabled here" })).toBeVisible();
  await expect(page.getByLabel("Street address")).toHaveCount(0);
  expect(addressRequests).toEqual([]);
  await navigate(page, "/corrections");
  await expect(page.getByRole("heading", { name: "Corrections are not enabled here" })).toBeVisible();
});

test("renders the seeded map and keyboard-accessible profile tables", async ({ page }) => {
  await navigate(page, profilePath!);
  const map = page.getByRole("region", { name: "District boundary" });
  await expect(map.locator("svg")).toBeVisible();
  await expect(map.locator("path")).toHaveAttribute("d", /^M/);
  const tables = page.locator(".record-section .table-wrap");
  expect(await tables.count()).toBeGreaterThan(0);
  for (let index = 0; index < await tables.count(); index++) {
    await expect(tables.nth(index)).toHaveAttribute("tabindex", "0");
    await expect(tables.nth(index)).toHaveAttribute("aria-label", /Scroll horizontally to view all columns\.$/);
  }
});

test("@a11y has no detectable WCAG A/AA violations across nationwide routes", async ({ page }) => {
  for (const path of ["/", "/browse", "/sources", "/methodology", "/about", "/lookup", profilePath!]) {
    await navigate(page, path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations, path).toEqual([]);
  }
});
