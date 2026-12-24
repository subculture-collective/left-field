import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { newsWords, papersWords, SeatHeadlines } from "@/components/headlines";
import raw from "@/rapid-acquisition/member-news.json";
import { addArticle, type Article, bareHeadline, capStories, isCopy, newsIndex, type NewsPerson, type NewsStory, peopleIn, sameEvent, subjectsOf, underFire } from "@/rapid-acquisition/member-news";

import { build, fileText, type MemberNewsFile, toRead } from "../../scripts/build-member-news";
import { findNews, NEWS_THROUGH, newsCoverageCsv, newsCsv, newsDigest, newsForSeat, newsMembers, newsMiddle, newsQuerySearch, onTheSpot, parseNewsQuery, sayingGoodbye, storiesAbout } from "./member-news";
import { newsRoster } from "./news-roster";
import { seatFacts } from "./seat-facts";

const person = (key: string, name: string, chamber: NewsPerson["chamber"], variants: readonly string[] = []): NewsPerson => ({ key, name, state: key.slice(0, 2), federal: chamber !== "legislature", democratic: true, chamber, family: name.toLowerCase().split(" ").at(-1)!, variants: [name.toLowerCase(), ...variants] });
const PEOPLE = [person("NY/rosa-quill", "Rosa Quill", "house"), person("NY/jose-marsh", "Jose Marsh", "legislature"), person("OH/dana-field", "Dana Field", "legislature"), ...["Ann", "Bea", "Cy", "Dee", "Ed", "Fay", "Gus"].map((first) => person(`TX/${first.toLowerCase()}-stone`, `${first} Stone`, "legislature")), person("TX/hal-stone", "Hal Stone", "house")];
const INDEX = newsIndex(PEOPLE);
const found = (title: string, summary = ""): readonly string[] => peopleIn(INDEX, { title, summary }).map(({ person: at }) => PEOPLE[at]!.key);

describe("whom a story is about", () => {
  it("takes a member of Congress by full name and a word about politics", () => {
    expect(found("Rosa Quill votes against the farm bill in Congress")).toEqual(["NY/rosa-quill"]);
    expect(found("Rosa Quill opens a bakery on Main Street")).toEqual([]);
    expect(found("The rosa quill is a flower Congress likes")).toEqual([]);
  });
  it("takes a title and a family name that one member alone has", () => {
    expect(found("Rep. Quill wants answers on the airport")).toEqual(["NY/rosa-quill"]);
    expect(found("Sen. Quill wants answers on the airport")).toEqual([]);
    expect(found("Rep. Stone wants answers on the airport")).toEqual([]);
  });
  it("asks more of a legislator", () => {
    expect(found("Dana Field says voters want change")).toEqual([]);
    expect(found("State Rep. Dana Field says voters want change")).toEqual(["OH/dana-field"]);
    expect(found("Dana Field, an Ohio lawmaker, says voters want change")).toEqual(["OH/dana-field"]);
    expect(found("Former U.S. Rep. Jose Marsh of New York dies at 88", "He served in the legislature before Congress.")).toEqual([]);
  });
  it("asks more of a family name eight people here share", () => {
    expect(found("Hal Stone speaks about the election")).toEqual([]);
    expect(found("Hal Stone speaks about the election in Texas")).toEqual(["TX/hal-stone"]);
  });
  it("says whether the headline or the summary named them", () => {
    expect(peopleIn(INDEX, { title: "House passes the farm bill", summary: "Rep. Rosa Quill voted no." })).toMatchObject([{ inHeadline: false, how: "title" }]);
    for (const title of ["Quill votes no on the farm bill", "Why Quill and Stone voted no"]) expect(peopleIn(INDEX, { title, summary: "Rep. Rosa Quill voted no." }), title).toMatchObject([{ inHeadline: true }]);
    // Not every Quill is this one, and a quill is also a feather.
    for (const title of ["Hal Quill votes no on the farm bill", "House passes bill with a quill pen"]) expect(peopleIn(INDEX, { title, summary: "Rep. Rosa Quill voted no." }), title).toMatchObject([{ inHeadline: false }]);
    expect(peopleIn(INDEX, { title: "Quill votes no", summary: "Rep. Rosa Quill voted no, and so did Hal Quill." })).toMatchObject([{ inHeadline: false }]);
  });
});

describe("who is on the receiving end", () => {
  it.each([
    ["Rival slams Rep. Rosa Quill over stock trades"], ["Rosa Quill faces ethics complaint"], ["State Rep. Quill indicted on fraud charges"], ["Protest outside Rosa Quill’s office"], ["House opens investigation into Rep. Rosa Quill"], ["Rosa Quill under fire for vote"],
  ])("%s", (title) => expect(underFire(title, "quill")).toBe(true));
  it.each([
    ["Rosa Quill slams rival over stock trades"], ["Man arrested after threatening Rep. Rosa Quill"], ["No charges for Rosa Quill after investigation"], ["Ethics panel drops complaint against Rosa Quill"], ["Governor condemns probe into Rosa Quill"], ["Rosa Quill calls for investigation into airport"], ["Former aide to Rep. Quill indicted on fraud charges"], ["Group with close ties to Rosa Quill sparks outrage"],
  ])("not: %s", (title) => expect(underFire(title, "quill")).toBe(false));
});

describe("what a story is about", () => {
  it("reads words, and capitals where they matter", () => {
    expect(subjectsOf("Quill won’t seek reelection", "")).toEqual(["race", "leaving"]);
    expect(subjectsOf("AIPAC spends against Quill", "")).toEqual(["israel", "money"]);
    expect(subjectsOf("Quill visits ICE jail", "")).toEqual(["immigration"]);
    expect(subjectsOf("Quill slips on ice", "")).toEqual([]);
  });
});

const article = (date: string, title: string, domain: string, url = `https://${domain}/${date}/${title.length}`): Article => ({ date, title, domain, url, summary: "" });
const quill = [{ person: PEOPLE[0]!, inHeadline: true }];
describe("one event, one row", () => {
  it("puts papers with the same news together and counts each once", () => {
    const stories: NewsStory[] = [];
    expect(addArticle(stories, article("2026-10-01", "Rep. Rosa Quill indicted on wire fraud charges", "one.com"), quill)).toEqual(["NY/rosa-quill"]);
    expect(addArticle(stories, article("2026-10-02", "Rosa Quill indicted on federal wire fraud charges - Two", "two.com"), quill)).toEqual([]);
    addArticle(stories, article("2026-10-02", "Rosa Quill indicted on fraud and wire charges, papers show", "two.com"), quill);
    addArticle(stories, article("2026-10-03", "Rosa Quill opens new office in the Bronx", "one.com"), quill);
    expect(stories.map(({ t, n, f }) => [t, n, f])).toEqual([["Rep. Rosa Quill indicted on wire fraud charges", 2, ["NY/rosa-quill"]], ["Rosa Quill opens new office in the Bronx", 1, undefined]]);
  });
  it("shows the headline most papers printed", () => {
    const stories: NewsStory[] = [], other = "Rosa Quill clashes with Senate leaders over farm bill vote";
    for (const [at, title] of ["Rosa Quill to talk with Senate leaders about farm bill vote", other, `${other} | Daily`, "House and Senate leaders clash over farm bill vote"].entries()) addArticle(stories, article("2026-10-01", title, `paper${at}.com`), at === 3 ? [{ ...quill[0]!, inHeadline: false }] : quill);
    expect(stories).toHaveLength(1); expect(stories[0]).toMatchObject({ t: other, o: "paper1.com", n: 4 });
  });
  it("does not count an article again when its paper lists it again", () => {
    const stories: NewsStory[] = [], title = "Rosa Quill booed at Pride parade in Queens";
    addArticle(stories, article("2026-07-01", title, "one.com"), quill);
    expect(addArticle(stories, article("2026-09-01", title, "one.com", "https://one.com/again"), quill)).toEqual([]);
    expect(stories).toHaveLength(1); expect(stories[0]).toMatchObject({ d: "2026-07-01", n: 1 });
  });
  it("needs half of the articles before it says somebody is on the receiving end", () => {
    const stories: NewsStory[] = [];
    for (const [at, title] of ["Rosa Quill votes against Senate farm bill deal", "Farmers slam Rosa Quill, who votes against Senate farm bill deal", "Quill: why Rosa Quill votes against Senate farm bill deal"].entries()) addArticle(stories, article("2026-10-01", title, `paper${at}.com`), quill);
    expect(stories).toHaveLength(1); expect(stories[0]!.f).toBeUndefined();
  });
  it("knows the same event by its words, and strips the paper’s name", () => {
    expect(sameEvent("Quill indicted on wire fraud charges", "Rep. Quill charged with wire fraud, indicted Tuesday", new Set(["quill"]))).toBe(true);
    expect(sameEvent("Quill opens office", "Quill indicted on wire fraud charges", new Set(["quill"]))).toBe(false);
    expect(bareHeadline("Quill indicted on wire fraud charges | The Daily Paper")).toBe("Quill indicted on wire fraud charges");
    expect(bareHeadline("Quill indicted on wire fraud charges -")).toBe("Quill indicted on wire fraud charges");
  });
  it("leaves out copies, governments and sites that argue for a side", () => {
    for (const site of ["prnewswire.com", "www.townhall.com", "quill.house.gov", "news.wn.com"]) expect(isCopy(site), site).toBe(true);
    for (const site of ["nytimes.com", "wbur.org", "texastribune.org"]) expect(isCopy(site), site).toBe(false);
  });
  it("keeps the newest, the widest and the ones on watched subjects, for six months", () => {
    const row = (d: string, n: number, more: Partial<NewsStory> = {}): NewsStory => ({ d, t: `Story of ${d} ${n}`, u: `https://a.com/${d}/${n}`, o: "a.com", n, w: ["NY/rosa-quill"], ...more });
    const all = [row("2026-01-01", 99), row("2026-08-01", 50), row("2026-08-02", 1, { s: ["israel"] }), row("2026-08-03", 1), ...Array.from({ length: 28 }, (_, at) => row(`2026-11-${String(at + 1).padStart(2, "0")}`, 2))], kept = capStories(all, "2026-12-20").map(({ d }) => d);
    expect(kept).toContain("2026-08-01"); expect(kept).toContain("2026-08-02"); expect(kept).not.toContain("2026-08-03"); expect(kept).not.toContain("2026-01-01"); expect(kept).toHaveLength(17);
    expect(capStories(all, "2026-11-28").length).toBe(17);
    expect(capStories([row("2026-08-03", 1), ...Array.from({ length: 30 }, (_, at) => row("2026-12-19", at + 1))], "2026-12-20")).toHaveLength(30);
  });
});

it("lists the new stories somebody has to read, as text and not as markup", () => {
  const row: NewsStory = { d: "2026-12-16", t: "Ask `@somebody` why Quill is under fire", u: "https://a.com/1", o: "a.com", n: 2, w: ["NY/rosa-quill"], f: ["NY/rosa-quill"] }, text = toRead([row, { ...row, d: "2026-12-13" }, { ...row, f: undefined }], "2026-12-13");
  expect(text).toContain("```text\n2026-12-16  NY/rosa-quill\n    Ask @somebody why Quill is under fire (a.com, 2 papers)\n```");
  expect(toRead([], "2026-12-13")).toContain("Nobody in the new weeks.");
});

it("gives the same file for two weeks read at once and one after the other", async () => {
  const start: MemberNewsFile = { source: "", from: "2026-11-30", through: "2026-11-29", weeks: [], counts: {}, stories: [] };
  const news: Record<string, readonly string[]> = { "2026-12-04": ["Rep. Alexandria Ocasio-Cortez indicted a nation in floor speech, critics say"], "2026-12-06": ["Alexandria Ocasio-Cortez opens Senate campaign in the Bronx", "Alexandria Ocasio-Cortez visits Queens hospital with Congress members"], "2026-12-07": ["Alexandria Ocasio-Cortez opens her Senate campaign in Bronx rally", "Rep. Alexandria Ocasio-Cortez rides the ferry to Staten Island"] };
  const read = async (date: string) => (news[date] ?? []).map((title, at) => article(date, title, `paper${date.slice(-1)}${at}.com`));
  const once = await build(start, "2026-12-13", read), twice = await build(JSON.parse(fileText(await build(start, "2026-12-06", read))) as MemberNewsFile, "2026-12-13", read);
  expect(fileText(twice)).toBe(fileText(once));
  expect(once.counts["NY/alexandria-ocasio-cortez"]).toEqual([3, 1]); expect(once.stories.find(({ t }) => t.includes("opens Senate"))).toMatchObject({ d: "2026-12-06", n: 2 });
});

/** A weekly job rewrites the file, so these hold for any week. */
describe("the file", () => {
  it("has whole weeks, Monday to Sunday, without a gap", () => {
    const { weeks, counts, stories, from, through } = raw as unknown as { weeks: string[]; counts: Record<string, number[]>; stories: NewsStory[]; from: string; through: string };
    expect(weeks.length).toBeGreaterThanOrEqual(26); expect(weeks[0]).toBe(from);
    for (const [at, week] of weeks.entries()) expect(Date.parse(week)).toBe(Date.parse(from) + at * 7 * 86_400_000);
    expect(new Date(from).getUTCDay()).toBe(1); expect(Date.parse(through)).toBe(Date.parse(weeks.at(-1)!) + 6 * 86_400_000);
    expect(Object.values(counts).filter((all) => all.length !== weeks.length)).toEqual([]);
    expect(new Set(stories.map(({ u }) => u)).size).toBe(stories.length);
    expect(stories.filter(({ d, n, t, u, w, m, o }) => d < from || d > through || n < 1 || !t || !/^https?:\/\//.test(u) || w.length + (m?.length ?? 0) === 0 || isCopy(o))).toEqual([]);
  });
  it("follows people the site knows, once each", () => {
    const roster = newsRoster().map(({ key }) => key), known = new Set(roster), missing = Object.keys(raw.counts).filter((key) => !known.has(key));
    expect(known.size).toBe(roster.length);
    // Somebody who left since the file was last written stays in it.
    expect(missing.length).toBeLessThan(Object.keys(raw.counts).length / 10);
  });
});

describe("the page", () => {
  it("reads and writes its address", () => {
    const query = parseNewsQuery({ about: "israel", office: "house", state: "ny", name: " Ocasio ", sort: "papers", other: "x" });
    expect(newsQuerySearch(query, 2)).toBe("?about=israel&office=house&state=NY&name=Ocasio&sort=papers&page=2");
    expect(parseNewsQuery({ about: "toString", office: ["house"], state: "ZZ", sort: "old" })).toEqual({ about: "", office: "", state: "", name: "", sort: "new" });
    expect(newsQuerySearch(parseNewsQuery({}))).toBe("");
  });
  it("finds stories by person, office and subject, and downloads the same ones", () => {
    const all = findNews(parseNewsQuery({ about: "israel", office: "house" })); expect(all.length).toBeGreaterThan(5);
    for (const { story, who } of all) { expect(story.s).toContain("israel"); expect(who.length).toBeGreaterThan(0); for (const one of who) { expect(one.office).toBe("house"); expect(story.w).toContain(one.key); } }
    expect(newsCsv(all).trim().split(/\r?\n/)).toHaveLength(all.length + 1);
    const papers = findNews(parseNewsQuery({ sort: "papers" })).map(({ story }) => story.n); expect(papers).toEqual([...papers].sort((left, right) => right - left));
    for (const { who } of findNews(parseNewsQuery({ name: "ocasio cortez" }))) expect(who.map(({ name }) => name)).toEqual(["Alexandria Ocasio-Cortez"]);
  });
  it("names only House members and legislators as criticized, each once", () => {
    const spot = onTheSpot(); expect(new Set(spot.map(({ one }) => one.key)).size).toBe(spot.length);
    for (const { one, story } of spot) { expect(["house", "legislature"]).toContain(one.office); expect(story.f).toContain(one.key); }
    const gone = sayingGoodbye(12); expect(new Set(gone.map(({ one }) => one.key)).size).toBe(gone.length);
    expect(gone.filter(({ one, story }) => one.elect || !story.w.includes(one.key) || !subjectsOf(story.t, "").includes("leaving"))).toEqual([]);
  });
  it("counts everybody it follows, and no Republican", () => {
    expect(newsRoster().filter(({ key, party }) => party === "Republican" && newsMembers().has(key))).toEqual([]);
    expect(newsCoverageCsv().trim().split(/\r?\n/)).toHaveLength(newsMembers().size + 1);
    expect(newsMiddle("house").of).toBeGreaterThan(200);
  });
  it("shows a seat the newest first and nothing twice", () => {
    const seat = seatFacts().find(({ id }) => id === "seat_house_ny_14_current")!, [one] = newsForSeat(seat), { newest, widest, fire } = newsDigest(one!.key), shown = [...newest, ...widest, ...fire].map(({ u }) => u);
    expect(new Set(shown).size).toBe(shown.length); expect(newest.map(({ d }) => d)).toEqual([...newest.map(({ d }) => d)].sort().reverse());
    render(<SeatHeadlines seat={seat} />);
    expect(screen.getByRole("link", { name: `Every story on file about ${one!.name}` })).toHaveAttribute("href", expect.stringContaining("/in-the-news?name=Alexandria+Ocasio-Cortez&state=NY"));
    expect(screen.getAllByRole("listitem")).toHaveLength(shown.length); expect(storiesAbout(one!.key).length).toBeGreaterThanOrEqual(shown.length);
  });
  it("says how many in words", () => {
    const of = { key: "NY/x", name: "Jane Doe", seat: seatFacts()[0]!, office: "house", elect: false, holds: null } as const;
    expect(newsWords({ ...of, recent: 0, before: 1 })).toMatch(/^No story on the list names Jane Doe in the 13 weeks to .+\. In the 13 weeks before, one story did\. The middle House Democrat was in \d+\.$/);
    expect(newsWords({ ...of, recent: 1, before: 1200 })).toMatch(/^One story on the list names Jane Doe .+ 1,200 stories did\./);
    expect([1, 2, 13].map((n) => papersWords({ o: "a.com", n }))).toEqual(["a.com", "a.com and one more", "a.com and 12 more"]);
    expect(NEWS_THROUGH).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
