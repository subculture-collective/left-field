// @vitest-environment jsdom
import { XMLValidator } from "fast-xml-parser";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { columnWidths, wordFile, type WordBlock } from "./word-file";
import { readBlocks, withPrintRules } from "./word-reader";

const page = (html: string): Element => { document.head.innerHTML = ""; document.body.innerHTML = `<main id="content">${html}</main>`; return document.getElementById("content")!; };
const parts = (blocks: readonly WordBlock[]): Record<string, string> => Object.fromEntries(Object.entries(unzipSync(wordFile({ title: "Seat brief: PA-10 & more", footer: "PA-10", created: new Date("2026-12-23T12:00:00Z"), blocks }))).map(([name, bytes]) => [name, strFromU8(bytes)]));
const text = (blocks: readonly WordBlock[]): string[] => blocks.flatMap((block) => block.kind === "table" ? block.rows.map(({ cells }) => cells.map(({ paragraphs }) => paragraphs.map((runs) => runs.map((run) => run.text).join("")).join("/")).join("|")) : [`${block.kind}: ${block.runs.map((run) => run.text).join("")}`]);

describe("reading a page for Word", () => {
  it("keeps headings, sentences, bullets and tables and drops the controls", () => {
    expect(text(readBlocks(page(`
      <h1>PA-10</h1><button>Print</button><p>Held by <strong>Scott Perry</strong>,
        a Republican.</p>
      <ul><li>One</li><li>Two <a href="https://example.org/x">linked</a></li></ul>
      <table><caption>Primary</caption><thead><tr><th>Name</th><th>Votes</th></tr></thead><tbody><tr><th>A</th><td>12</td></tr><tr style="display:none"><td>gone</td></tr></tbody><tbody style="display:none"><tr><td>also gone</td></tr></tbody></table>
      <p style="display:none">Hidden</p><p>Seen<span class="sr-only"> by a screen reader</span></p><textarea>typed</textarea>`)))).toEqual(["heading: PA-10", "text: Held by Scott Perry, a Republican.", "bullet: One", "bullet: Two linked", "text: Primary", "Name|Votes", "A|12", "text: Seen"]);
  });

  it("reads what was typed beside a label, and only the choice that was made", () => {
    expect(text(readBlocks(page(`<form>
      <label style="display:block"><input type="radio" name="r">Primary</label><label style="display:block"><input type="radio" name="r" checked>General election</label>
      <label for="v" style="display:block">Votes cast</label><div><input id="v" value="50,000"></div>
      <label for="s" style="display:block">Share</label><div><input id="s" value="50"> %</div>
      <label for="n" style="display:block">Should we run?</label><textarea id="n">Yes</textarea></form>`)))).toEqual(["heading: General election", "text: Votes cast: 50,000", "text: Share: 50%", "heading: Should we run?"]);
  });

  it("puts terms beside their values and a long run of short items in one paragraph", () => {
    expect(text(readBlocks(page(`<dl><div><dt>Doors</dt><dd>232,916</dd></div><div><dt>Calls</dt><dd>242,613</dd></div></dl><ul>${Array.from({ length: 7 }, (_, index) => `<li>Bill ${index + 1}</li>`).join("")}</ul>`)))).toEqual(["Doors|232,916", "Calls|242,613", "text: Bill 1 · Bill 2 · Bill 3 · Bill 4 · Bill 5 · Bill 6 · Bill 7"]);
  });

  it("keeps the line breaks of a note a person typed", () => {
    expect(text(readBlocks(page(`<div style="white-space:pre-wrap">First.\n\nSecond.</div>`)))).toEqual(["text: First.\n\nSecond."]);
  });

  it("reads the paper version and puts the screen back", () => {
    const root = page('<p class="screen">Screen</p><p class="paper">Paper</p>'), style = document.createElement("style");
    style.textContent = ".paper { display:none; } @media print { .screen { display:none; } .paper { display:block; } }";
    document.head.append(style);
    expect(text(readBlocks(root))).toEqual(["text: Screen"]);
    const media = Array.from(style.sheet!.cssRules).find((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)!;
    let during = "";
    expect(() => withPrintRules(() => { during = media.media.mediaText; throw new Error("stop"); })).toThrow("stop");
    expect([during, media.media.mediaText]).toEqual(["all", "print"]);
  });
});

describe("the Word file", () => {
  it("is well-formed in every part, whatever the text holds", () => {
    const files = parts([{ kind: "heading", level: 1, runs: [{ text: "PA-10" }] }, { kind: "text", runs: [{ text: "A < B & \"C\"\u0007\nnext", bold: true }, { text: "site", href: "https://example.org/?a=1&b=2" }] }, { kind: "bullet", runs: [{ text: "One" }] }, { kind: "table", rows: [{ header: true, cells: [{ paragraphs: [[{ text: "Votes" }]], span: 2, right: false }] }, { header: false, cells: [{ paragraphs: [], span: 1, right: false }, { paragraphs: [[{ text: "12" }]], span: 1, right: true }] }] }]);
    expect(Object.keys(files).sort()).toEqual(["[Content_Types].xml", "_rels/.rels", "docProps/core.xml", "word/_rels/document.xml.rels", "word/document.xml", "word/footer.xml", "word/numbering.xml", "word/styles.xml"]);
    for (const [name, xml] of Object.entries(files)) expect(XMLValidator.validate(xml), name).toBe(true);
    expect(files["word/document.xml"]).toContain("A &lt; B &amp; &quot;C&quot;</w:t><w:br/>");
    expect(files["word/document.xml"]).toContain('<w:gridSpan w:val="2"/>');
    expect(files["word/_rels/document.xml.rels"]).toContain('Target="https://example.org/?a=1&amp;b=2" TargetMode="External"');
  });

  it("shares the page's width between columns by what is in them", () => {
    const cell = (value: string) => ({ paragraphs: [[{ text: value }]], span: 1, right: false });
    const widths = columnWidths([{ cells: [cell("Democratic primary, 2026"), cell("45,900"), cell("100.0%")] }]);
    expect(widths.reduce((sum, width) => sum + width, 0)).toBe(9_360);
    expect(widths[0]).toBeGreaterThan(2 * widths[1]!);
  });
});
