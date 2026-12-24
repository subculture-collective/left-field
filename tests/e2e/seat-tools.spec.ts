import { readFile } from "node:fs/promises";

import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { strFromU8, unzipSync } from "fflate";

import { assertBrowserGuards, installBrowserGuards, navigate } from "./browser-guards";

const NY14 = "seat_house_ny_14_current";
const PAGES = ["/", "/2027", "/mississippi-districts", "/priorities/seat_state_ms_lower_68_1", "/primary-votes", "/primary-votes?primary=ma-senate-2026&held=unopposed", "/priorities/seat_state_ny_lower_56_1/primary", "/shortlist", "/shortlist?area=P2511000", "/shortlist?area=P1714000&office=congress", "/new", "/ballot-access", "/ballot-access?office=state_house&route=signatures&sort=signatures", "/new?state=NY&kind=signed", "/priorities?state=NY", "/find?party=D&primary=under60&president=harris30&sort=primary_share", "/find?issue=wages&support=55&people=renters&share=30", "/find?area=C36047,C36081&party=D", "/research", "/research/example", "/congress", "/challengers", "/challengers?state=NY&sort=raised", "/outside-money", "/outside-money?year=2026&state=MI", "/may-open", "/may-open?group=eighty&lean=harris10", "/open-seat-primaries", "/open-seat-primaries?kind=safe&by=left", "/legislative-costs", "/legislative-costs?year=2026&chamber=state_house&kind=held", "/close-primaries", "/close-primaries?state=DE&who=member&sort=share", "/priorities/seat_state_ma_lower_25th-middlesex_1", "/new-members", "/new-members?kind=beat&sort=primary", "/endorsements", "/endorsements?by=dsa&kind=against&year=2026", "/member-money", "/member-money?party=all&from=energy&committee=HSIF", "/in-the-news", "/in-the-news?about=left&office=legislature", "/votes", "/votes?vote=h-israel-aid&side=against&seats=harris30", "/find?party=S", "/open-seats", "/open-seats?state=MA&party=all", "/special-elections", "/find?ballot=open&party=D&president=harris10&sort=harris", "/states/LA", "/priorities/seat_state_ms_upper_33_1/brief", "/priorities/seat_house_co_01_current", "/cities", "/find?area=P4260000", "/find?bill=medicare-for-all&signed=no&party=D&sort=signed", "/unions?state=PA&outcome=won", "/states", "/states/NY", "/states/NE", "/states/DC", "/find?place=springfield", "/issues", "/calendar", "/registered", "/tools", `/tools/campaign-math?seat=${NY14}`, `/tools/polling?seat=${NY14}`, "/tools/brief?q=ny14", "/tools/my-seats?q=ny14", "/tools/precincts?q=pa-10", "/tools/goals?q=ny14", "/priorities/seat_house_nc_04_current/goals", "/priorities/seat_house_pa_10_current/precincts?sort=behind", "/priorities/seat_house_la_02_current/precincts", `/compare?seats=${NY14}&seats=seat_house_pa_10_current&seats=seat_state_mo_lower_102_1`, `/priorities/${NY14}/brief`, "/priorities/seat_state_md_lower_26_1/brief", `/priorities/${NY14}`, "/priorities/seat_house_ca_12_current", "/priorities/seat_senate_md_1_current", "/priorities/seat_governor_md_current", "/priorities/seat_state_mo_lower_102_1", "/priorities/seat_state_ak_lower_10_1", "/priorities/seat_house_mi_07_current"];
/** A test has two minutes, so the sweeps go through the pages 15 at a time. */
const PARTS = Array.from({ length: Math.ceil(PAGES.length / 15) }, (_, part) => PAGES.slice(part * 15, (part + 1) * 15));

test.beforeEach(async ({ page }) => { installBrowserGuards(page); });
test.afterEach(async ({ page }, testInfo) => { await assertBrowserGuards(page, testInfo); });

test("finds seats, keeps the choices in the address and downloads the same list", async ({ page }) => {
  await navigate(page, "/find");
  await page.getByRole("link", { name: /Democrats who won a primary under 60%/ }).click();
  await expect(page).toHaveURL(/party=D&primary=under60&president=harris30/);
  const heading = page.locator(".finder-count h2");
  const presetCount = Number((await heading.innerText()).replace(/\D/g, ""));
  expect(presetCount).toBeGreaterThan(10);
  await page.getByRole("combobox", { name: "Office" }).selectOption("house");
  await page.getByRole("button", { name: "Show seats" }).click();
  await expect(page).toHaveURL(/chamber=house/);
  const count = Number((await heading.innerText()).replace(/\D/g, ""));
  expect(count).toBeGreaterThan(0);
  expect(count).toBeLessThan(presetCount);
  await expect(page.locator(".finder-table tbody tr")).toHaveCount(Math.min(50, count));

  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as CSV" }).click()]);
  const lines = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
  expect(lines[0]).toContain("seat_id");
  expect(lines).toHaveLength(count + 1);
});

test("follows one state's news, on the page and as a feed", async ({ page, request }) => {
  await navigate(page, "/states/NY");
  await page.getByRole("link", { name: /from the last 60 days|Follow New York/ }).click();
  await expect(page).toHaveURL(/\/new\?state=NY$/);
  await page.getByRole("combobox", { name: "Kind" }).selectOption({ label: "Registered to run" });
  await page.getByRole("button", { name: "Show news" }).click();
  await expect(page).toHaveURL(/state=NY&kind=registered/);
  const shown = await page.locator(".news-day .news-list > li").count(), feed = await request.get((await page.getByRole("link", { name: "Follow in a feed reader" }).getAttribute("href"))!);
  expect(feed.headers()["content-type"]).toContain("application/atom+xml");
  expect((await feed.text()).match(/<entry>/g) ?? []).toHaveLength(shown);
});

test("a state's counts open the seats behind them", async ({ page }) => {
  await navigate(page, "/states");
  await page.getByRole("rowheader", { name: "New York", exact: true }).getByRole("link").click();
  await expect(page).toHaveURL(/\/states\/NY$/);
  const row = page.getByRole("region", { name: "Seats by office" }).getByRole("row", { name: /State House/ }), link = row.getByRole("link").nth(3);
  const count = Number((await link.innerText()).replace(/\D/g, ""));
  await link.click();
  await expect(page).toHaveURL(/state=NY&chamber=state_house&party=D&primary=contested/);
  await expect(page.locator(".finder-count h2")).toHaveText(new RegExp(`^${count} `));
  await navigate(page, "/states/ny");
  await expect(page).toHaveURL(/\/states\/NY$/);
});

test("a county, city or town leads to the seats its residents vote for", async ({ page }) => {
  await navigate(page, "/");
  await page.getByRole("textbox", { name: /Start from your area/ }).fill("Dane County, WI");
  await page.getByRole("button", { name: "Sort its seats" }).click();
  await expect(page).toHaveURL(/\/shortlist\?area=C55025$/);
  // Every seat is in exactly one group, so the groups add up to the seats the finder lists for the same place.
  const number = (text: string) => Number(/[\d,]+/.exec(text)![0].replace(/,/g, ""));
  const all = number(await page.locator(".tool-hero .lede").innerText()), groups = await page.locator("[id^='group-'] small").allInnerTexts();
  expect(groups.length).toBeGreaterThan(2);
  expect(groups.reduce((sum, text) => sum + number(text), 0)).toBe(all);
  await page.locator("main").getByRole("link", { name: "filter the same seats yourself" }).click();
  await expect(page).toHaveURL(/\/find\?area=C55025$/);
  await expect(page.locator(".finder-count h2")).toContainText(`${all} `);
  await expect(page.locator(".finder-count h2")).toContainText("with voters in Dane County, WI");
  await expect(page.getByRole("columnheader", { name: "Voters in the area" })).toBeVisible();

  await page.getByRole("textbox", { name: /Add another place/ }).fill("Springfield");
  await page.getByRole("button", { name: "Add it" }).click();
  await page.locator("main").getByRole("link", { name: /Springfield, IL/ }).click();
  await expect(page).toHaveURL(/area=C55025%2CP1772000|area=C55025,P1772000/);
  await page.getByRole("list", { name: "Chosen places" }).getByRole("link", { name: /Remove/ }).first().click();
  await expect(page).toHaveURL(/area=P1772000$/);

  await navigate(page, `/priorities/${NY14}`);
  await page.locator("section").filter({ has: page.getByRole("heading", { name: "Where they live" }) }).getByRole("link", { name: "Queens County" }).click();
  await expect(page).toHaveURL(/\/find\?area=C36081$/);
});

test("filter forms follow links that change or clear the filters", async ({ page }) => {
  await navigate(page, "/find");
  await page.getByRole("link", { name: /Republican seats that backed abortion rights/ }).click();
  await expect(page.getByRole("combobox", { name: "Held by" })).toHaveValue("R");
  await expect(page.getByRole("combobox", { name: "Voted on" })).toHaveValue("abortion");
  await page.locator(".finder-actions").getByRole("link", { name: "Clear" }).click();
  await expect(page).toHaveURL(/\/find$/);
  await expect(page.getByRole("combobox", { name: "Held by" })).toHaveValue("");

  await navigate(page, "/?state=NY&q=nobody-has-this-name");
  await expect(page.getByRole("combobox", { name: "State" })).toHaveValue("NY");
  await page.locator("main").getByRole("link", { name: /Reset/ }).click();
  await expect(page.getByRole("combobox", { name: "State" })).toHaveValue("");
});

test("every small number in the example brief leads to a source, and every source is used", async ({ page }) => {
  await navigate(page, "/research/example");
  const used = await page.locator(".cite a").evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute("href")!.slice(1)))].sort());
  const listed = await page.locator(".example-sources > li").evaluateAll((items) => items.map((item) => item.id).sort());
  expect(listed.length).toBeGreaterThan(10);
  expect(used).toEqual(listed);
  for (const item of await page.locator(".example-sources > li").all()) expect(await item.getByRole("link").count()).toBeGreaterThan(0);
});

test("a workplace that voted on a union leads to the seats its city votes for", async ({ page }) => {
  await page.goto("/unions");
  await page.getByLabel("Search").fill("Dauphin County Library");
  await page.getByRole("button", { name: "Show elections" }).click();
  await expect(page).toHaveURL(/q=Dauphin/);
  await page.getByRole("link", { name: "Seats that Harrisburg, PA votes for" }).first().click();
  await page.getByRole("link", { name: "PA-10", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Where workers voted on a union" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Largest workplaces that voted a union in" })).toContainText("Dauphin County Library System");
});

test("a district's primary money leads to who paid for it", async ({ page }) => {
  await navigate(page, "/priorities/seat_house_co_01_current");
  await expect(page.getByRole("heading", { name: "Who has run against Diana DeGette" })).toBeVisible();
  await page.getByRole("link", { name: "Who is behind each group, and every payment" }).click();
  await expect(page).toHaveURL(/\/outside-money\?state=CO&year=2026#2026-CO01$/);
  const row = page.locator("[id='2026-CO01']");
  await expect(row).toContainText("Melat Kiros");
  await row.getByText("Every payment").click();
  await expect(row).toContainText(/Justice Democrats: \$[\d,.]+( million)? for Melat Kiros/);
});

test("a district's endorsements lead to their sources, and an endorser to its primaries", async ({ page }) => {
  await navigate(page, "/priorities/seat_house_co_01_current");
  await page.getByRole("link", { name: "Every endorsement here, with its source" }).click();
  await expect(page).toHaveURL(/\/endorsements\?state=CO&year=2026#2026-CO01$/);
  const row = page.locator("[id='2026-CO01']");
  await row.getByText("Sources").click();
  await expect(row.getByRole("link", { name: "SEIU" }).first()).toHaveAttribute("href", /^https?:/);
  await navigate(page, "/endorsements");
  await page.getByRole("region", { name: "Records: Groups on the left" }).getByRole("link", { name: "Democratic Socialists of America" }).click();
  await expect(page).toHaveURL(/by=dsa#list$/);
  await expect(page.getByRole("combobox", { name: "Endorser" })).toHaveValue("dsa");
});

test("challengers can be put in order and downloaded", async ({ page }) => {
  await navigate(page, "/challengers");
  await page.getByRole("combobox", { name: "Order" }).selectOption("raised");
  await page.getByRole("button", { name: "Show challenges" }).click();
  await expect(page).toHaveURL(/sort=raised/);
  const count = Number((await page.locator(".finder-count h3").innerText()).replace(/\D/g, ""));
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as CSV" }).click()]);
  expect((await readFile(await download.path(), "utf8")).trim().split(/\r?\n/)).toHaveLength(count + 1);
});

for (const [path, controls, show] of [
  ["/member-money", { "PACs of": "energy", Party: "all" }, "Show members"],
  ["/open-seats", { "Held by": "all", State: "CO" }, "Show seats"],
  ["/in-the-news", { About: "israel", Office: "house" }, "Show stories"],
  ["/votes", { Party: "R", Order: "crossed" }, "Show members"],
  ["/new-members", { Who: "open", State: "TX" }, "Show members"],
  ["/close-primaries", { State: "DE", "Who won": "member" }, "Show seats"],
] as const) test(`${path} keeps its choices in the address and downloads the same list`, async ({ page }) => {
  await navigate(page, path);
  for (const [name, value] of Object.entries(controls)) await page.getByRole("combobox", { name, exact: true }).selectOption(value);
  await page.getByRole("button", { name: show }).click();
  await expect(page).toHaveURL(new RegExp(Object.values(controls).map((value) => `=${value}`).join(".*") + "|" + Object.values(controls).reverse().map((value) => `=${value}`).join(".*")));
  const count = Number((await page.locator(".finder-count").first().getByRole("heading").innerText()).replace(/\D/g, ""));
  expect(count).toBeGreaterThan(0);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as CSV" }).click()]);
  expect((await readFile(await download.path(), "utf8")).trim().split(/\r?\n/)).toHaveLength(count + 1);
});

test("legislative costs can be cut to a year and compared with a plan", async ({ page }) => {
  await navigate(page, "/legislative-costs");
  await page.getByRole("combobox", { name: "Year" }).selectOption("2024");
  await page.getByRole("combobox", { name: "Kind of primary" }).selectOption("held");
  await page.getByRole("button", { name: "Show primaries" }).click();
  await expect(page).toHaveURL(/year=2024.*kind=held/);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as CSV" }).click()]);
  const rows = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/);
  expect(rows.slice(1).every((row) => /^2024,MA,/.test(row))).toBe(true);
  await navigate(page, "/tools/campaign-math?seat=seat_state_ma_lower_25th-middlesex_1");
  await expect(page.getByRole("link", { name: "What legislative primaries cost there" })).toHaveAttribute("href", "/legislative-costs");
});

test("a big primary leads to the districts nobody has tested, and to their precincts", async ({ page }) => {
  await navigate(page, "/primary-votes");
  await page.getByRole("link", { name: /U\.S\. Senate, Massachusetts, 2026/ }).click();
  await expect(page).toHaveURL(/primary=ma-senate-2026/);
  await page.getByRole("combobox", { name: "Office" }).selectOption("lower");
  await page.getByRole("combobox", { name: "Held by" }).selectOption("unopposed");
  await page.getByRole("button", { name: "Show seats" }).click();
  await expect(page).toHaveURL(/office=lower.*held=unopposed/);
  const count = Number((await page.locator(".finder-count h3").innerText()).replace(/\D/g, "")), rows = page.locator(".primary-votes-list tbody tr");
  expect(count).toBeGreaterThan(50);
  await expect(rows).toHaveCount(50);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as CSV" }).click()]);
  expect((await readFile(await download.path(), "utf8")).trim().split(/\r?\n/)).toHaveLength(count + 1);
  await rows.first().getByRole("link", { name: /place by place/ }).click();
  await expect(page).toHaveURL(/\/primary\?contest=ma-senate-2026$/);
  const table = page.locator(".primary-table tbody tr"), all = await table.count();
  expect(all).toBeGreaterThan(3);
  await page.getByRole("combobox", { name: "Order" }).selectOption({ label: "Highest share for Ed Markey" });
  await page.getByRole("button", { name: /^Show / }).click();
  await expect(page).toHaveURL(/sort=share-0/);
  await expect(table).toHaveCount(all);
});

test("House seats that may open can be cut to one group, and an older member's seat says so", async ({ page }) => {
  await navigate(page, "/may-open");
  await page.getByRole("combobox", { name: "Age and service" }).selectOption("eighty");
  await page.getByRole("button", { name: "Show seats" }).click();
  await expect(page).toHaveURL(/group=eighty/);
  const count = Number((await page.locator(".finder-count h3").innerText()).replace(/\D/g, "")), rows = page.locator(".leave-list tbody tr");
  expect(count).toBeGreaterThan(0);
  await expect(rows).toHaveCount(count);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as CSV" }).click()]);
  expect((await readFile(await download.path(), "utf8")).trim().split(/\r?\n/)).toHaveLength(count + 1);
  await navigate(page, (await rows.first().getByRole("link").getAttribute("href"))!);
  await expect(page.getByText(/House Democrats aged 80 or over did not run again \d+ times out of \d+/).first()).toBeVisible();
});

test("open House primaries can be cut to those the left backed, and price an open seat", async ({ page }) => {
  await navigate(page, "/open-seat-primaries");
  await page.getByRole("combobox", { name: "November" }).selectOption("safe");
  await page.getByRole("combobox", { name: "Candidates" }).selectOption("won");
  await page.getByRole("button", { name: "Show primaries" }).click();
  await expect(page).toHaveURL(/kind=safe.*by=won/);
  const count = Number((await page.locator(".finder-count h3").innerText()).replace(/\D/g, ""));
  await expect(page.locator(".open-races tbody tr")).toHaveCount(count);
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download as CSV" }).click()]);
  const rows = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/).slice(1);
  expect(rows.filter((row) => /^\d{4},[A-Z]{2},[^,]+,[^,]+,[^,]+,1,/.test(row))).toHaveLength(count);
  await navigate(page, "/tools/campaign-math?seat=seat_house_ny_14_current");
  await expect(page.getByRole("link", { name: "What it takes to win an open House seat" })).toHaveAttribute("href", "/open-seat-primaries");
});

test("a special election leads from its state and its seat to the dates", async ({ page, request }) => {
  await navigate(page, "/priorities/seat_state_ms_upper_33_1");
  await page.getByRole("link", { name: "Dates and candidates" }).click();
  await expect(page).toHaveURL(/\/special-elections#ms-upper-33$/);
  const row = page.locator("#ms-upper-33");
  await expect(row).toContainText("Mississippi Senate 33");
  const file = await request.get("/special-elections/special-elections.ics?race=ms-upper-33");
  expect(file.headers()["content-type"]).toContain("text/calendar");
  expect((await file.text()).match(/BEGIN:VEVENT/g)?.length).toBeGreaterThan(1);
});

test("a bill's count opens the members behind it", async ({ page }) => {
  await navigate(page, "/congress");
  const link = page.getByRole("region", { name: "Bills and how many members signed" }).getByRole("link", { name: /Democrats in safe seats did not sign, Medicare for All/ });
  const count = Number((await link.innerText()).replace(/\D/g, ""));
  await link.click();
  await expect(page).toHaveURL(/bill=medicare-for-all&signed=no/);
  await expect(page.locator(".finder-count h2")).toHaveText(new RegExp(`^${count} seats?$`));
  await expect(page.locator(".finder-table tbody tr").first()).toContainText("Not signed");
  await page.getByRole("combobox", { name: /^The member/ }).selectOption("yes");
  await page.getByRole("button", { name: "Show seats" }).click();
  await expect(page).toHaveURL(/signed=yes/);
  await expect(page.locator(".finder-table tbody tr").first()).toContainText("Signed");
});

test("an issue question leads to the seats that voted on it", async ({ page }) => {
  await navigate(page, "/issues");
  const question = page.locator("#MO-2024-a, .issue-topic li").first();
  await question.getByRole("link", { name: "See the seats" }).click();
  await expect(page).toHaveURL(/\/find\?.*issue=/);
  await expect(page.locator(".finder-table tbody tr").first()).toContainText("statewide");
});

test("what a Massachusetts district told its representative leads to that district", async ({ page }) => {
  await navigate(page, "/issues");
  const demand = page.locator("#instructions li").filter({ hasText: "For single-payer health care" }).first();
  await expect(demand).toContainText("Won in all of 31 votes");
  await demand.getByText("The districts").click();
  await demand.getByRole("link", { name: "25th Middlesex" }).click();
  await expect(page.getByRole("heading", { name: "What the district told its representative" })).toBeVisible();
  await expect(page.locator(".nearby-issues").first()).toContainText("85.1% voted for single-payer health care");
});

test("a seat's page opens both tools with that seat filled in", async ({ page }) => {
  await navigate(page, `/priorities/${NY14}`);
  for (const heading of ["What it took to win", "Who lives here", "Where else to look"]) await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  const next = page.getByRole("navigation", { name: "Work with this seat" });
  await next.locator('a[href^="/tools/campaign-math"]').click();
  await expect(page.getByRole("heading", { name: /What this primary takes/ })).toBeVisible();
  await expect(page.locator("main")).toContainText("NY-14");
});

test("a district's precincts can be searched, put in another order and downloaded", async ({ page }) => {
  await navigate(page, "/tools/precincts?q=pa-10");
  await page.getByRole("link", { name: /PA-10/ }).click();
  await expect(page).toHaveURL(/\/priorities\/seat_house_pa_10_current\/precincts$/);
  const table = page.getByRole("region", { name: "The district’s precincts" }), rows = table.locator("tbody tr"), heading = page.locator(".finder-count h2");
  await expect(table.getByRole("columnheader", { name: "Running total" })).toBeVisible();
  await expect(rows).toHaveCount(50);
  const count = Number((await heading.innerText()).replace(/\D/g, "")), votes = async (cell: number): Promise<number> => Number((await rows.first().locator("td").nth(cell).innerText()).replace(/\D/g, ""));
  const most = await votes(0);
  await page.getByRole("combobox", { name: "Order" }).selectOption("behind");
  await page.getByRole("button", { name: "Show precincts" }).click();
  await expect(page).toHaveURL(/sort=behind/);
  await expect(table.getByRole("columnheader", { name: "Running total" })).toHaveCount(0);
  expect(await votes(0)).toBeLessThanOrEqual(most);
  await page.getByRole("textbox", { name: "Search" }).fill("no such place");
  await page.getByRole("button", { name: "Show precincts" }).click();
  await expect(page.getByRole("heading", { name: /No precinct matches/ })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download all as CSV" }).click()]);
  expect((await readFile(await download.path(), "utf8")).trim().split(/\r?\n/).length).toBeGreaterThan(count);
});

test("a seat opens with one answer, and its brief gives both sides of it", async ({ page }) => {
  await navigate(page, "/priorities/seat_state_ny_lower_53_1");
  await expect(page.getByRole("heading", { name: "Nobody has tested the holder" })).toBeVisible();
  await page.getByRole("link", { name: "How the sorting works" }).click();
  await expect(page).toHaveURL(/\/shortlist#rules$/);
  await navigate(page, `/priorities/${NY14}/brief`);
  const answer = page.locator(".brief-case");
  await expect(answer.getByRole("heading", { name: "What the rules say: look at this one first" })).toBeVisible();
  for (const side of ["For", "Against"]) await expect(answer.getByRole("heading", { name: side, exact: true })).toBeVisible();
});

test("ticked seats open side by side, and a search adds another", async ({ page }) => {
  await navigate(page, "/find?q=ny+14");
  await page.getByRole("checkbox", { name: /^Choose NY-14,/ }).check();
  await page.getByRole("checkbox", { name: /^Choose NY House 14,/ }).check();
  await page.getByRole("button", { name: "Compare ticked seats" }).click();
  await expect(page).toHaveURL(/\/compare\?seats=.+&seats=.+/);
  await expect(page.locator(".compare-table thead th")).toHaveCount(2);
  await expect(page.getByRole("heading", { name: "Where they differ most" })).toBeVisible();
  await page.getByRole("searchbox", { name: "Add a seat" }).fill("PA-10");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: /^PA-10/ }).click();
  await expect(page.locator(".compare-table thead th")).toHaveCount(3);
  await page.getByRole("link", { name: "Remove PA-10" }).click();
  await expect(page.locator(".compare-table thead th")).toHaveCount(2);
});

test("a brief keeps what is typed, saves it to a file, makes a Word copy and prints what is missing", async ({ page }) => {
  await navigate(page, "/tools/brief");
  await page.getByRole("searchbox", { name: "Which seat?" }).fill("NY-14");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: /^NY-14/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "NY-14" })).toBeVisible();
  await page.getByRole("textbox", { name: "Should we run here?" }).fill("Not this time.");
  await expect(page.locator(".brief-bar")).toContainText("1 of 5");
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("textbox", { name: "Should we run here?" })).toHaveValue("Not this time.");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save notes to a file" }).click()]);
  const saved = await readFile(await download.path(), "utf8");
  expect(saved).toContain("Not this time.");
  const [word] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download for Word" }).click()]);
  expect(word.suggestedFilename()).toMatch(/\.docx$/);
  const text = strFromU8(unzipSync(new Uint8Array(await readFile(await word.path())))["word/document.xml"]);
  for (const expected of ["NY-14", "Not this time.", "Not researched yet"]) expect(text).toContain(expected);
  expect(text).not.toContain("Save notes to a file");
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".brief-case")).toBeVisible();
  await expect(page.getByText("Not this time.", { exact: true }).last()).toBeVisible();
  await expect(page.locator(".brief-hours-table")).toContainText("Not researched yet");
  await expect(page.locator(".brief-note:visible")).toHaveCount(1);
  await expect(page.locator(".brief-bar")).toBeHidden();
  await expect(page.locator(".masthead")).toBeHidden();
  await page.emulateMedia({ media: "screen" });
});

test("kept seats stay in this browser, take notes, and say what changed", async ({ page }) => {
  await navigate(page, `/priorities/${NY14}`);
  await page.getByRole("button", { name: "Keep this seat NY-14" }).click();
  await expect(page.getByRole("button", { name: "Kept NY-14" })).toHaveAttribute("aria-pressed", "true");

  await navigate(page, "/find?q=pa+10");
  await page.getByRole("checkbox", { name: /^Choose PA-10,/ }).check();
  await page.getByRole("button", { name: "Keep ticked seats" }).click();
  await page.locator(".keep-said").getByRole("link", { name: "See your seats" }).click();
  await expect(page).toHaveURL(/\/tools\/my-seats$/);
  await expect(page.getByRole("heading", { name: "Nothing has changed since you last looked" })).toBeVisible({ timeout: 30_000 });
  const rows = page.locator(".watch-list>li"), pa = rows.filter({ has: page.getByRole("link", { name: "PA-10", exact: true }) });
  await expect(rows).toHaveCount(2);
  await pa.getByRole("textbox", { name: "Next step" }).fill("Call the county chair");
  await pa.getByRole("combobox", { name: "Where it stands" }).selectOption("Talking to a candidate");

  // An older reading of the seat, as a later visit would find it.
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem("left-field-seats-v1")!) as { seats: { id: string; seen: { holder: string; newsThrough: string } }[] };
    for (const seat of list.seats) if (seat.id.includes("_pa_")) seat.seen.holder = "Somebody Else"; else seat.seen.newsThrough = "2026-01-01";
    localStorage.setItem("left-field-seats-v1", JSON.stringify(list));
  });
  const bodies: string[] = [];
  page.on("request", (request) => { if (request.method() === "POST") bodies.push(request.postData() ?? ""); });
  await page.reload({ waitUntil: "networkidle" });
  await expect(page.getByRole("heading", { name: "What changed in 2 seats" })).toBeVisible();
  await expect(page.locator(".watch-news li").filter({ hasText: "In the news:" })).toHaveCount(3);
  await expect(page.locator(".watch-news")).toContainText("It was Somebody Else.");
  await expect(pa.getByRole("textbox", { name: "Next step" })).toHaveValue("Call the county chair");
  expect(bodies.join("")).not.toContain("county chair");
  await page.getByRole("button", { name: "I have read these" }).click();
  await expect(page.getByRole("heading", { name: "Nothing has changed since you last looked" })).toBeVisible();

  const [dates] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Put the dates in my calendar" }).click()]);
  expect(await readFile(await dates.path(), "utf8")).toContain("BEGIN:VEVENT");
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save the list to a file" }).click()]);
  const file = await saved.path();
  for (const name of ["PA-10", "NY-14"]) await page.getByRole("button", { name: `Remove ${name}` }).click();
  await expect(page.getByRole("heading", { name: "No seats yet" })).toBeVisible();
  await page.getByLabel("Open a saved list").setInputFiles({ name: "seats.json", mimeType: "application/json", buffer: await readFile(file) });
  await expect(rows).toHaveCount(2);
  await expect(pa.getByRole("textbox", { name: "Next step" })).toHaveValue("Call the county chair");
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(results.violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map((node) => node.target.join(" ")).join(", ")}`)).toEqual([]);
});

test("a plan's votes to win can be split over the district's precincts", async ({ page }) => {
  await navigate(page, "/tools/campaign-math?seat=seat_state_ny_lower_53_1");
  await page.getByRole("textbox", { name: "Votes expected in this race" }).fill("12000");
  await expect(page).toHaveURL(/turnout=12000/);
  await page.getByRole("link", { name: "Split this goal over the district’s precincts" }).click();
  await expect(page).toHaveURL(/\/goals\?race=primary&turnout=12000/);
  const goal = Number((await page.getByRole("textbox", { name: "Votes you need" }).inputValue()).replace(/\D/g, ""));
  expect(goal).toBeGreaterThan(6000);
  await page.getByRole("textbox", { name: "Votes you need" }).fill("6,500");
  await page.getByRole("button", { name: "Split the goal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Where 6,500 votes could come from/ })).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Download all as CSV" }).click()]);
  const [header, ...rows] = (await readFile(await download.path(), "utf8")).trim().split(/\r?\n/), column = header!.split(",").indexOf("goal");
  expect(column).toBeGreaterThan(0);
  expect(rows.reduce((sum, row) => sum + Number(row.match(/("[^"]*"|[^,]*)(,|$)/g)![column]!.replace(/\D/g, "")), 0)).toBe(6500);
});

test("campaign math recalculates, keeps the plan in the address and reopens it", async ({ page }) => {
  await navigate(page, `/tools/campaign-math?seat=${NY14}`);
  const votes = page.locator(".plan-win strong"), before = await votes.innerText();
  await page.getByRole("textbox", { name: "Votes expected in this race" }).click();
  await page.keyboard.type("90,000");
  await expect(votes).not.toHaveText(before);
  await expect(page).toHaveURL(/turnout=90000/);
  const after = await votes.innerText();
  await page.reload({ waitUntil: "networkidle" });
  await expect(votes).toHaveText(after);
  await page.getByRole("textbox", { name: "Votes expected in this race" }).fill("60000");
  await expect(page).toHaveURL(/turnout=60000/);
  await page.getByRole("radio", { name: "General election" }).check();
  await expect(page.getByRole("heading", { name: /What this general election takes/ })).toBeVisible();
});

test("the poll kit plans, drafts a questionnaire and keeps both in the browser", async ({ page }) => {
  await navigate(page, `/tools/polling?seat=${NY14}`);
  await expect(page.getByRole("heading", { name: "Check your sample against real votes" })).toBeVisible();
  const requests: string[] = [];
  page.on("request", (request) => { if (request.method() !== "GET") requests.push(request.url()); });
  await page.getByRole("button", { name: "2. Questionnaire" }).click();
  const list = page.getByRole("heading", { name: /^Your questionnaire \(/ });
  await expect(list).toBeVisible();
  const drafted = await list.innerText();
  await page.getByRole("button", { name: "Use “U.S. House” as the office" }).click();
  await expect(page.getByRole("textbox", { name: "Office" })).toHaveValue("U.S. House");
  await page.reload({ waitUntil: "networkidle" });
  await page.getByRole("button", { name: "2. Questionnaire" }).click();
  await expect(list).toHaveText(drafted);
  expect(requests).toEqual([]);
});

test("the planning tools tell the visit tracker to stand down", async ({ page }) => {
  for (const path of [`/tools/campaign-math?seat=${NY14}`, "/tools/my-seats", "/tools/polling", `/priorities/${NY14}/goals`]) {
    await navigate(page, path);
    expect(await page.evaluate(() => (window as unknown as { __subcultRybbit?: boolean }).__subcultRybbit), path).toBe(true);
  }
  await navigate(page, "/tools");
  expect(await page.evaluate(() => (window as unknown as { __subcultRybbit?: boolean }).__subcultRybbit)).toBeUndefined();
});

test("serves the filing calendar as a calendar file", async ({ page, request }) => {
  await navigate(page, "/calendar");
  await expect(page.getByRole("heading", { name: "Next to close" })).toBeVisible();
  const all = await request.get("/calendar/filing-deadlines.ics"), one = await request.get("/calendar/filing-deadlines.ics?state=KY");
  expect(all.headers()["content-type"]).toContain("text/calendar");
  const events = async (response: typeof all) => ((await response.text()).match(/BEGIN:VEVENT/g) ?? []).length;
  expect(await events(all)).toBeGreaterThan(50);
  expect(await events(one)).toBeGreaterThan(0);
  expect(await events(one)).toBeLessThan(5);
});

for (const [part, paths] of PARTS.entries()) test(`the seat pages and tools fit the viewport, part ${part + 1}`, async ({ page }) => {
  for (const path of paths) {
    const response = await navigate(page, path);
    expect(response?.status(), path).toBe(200);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), path).toBeLessThanOrEqual(0);
  }
});

for (const [part, paths] of PARTS.entries()) test(`@a11y has no detectable WCAG A/AA violations on the seat pages and tools, part ${part + 1}`, async ({ page }) => {
  for (const path of paths) {
    await navigate(page, path);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map(({ id, nodes }) => `${id}: ${nodes.slice(0, 3).map((node) => node.target.join(" ")).join(", ")} (${nodes.length})`), path).toEqual([]);
  }
});
