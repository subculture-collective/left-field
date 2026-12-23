import { strToU8, zipSync } from "fflate";

/** One stretch of text that looks the same throughout. A line break inside it is kept. */
export interface WordRun { readonly text: string; readonly bold?: boolean; readonly italic?: boolean; readonly small?: boolean; readonly href?: string }
export interface WordCell { readonly paragraphs: readonly (readonly WordRun[])[]; readonly span: number; readonly right: boolean }
export type WordBlock =
  | Readonly<{ kind: "heading"; level: 1 | 2 | 3; runs: readonly WordRun[] }>
  | Readonly<{ kind: "text" | "bullet"; runs: readonly WordRun[] }>
  | Readonly<{ kind: "table"; rows: readonly Readonly<{ header: boolean; cells: readonly WordCell[] }>[] }>;
export interface WordFile { readonly title: string; readonly footer: string; readonly created: Date; readonly blocks: readonly WordBlock[] }

/** Letter paper with one-inch margins, in twentieths of a point. */
const PAGE = { width: 12_240, height: 15_840, margin: 1_440 } as const;
const TEXT_WIDTH = PAGE.width - 2 * PAGE.margin;
const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", TYPES = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/** XML has no way to write most control characters, and Word refuses a file that holds one. */
const escape = (text: string): string => text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const length = (runs: readonly WordRun[]): number => runs.reduce((sum, { text }) => sum + text.length, 0);

/** Each column's width follows its longest entry, so a column of numbers does not take as much paper as one of names. */
export function columnWidths(rows: readonly Readonly<{ cells: readonly WordCell[] }>[]): number[] {
  const columns = Math.max(1, ...rows.map(({ cells }) => cells.reduce((sum, { span }) => sum + span, 0))), weights = Array.from({ length: columns }, () => 6);
  for (const { cells } of rows) {
    let at = 0;
    for (const { paragraphs, span } of cells) { if (span === 1) weights[at] = Math.max(weights[at]!, Math.min(38, Math.max(0, ...paragraphs.map(length))), ...paragraphs.flat().flatMap(({ text }) => text.split(/\s/).map((word) => word.length + 3))); at += span; }
  }
  const total = weights.reduce((sum, weight) => sum + weight, 0), widths = weights.map((weight) => Math.floor(TEXT_WIDTH * weight / total));
  widths[0]! += TEXT_WIDTH - widths.reduce((sum, width) => sum + width, 0);
  return widths;
}

export function wordDocument({ blocks }: Pick<WordFile, "blocks">): Readonly<{ body: string; links: readonly string[] }> {
  const links: string[] = [];
  const run = ({ text, bold, italic, small, href }: WordRun): string => {
    const look = [href ? '<w:rStyle w:val="Hyperlink"/>' : small ? '<w:rStyle w:val="Small"/>' : "", bold ? "<w:b/>" : "", italic ? "<w:i/>" : ""].join("");
    const inner = `<w:r>${look && `<w:rPr>${look}</w:rPr>`}${text.split("\n").map((line) => `<w:t xml:space="preserve">${escape(line)}</w:t>`).join("<w:br/>")}</w:r>`;
    if (!href) return inner;
    if (!links.includes(href)) links.push(href);
    return `<w:hyperlink r:id="link${links.indexOf(href) + 1}">${inner}</w:hyperlink>`;
  };
  const paragraph = (runs: readonly WordRun[], look = ""): string => `<w:p>${look && `<w:pPr>${look}</w:pPr>`}${runs.map(run).join("")}</w:p>`;
  const table = (rows: Extract<WordBlock, { kind: "table" }>["rows"]): string => {
    const widths = columnWidths(rows);
    return `<w:tbl><w:tblPr><w:tblStyle w:val="Lines"/><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${widths.map((width) => `<w:gridCol w:w="${width}"/>`).join("")}</w:tblGrid>${rows.map(({ header, cells }) => {
      let at = 0;
      return `<w:tr><w:trPr><w:cantSplit/>${header ? "<w:tblHeader/>" : ""}</w:trPr>${cells.map(({ paragraphs, span, right }) => {
        const width = widths.slice(at, at + span).reduce((sum, value) => sum + value, 0), look = `<w:pStyle w:val="${header ? "TableHead" : "TableText"}"/>${right ? '<w:jc w:val="right"/>' : ""}`;
        at += span;
        return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ""}</w:tcPr>${(paragraphs.length > 0 ? paragraphs : [[]]).map((runs) => paragraph(runs, look)).join("")}</w:tc>`;
      }).join("")}</w:tr>`;
    }).join("")}</w:tbl><w:p><w:pPr><w:pStyle w:val="TableText"/></w:pPr></w:p>`;
  };
  const body = blocks.map((block) => block.kind === "table" ? table(block.rows)
    : block.kind === "heading" ? paragraph(block.runs, `<w:pStyle w:val="${block.level === 1 ? "Title" : `Heading${block.level - 1}`}"/>`)
    : paragraph(block.runs, block.kind === "bullet" ? '<w:pStyle w:val="ListBullet"/>' : "")).join("");
  return { body, links };
}

const style = (type: "paragraph" | "character" | "table", id: string, name: string, inner: string, based = "Normal"): string => `<w:style w:type="${type}" w:styleId="${id}"${id === "Normal" ? ' w:default="1"' : ""}><w:name w:val="${name}"/>${type === "paragraph" && id !== "Normal" ? `<w:basedOn w:val="${based}"/>` : ""}${inner}</w:style>`;
const font = (name: string): string => `<w:rFonts w:ascii="${name}" w:hAnsi="${name}" w:cs="${name}"/>`;
const STYLES = `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr>${font("Georgia")}<w:color w:val="16221F"/><w:sz w:val="21"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>${[
  style("paragraph", "Normal", "Normal", "<w:qFormat/>"),
  style("paragraph", "Title", "Title", '<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="80" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="52"/></w:rPr>'),
  style("paragraph", "Heading1", "heading 1", '<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:top w:val="single" w:sz="8" w:space="8" w:color="16221F"/></w:pBdr><w:spacing w:before="360" w:after="120" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:sz w:val="32"/></w:rPr>'),
  style("paragraph", "Heading2", "heading 2", '<w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="60" w:line="240" w:lineRule="auto"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="23"/></w:rPr>'),
  style("paragraph", "ListBullet", "List Bullet", '<w:qFormat/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/></w:pPr>'),
  style("paragraph", "TableText", "Table Text", '<w:pPr><w:spacing w:before="30" w:after="30" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="19"/></w:rPr>'),
  style("paragraph", "TableHead", "Table Head", `<w:pPr><w:keepNext/></w:pPr><w:rPr>${font("Arial")}<w:b/><w:sz w:val="16"/></w:rPr>`, "TableText"),
  style("paragraph", "Footer", "footer", `<w:pPr><w:tabs><w:tab w:val="right" w:pos="${TEXT_WIDTH}"/></w:tabs><w:spacing w:after="0"/></w:pPr><w:rPr>${font("Arial")}<w:color w:val="5C6862"/><w:sz w:val="16"/></w:rPr>`),
  style("character", "Small", "Small Note", `<w:rPr>${font("Arial")}<w:color w:val="5C6862"/><w:sz w:val="17"/></w:rPr>`),
  style("character", "Hyperlink", "Hyperlink", '<w:rPr><w:color w:val="A33C26"/><w:u w:val="single"/></w:rPr>'),
  style("table", "Lines", "Lines", '<w:tblPr><w:tblBorders><w:top w:val="single" w:sz="8" w:space="0" w:color="16221F"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="AEB4A5"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="AEB4A5"/></w:tblBorders><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="140" w:type="dxa"/></w:tblCellMar></w:tblPr>'),
].join("")}</w:styles>`;
const NUMBERING = `<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="360" w:hanging="260"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;

/** A Word document (.docx) as bytes. Word, Google Docs, Pages and LibreOffice all open it, and its headings make a table of contents. */
export function wordFile({ title, footer, created, blocks }: WordFile): Uint8Array<ArrayBuffer> {
  const { body, links } = wordDocument({ blocks }), stamp = created.toISOString().replace(/\.\d+Z$/, "Z");
  const parts: Readonly<Record<string, string>> = {
    "[Content_Types].xml": `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TYPES}.document.main+xml"/>${["styles", "numbering", "footer"].map((part) => `<Override PartName="/word/${part}.xml" ContentType="${TYPES}.${part}+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="document" Type="${OFFICE}/officeDocument" Target="word/document.xml"/><Relationship Id="core" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
    "docProps/core.xml": `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${escape(title)}</dc:title><dc:creator>Left Field</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${stamp}</dcterms:created></cp:coreProperties>`,
    "word/document.xml": `<w:document ${NS}><w:body>${body}<w:sectPr><w:footerReference w:type="default" r:id="footer"/><w:pgSz w:w="${PAGE.width}" w:h="${PAGE.height}"/><w:pgMar w:top="${PAGE.margin}" w:right="${PAGE.margin}" w:bottom="${PAGE.margin}" w:left="${PAGE.margin}" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    "word/_rels/document.xml.rels": `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${["styles", "numbering", "footer"].map((part) => `<Relationship Id="${part}" Type="${OFFICE}/${part}" Target="${part}.xml"/>`).join("")}${links.map((href, index) => `<Relationship Id="link${index + 1}" Type="${OFFICE}/hyperlink" Target="${escape(href)}" TargetMode="External"/>`).join("")}</Relationships>`,
    "word/styles.xml": STYLES, "word/numbering.xml": NUMBERING,
    "word/footer.xml": `<w:ftr ${NS}><w:p><w:pPr><w:pStyle w:val="Footer"/></w:pPr><w:r><w:t xml:space="preserve">${escape(footer)}</w:t></w:r><w:r><w:tab/></w:r><w:r><w:t xml:space="preserve">Page </w:t></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>`,
  };
  return zipSync(Object.fromEntries(Object.entries(parts).map(([name, xml]) => [name, strToU8(HEAD + xml)])), { mtime: created });
}
