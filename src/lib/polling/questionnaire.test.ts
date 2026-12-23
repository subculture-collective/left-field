import { describe, expect, it } from "vitest";

import { parseDelimited } from "./csv";
import { addCustom, addFromBank, askSentence, DEFAULT_FIELDS, EMPTY_DRAFT, fill, lintItem, moveItem, orderWarnings, QUESTION_BANK, removeBank, renderDraft, toCodebookCsv, toMarkdown, toPlainText, updateItem, type Draft, type Fields } from "./questionnaire";

const names: Fields = { ...DEFAULT_FIELDS, office: "U.S. House", candidateA: "Ada Reyes", candidateB: "Sam Ortiz", partyA: "Democratic", partyB: "Republican" };
const all = (draft: Draft = EMPTY_DRAFT) => QUESTION_BANK.reduce((current, question) => addFromBank(current, question.id), { ...draft, fields: names });

describe("the question bank", () => {
  it("has the required kinds of question", () => {
    const sections = new Set(QUESTION_BANK.map((question) => question.section));
    for (const section of ["screener", "direction", "ballot", "image", "priorities", "policy", "message", "open", "demographics"]) expect(sections.has(section as never)).toBe(true);
    const ids = QUESTION_BANK.map((question) => question.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const topic of ["rent", "wages", "health", "unions", "transit", "childcare", "police", "taxes"]) expect(ids).toContain(`pol_${topic}`);
  });
  it("passes its own wording prompts once names are filled in (message placeholders aside)", () => {
    for (const question of QUESTION_BANK) {
      const findings = lintItem(question, names).filter((finding) => finding.rule !== "unfilled" || !/Message [AB]/.test(finding.match));
      expect(findings, question.id).toEqual([]);
    }
  });
  it("marks the questions that need rotation", () => {
    const rotation = Object.fromEntries(QUESTION_BANK.map((question) => [question.id, question.rotation]));
    expect(rotation.ballot).toBe("options");
    expect(rotation.top_issue).toBe("options");
    expect(rotation.fav_a).toBe("items");
    expect(rotation.msg_a).toBe("split");
    expect(rotation.pol_unions).toBe("none");
  });
  it("matches the Census categories in the demographic answers", () => {
    const option = (id: string) => QUESTION_BANK.find((question) => question.id === id)!.options;
    expect(option("demo_age").slice(0, 4)).toEqual(["18 to 29", "30 to 44", "45 to 64", "65 or older"]);
    expect(option("demo_education").slice(0, 4)).toHaveLength(4);
    expect(option("demo_race").filter((value) => !/prefer/i.test(value))).toHaveLength(5);
  });
});

describe("filling and ordering", () => {
  it("fills names and leaves a visible gap for anything missing", () => {
    expect(fill("Vote for {candidateA} ({partyA}) in {office}?", { ...names, partyA: "" })).toBe("Vote for Ada Reyes ([party A]) in U.S. House?");
  });
  it("puts ticked questions in the default order, whichever order they are ticked", () => {
    let draft: Draft = EMPTY_DRAFT;
    for (const id of ["demo_age", "ballot", "likelihood", "pol_rent", "open_matters"]) draft = addFromBank(draft, id);
    expect(draft.items.map((item) => item.bankId)).toEqual(["likelihood", "ballot", "open_matters", "pol_rent", "demo_age"]);
  });
  it("ignores a second tick and removes by id", () => {
    const once = addFromBank(EMPTY_DRAFT, "ballot");
    expect(addFromBank(once, "ballot").items).toHaveLength(1);
    expect(removeBank(once, "ballot").items).toHaveLength(0);
  });
  it("moves a question up and down and stops at the ends", () => {
    let draft = addFromBank(addFromBank(EMPTY_DRAFT, "adult18"), "registered");
    const [first, second] = draft.items.map((item) => item.uid) as [string, string];
    draft = moveItem(draft, second, -1);
    expect(draft.items.map((item) => item.uid)).toEqual([second, first]);
    expect(moveItem(draft, second, -1)).toBe(draft);
    expect(moveItem(draft, first, 1)).toBe(draft);
  });
  it("warns when a message or issue question comes before the ballot test", () => {
    let draft = addFromBank(addFromBank(addFromBank(EMPTY_DRAFT, "ballot"), "msg_a"), "ballot_informed");
    expect(orderWarnings(draft.items)).toEqual([]);
    const message = draft.items.find((item) => item.bankId === "msg_a")!, ballot = draft.items.find((item) => item.bankId === "ballot")!;
    draft = moveItem(draft, ballot.uid, 1);
    expect(draft.items.map((item) => item.bankId)).toEqual(["msg_a", "ballot", "ballot_informed"]);
    expect(orderWarnings(draft.items)[0]).toContain(`comes after "${message.title}"`);
  });
  it("warns when there is a message test with no plain ballot test, and about priming the open question", () => {
    expect(orderWarnings(addFromBank(EMPTY_DRAFT, "msg_a").items).join(" ")).toContain("no plain ballot test");
    const pair = addFromBank(addFromBank(EMPTY_DRAFT, "open_matters"), "top_issue");
    const reversed = moveItem(pair, pair.items[0]!.uid, 1);
    expect(orderWarnings(reversed.items).join(" ")).toContain("open-ended question");
  });
  it("puts the ballot test before messages by default and says why", () => {
    const ids = all().items.map((item) => item.bankId);
    expect(ids.indexOf("ballot")).toBeLessThan(ids.indexOf("msg_a"));
    expect(ids.indexOf("ballot")).toBeLessThan(ids.indexOf("ballot_informed"));
    expect(orderWarnings(all().items)).toEqual([]);
  });
});

describe("wording prompts", () => {
  const lint = (text: string, options: string[] = ["Yes", "No", "Not sure"]) => lintItem({ text, options, section: "policy" }, names).map((finding) => finding.rule);
  it("flags two asks joined by 'and' in the question itself, not in the setup", () => {
    expect(lint("Do you support raising the minimum wage and expanding paid leave?")).toContain("double-barrelled");
    expect(lint("Taxes and fees fund services. Do you support or oppose this plan?")).not.toContain("double-barrelled");
    expect(askSentence("Some people say yes. Others say no. Which comes closer?")).toBe("Which comes closer?");
    expect(askSentence("Would you vote for the U.S. House candidate?")).toBe("Would you vote for the U.S. House candidate?");
  });
  it("flags loaded words and says which", () => {
    const findings = lintItem({ text: "Do you support ending the failed program?", options: ["Yes", "No", "Not sure"], section: "policy" }, names);
    expect(findings.find((finding) => finding.rule === "loaded-word")?.match).toBe("failed");
    expect(lint("Do you support the job killing tax?")).toContain("loaded-word");
  });
  it("flags leading frames", () => {
    expect(lint("Don't you think taxes are too high?")).toContain("leading-phrase");
    expect(lint("Do you agree that rents are too high?")).toContain("leading-phrase");
    expect(lint("Most people think taxes are too high. What do you think?")).toContain("leading-phrase");
  });
  it("flags one-sided setups", () => {
    expect(lint("Some people say rents are too high. Do you support limits?")).toContain("one-sided");
    expect(lint("Some people say yes. Others say no. Which comes closer?")).not.toContain("one-sided");
  });
  it("flags a missing don't-know choice for opinion questions only", () => {
    expect(lint("Do you support or oppose the plan?", ["Support", "Oppose"])).toContain("no-dont-know");
    expect(lint("Do you support or oppose the plan?", ["Support", "Oppose", "Don't know"])).not.toContain("no-dont-know");
    expect(lintItem({ text: "Are you 18 or older?", options: ["Yes", "No"], section: "screener" }, names)).toEqual([]);
  });
  it("flags placeholders still in the text, and checks user edits", () => {
    expect(lintItem({ text: "Who will you vote for in {office}?", options: ["{candidateA}", "Not sure"], section: "ballot" }, DEFAULT_FIELDS).map((finding) => finding.rule)).toEqual(["unfilled"]);
    let draft = addCustom(EMPTY_DRAFT);
    draft = updateItem(draft, draft.items[0]!.uid, { text: "Is the obviously broken bus system worth fixing?" });
    expect(lintItem(draft.items[0]!, names).map((finding) => finding.rule)).toContain("loaded-word");
  });
});

describe("exports", () => {
  const draft = addFromBank(addFromBank(addFromBank({ ...EMPTY_DRAFT, fields: names }, "likelihood"), "ballot"), "open_matters");
  it("renders plain text with options numbered and notes in brackets", () => {
    const text = toPlainText(draft);
    expect(text).toContain("Q2. The candidates for U.S. House are Ada Reyes (Democratic) and Sam Ortiz (Republican).");
    expect(text).toContain("   [Randomise the order of the answer choices; keep the last 2 in place.]");
    expect(text).toContain("   1. Ada Reyes (Democratic)");
    expect(text).toContain("[Record the answer in the respondent's own words.]");
  });
  it("renders Markdown", () => {
    const markdown = toMarkdown(draft);
    expect(markdown).toContain("## Ballot test");
    expect(markdown).toContain("**Q2.**");
    expect(markdown).toContain("1. Ada Reyes (Democratic)");
  });
  it("writes a codebook with one row per answer and unique variable names", () => {
    const rows = parseDelimited(toCodebookCsv(draft));
    expect(rows[0]).toEqual(["number", "variable", "section", "question", "type", "rotation", "value", "label"]);
    expect(rows.filter((row) => row[1] === "q02_ballot")).toHaveLength(4);
    expect(rows.find((row) => row[1] === "q03_open_matters")?.[4]).toBe("open text");
    const variables = renderDraft(all()).map((item) => item.variable);
    expect(new Set(variables).size).toBe(variables.length);
  });
});
