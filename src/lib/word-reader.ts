import type { WordBlock, WordCell, WordRun } from "./word-file";

const SKIPPED = new Set(["TEXTAREA", "SCRIPT", "STYLE", "NOSCRIPT", "TEMPLATE", "SVG", "IMG"]);
/** Tags that sit in a line of text. A flex or grid parent reports them as blocks, which would break the line. */
const IN_LINE = new Set(["A", "ABBR", "B", "CITE", "CODE", "EM", "I", "LABEL", "SMALL", "SPAN", "STRONG", "TIME"]);
type Look = Omit<WordRun, "text">;

/**
 * Applies the page's print rules while `read` runs. A page here is already laid
 * out for paper, with its buttons and boxes hidden and its written text shown,
 * so a file made from it holds what the paper would. Nothing is painted between
 * the two changes, because `read` returns before the browser can draw.
 */
export function withPrintRules<T>(read: () => T): T {
  const changed: { rule: CSSMediaRule; was: string }[] = [];
  try {
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of Array.from(rules)) if (rule instanceof CSSMediaRule && rule.media.mediaText === "print") { changed.push({ rule, was: rule.media.mediaText }); rule.media.mediaText = "all"; }
    }
    return read();
  } finally { for (const { rule, was } of changed) rule.media.mediaText = was; }
}

function valueOf(control: HTMLInputElement | HTMLSelectElement): string {
  if (control instanceof HTMLSelectElement) return control.selectedOptions[0]?.text ?? "";
  return /^(text|number|search|date)$/.test(control.type) ? control.value : "";
}

function tidy(runs: readonly WordRun[]): WordRun[] {
  const kept: WordRun[] = [];
  for (const run of runs) {
    const before = kept[kept.length - 1], open = !before || /\s$/.test(before.text), text = open ? run.text.replace(/^ +/, "") : run.text;
    if (text) kept.push({ ...run, text });
  }
  while (kept.length > 0) {
    const last = kept.pop()!, text = last.text.replace(/\s+$/, "");
    if (text) { kept.push({ ...last, text }); break; }
  }
  return kept;
}

/** Reads the visible text of a page as headings, paragraphs, bullets and tables. */
export function readBlocks(root: Element): WordBlock[] {
  const blocks: WordBlock[] = [];
  const used = new Set<Element>();
  let line: WordRun[] = [];
  const flush = (): void => { const runs = tidy(line); line = []; if (runs.length > 0) blocks.push({ kind: "text", runs }); };
  const inline = (style: CSSStyleDeclaration, element: Element): boolean => /^(inline|contents)/.test(style.display) || (IN_LINE.has(element.tagName) && /flex/.test(element.parentElement ? getComputedStyle(element.parentElement).display : ""));
  const looks = (element: Element, style: CSSStyleDeclaration, look: Look): Look => {
    const href = element instanceof HTMLAnchorElement && /^https?:/.test(element.href) ? element.href : look.href, small = look.small || element.tagName === "SMALL";
    return { ...(Number(style.fontWeight) >= 600 || style.fontWeight === "bold" ? { bold: true } : {}), ...(style.fontStyle === "italic" ? { italic: true } : {}), ...(small ? { small } : {}), ...(href ? { href } : {}) };
  };
  const hidden = (element: Element, style: CSSStyleDeclaration): boolean => SKIPPED.has(element.tagName.toUpperCase()) || (element.tagName === "BUTTON" && element.getAttribute("aria-pressed") !== "true") || style.display === "none" || style.visibility === "hidden" || element.classList.contains("sr-only");
  /** The words of an element as one line, whatever its parts look like. Used for headings. */
  const words = (element: Element, look: Look): WordRun[] => { const outer = line; line = []; walk(element, look, true); const runs = tidy(line); line = outer; return runs; };

  function walk(parent: Element, look: Look, flat = false): void {
    const kept = /^pre/.test(getComputedStyle(parent).whiteSpace);
    for (const node of Array.from(parent.childNodes)) {
      if (node.nodeType === Node.TEXT_NODE) { const text = node.nodeValue ?? "", value = kept ? text : text.replace(/\s+/g, " "); if (value) line.push({ ...look, text: value }); continue; }
      if (!(node instanceof Element)) continue;
      const style = getComputedStyle(node);
      if (hidden(node, style)) continue;
      if (used.has(node)) continue;
      if (node instanceof HTMLInputElement || node instanceof HTMLSelectElement) { const text = valueOf(node); if (text) line.push({ ...look, text }); continue; }
      // A choice nobody made is not part of the page.
      if (node instanceof HTMLLabelElement && node.control instanceof HTMLInputElement && node.control.type === "radio" && !node.control.checked) continue;
      if (node.tagName === "BR") { line.push({ ...look, text: "\n" }); continue; }
      const next = looks(node, style, look);
      if (inline(style, node) || flat) {
        // A label and its value in a row are held apart by the layout and not by a space.
        if ((!/^inline/.test(style.display) || parseFloat(style.marginLeft) > 0) && line.length > 0) line.push({ text: " " });
        walk(node, next, flat);
        continue;
      }
      flush();
      if (node instanceof HTMLLabelElement && field(node)) continue;
      if (/^(H[1-6]|LABEL|LEGEND)$/.test(node.tagName)) { const runs = words(node, {}).map(({ text, small, href }) => ({ text, ...(small ? { small } : {}), ...(href ? { href } : {}) })); if (runs.length > 0) blocks.push({ kind: "heading", level: Math.min(3, Number(node.tagName[1]) || 3) as 1 | 2 | 3, runs }); continue; }
      if (node.tagName === "TABLE") { table(node as HTMLTableElement); continue; }
      if (node.tagName === "DETAILS" && !(node as HTMLDetailsElement).open) { const summary = node.querySelector("summary"); if (summary && !hidden(summary, getComputedStyle(summary))) { walk(summary, next); flush(); } continue; }
      if (node.tagName === "DL") { pairs(node); continue; }
      if (node.tagName === "UL" || node.tagName === "OL") { list(node, style); continue; }
      walk(node, next);
      flush();
    }
  }

  /** A label and what was typed beside it read as one line: "Votes cast: 50,000". */
  function field(label: HTMLLabelElement): boolean {
    const control = label.control;
    if (!control || label.contains(control) || !(control instanceof HTMLInputElement || control instanceof HTMLSelectElement) || hidden(control, getComputedStyle(control))) return false;
    const box = control.parentElement !== label.parentElement && control.parentElement ? control.parentElement : control, value = box === control ? valueOf(control) : words(box, {}).map(({ text }) => text).join("").replace(/ (?=%$)/, "");
    used.add(box);
    blocks.push({ kind: "text", runs: [...words(label, { bold: true }), { text: `: ${value}` }] });
    return true;
  }

  /** Terms and their values, one row each. */
  function pairs(element: Element): void {
    const cell = (part: Element, right: boolean): WordCell => ({ paragraphs: readBlocks(part).flatMap((block) => block.kind === "table" ? [] : [block.runs]), span: 1, right });
    const rows = Array.from(element.querySelectorAll("dt")).filter((term) => !hidden(term, getComputedStyle(term))).flatMap((term) => { const value = term.nextElementSibling; return value?.tagName === "DD" ? [{ header: false, cells: [cell(term, false), cell(value, /right|end/.test(getComputedStyle(value).textAlign))] }] : []; });
    if (rows.length > 0) blocks.push({ kind: "table", rows });
  }

  /** Cards laid out in a grid stay paragraphs, and a long run of short items takes one paragraph and not a page. */
  function list(element: Element, style: CSSStyleDeclaration): void {
    const items = Array.from(element.children).filter((item) => !hidden(item, getComputedStyle(item))).map((item) => readBlocks(item)).filter((inner) => inner.length > 0);
    const short = items.every(([first, ...rest]) => rest.length === 0 && first!.kind === "text" && first!.runs.reduce((sum, { text }) => sum + text.length, 0) <= 60);
    if (short && items.length > 6) blocks.push({ kind: "text", runs: items.flatMap(([first], index) => [...(index > 0 ? [{ text: " · " }] : []), ...(first as { runs: readonly WordRun[] }).runs]) });
    else for (const inner of items) inner.forEach((block, index) => blocks.push(index === 0 && block.kind === "text" && !/grid|flex/.test(style.display) ? { ...block, kind: "bullet" } : block));
  }

  function table(element: HTMLTableElement): void {
    if (element.caption && !hidden(element.caption, getComputedStyle(element.caption))) { const runs = words(element.caption, { bold: true }); if (runs.length > 0) blocks.push({ kind: "text", runs }); }
    const rows = Array.from(element.rows).filter((row) => ![row, row.parentElement!].some((part) => hidden(part, getComputedStyle(part)))).map((row) => ({ header: row.parentElement?.tagName === "THEAD", cells: Array.from(row.cells).filter((cell) => !hidden(cell, getComputedStyle(cell))).map((cell): WordCell => {
      const style = getComputedStyle(cell), inner = readBlocks(cell);
      return { paragraphs: inner.flatMap((block) => block.kind === "table" ? block.rows.map((inside) => inside.cells.flatMap(({ paragraphs }) => paragraphs.flat())) : [block.runs]), span: cell.colSpan || 1, right: /right|end/.test(style.textAlign) };
    }) })).filter(({ cells }) => cells.length > 0);
    if (rows.length > 0) blocks.push({ kind: "table", rows });
  }

  walk(root, looks(root, getComputedStyle(root), {}));
  flush();
  return blocks;
}
