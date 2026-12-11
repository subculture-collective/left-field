/**
 * Saves the rendered text of endorsement pages for the primary-loss endorsement package (issue #82).
 *
 *   npx tsx scripts/capture-endorsement-pages.ts --input pages.json --out-dir DIR [--proxy socks5://127.0.0.1:1080] [--no-save]
 *
 * pages.json is a list of {"id", "url", "via"}: "live" reads the page itself, "wayback" reads the Wayback
 * Machine's copy of the original bytes (for sites that refuse automated reads; "timestamp" pins a snapshot and
 * "javascript": true runs the copy's scripts, for pages that draw their text with them; "pdf": true reads a PDF
 * with pdftotext instead of the browser; "raw": true keeps the page's HTML as served, for pages whose text sits
 * in embedded data that no longer renders). Each page's visible text
 * (document.body.innerText, whitespace tidied) is written to DIR/<id>.txt, and DIR/manifest.json records
 * the URL, how it was read, the Wayback URL, the retrieval time, the HTTP status and the text's SHA-256.
 * For a live read the script asks the Wayback Machine to save the page (skip with --no-save) and records
 * the snapshot it returns. --proxy is used only for web.archive.org, which refuses some VPN addresses.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";

type Page = { readonly id: string; readonly url: string; readonly via: "live" | "wayback"; readonly timestamp?: string; readonly javascript?: boolean; readonly pdf?: boolean; readonly raw?: boolean };

const arg = (name: string) => {
  const index = process.argv.indexOf(name);
  return index === -1 ? undefined : process.argv[index + 1];
};
const input = arg("--input");
const outDir = arg("--out-dir");
const proxy = arg("--proxy");
const save = !process.argv.includes("--no-save");
if (!input || !outDir) throw new Error("usage: --input pages.json --out-dir DIR [--proxy URL] [--no-save]");

const curl = (url: string, extra: readonly string[] = []) =>
  execFileSync("curl", ["-s", "--max-time", "180", ...(proxy ? ["--proxy", proxy.replace("socks5:", "socks5h:")] : []), ...extra, url], { encoding: "utf8" });

const closestSnapshot = (url: string): string | null => {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const answer = JSON.parse(curl(`https://archive.org/wayback/available?url=${encodeURIComponent(url)}`)) as { archived_snapshots?: { closest?: { timestamp?: string } } };
      return answer.archived_snapshots?.closest?.timestamp ?? null;
    } catch {
      execFileSync("sleep", [String(15 * (attempt + 1))]);
    }
  }
  return null;
};

const requestSave = (url: string): string | null => {
  const location = curl(`https://web.archive.org/save/${url}`, ["-o", "/dev/null", "-w", "%{redirect_url}"]).trim();
  return /\/web\/\d{14}\//.test(location) ? location : null;
};

const tidy = (text: string) =>
  `${text.normalize("NFC").replace(/\r\n?/g, "\n").split("\n").map((line) => line.replace(/[ \t ]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;

const pages = JSON.parse(readFileSync(input, "utf8")) as Page[];
mkdirSync(outDir, { recursive: true });
const manifestPath = path.join(outDir, "manifest.json");
// Resume: pages already read in an earlier run keep their entry and are not read again.
const manifest: Record<string, unknown>[] = existsSync(manifestPath) ? (JSON.parse(readFileSync(manifestPath, "utf8")) as Record<string, unknown>[]).filter((entry) => !("error" in entry)) : [];
const main = async () => {
  const browser = await chromium.launch();
  try {
    for (const page of pages) {
      if (manifest.some((entry) => entry.id === page.id)) continue;
      const retrievedAt = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
      const timestamp = page.via === "wayback" ? page.timestamp ?? closestSnapshot(page.url) : null;
      if (page.via === "wayback" && !timestamp) {
        manifest.push({ id: page.id, url: page.url, via: page.via, error: "no_wayback_snapshot" });
        continue;
      }
      const readUrl = page.via === "wayback" ? `https://web.archive.org/web/${timestamp}id_/${page.url}` : page.url;
      const context = await browser.newContext(page.via === "wayback" ? { ...(proxy ? { proxy: { server: proxy } } : {}), javaScriptEnabled: page.javascript === true } : {});
      const tab = await context.newPage();
      let status = 0;
      let text = "";
      if (page.pdf) {
        const pdfPath = path.join(outDir, `${page.id}.pdf.tmp`);
        status = Number(curl(readUrl, ["-L", "-o", pdfPath, "-w", "%{http_code}"]));
        text = tidy(execFileSync("pdftotext", ["-enc", "UTF-8", pdfPath, "-"], { encoding: "utf8" }));
        execFileSync("rm", ["-f", pdfPath]);
      } else if (page.raw) {
        text = curl(readUrl, ["-L"]);
        status = text.length > 0 ? 200 : 0;
      } else try {
        const response = await tab.goto(readUrl, { waitUntil: "load", timeout: 90_000 });
        status = response?.status() ?? 0;
        await tab.waitForTimeout(page.via === "live" || page.javascript ? 5_000 : 0);
        text = tidy(await tab.evaluate(() => document.body?.innerText ?? ""));
      } catch (error) {
        manifest.push({ id: page.id, url: page.url, via: page.via, error: String(error).slice(0, 200) });
        await context.close();
        continue;
      }
      await context.close();
      if (status >= 400 || text.length < 200) {
        manifest.push({ id: page.id, url: page.url, via: page.via, status, error: "unreadable", textLength: text.length });
        continue;
      }
      writeFileSync(path.join(outDir, `${page.id}.${page.raw ? "html" : "txt"}`), text);
      const waybackUrl = page.via === "wayback" ? `https://web.archive.org/web/${timestamp}/${page.url}` : (save ? requestSave(page.url) : null) ?? (() => {
        const closest = closestSnapshot(page.url);
        return closest ? `https://web.archive.org/web/${closest}/${page.url}` : null;
      })();
      manifest.push({
        id: page.id,
        url: page.url,
        via: page.via,
        readUrl,
        status,
        retrievedAt,
        waybackUrl,
        byteSize: Buffer.byteLength(text),
        sha256: createHash("sha256").update(text).digest("hex"),
      });
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
      process.stdout.write(`${page.id} ${status} ${page.via} ${text.length}\n`);
    }
  } finally {
    await browser.close();
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  }
};

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
