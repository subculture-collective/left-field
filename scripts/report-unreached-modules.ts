/**
 * Lists the src/ and scripts/ modules that the site, the workflows, the deploy
 * files and the runbook commands do not reach. Tests are not roots. A file run
 * only by hand, and named in no runbook, shows up here.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import ts from "typescript";

const code = /\.(?:ts|tsx|mts|cjs|mjs|js|py|sh)$/;
const test = /\.(?:test|spec)\.(?:ts|tsx|mjs|py|sh)$|^src\/test\/|\/test_[^/]*\.py$|(?:^|\/)scripts\/test-[^/]*\.py$/;
// Entry points: what the framework and its tools load by name, and what names commands.
const rootPaths = ["src/app", "src/proxy.ts", "src/middleware.ts", "src/instrumentation.ts", "next.config.ts", "drizzle.config.ts", "playwright.config.ts",
  ".github/workflows", ".gitea/workflows", "deploy", "Makefile", "docker-compose.yml", "README.md", "DEVELOPMENT.md", "docs/operations", "docs/data"];

function walk(root: string, path: string): string[] {
  const full = join(root, path);
  if (!existsSync(full)) return [];
  if (!statSync(full).isDirectory()) return [path];
  return readdirSync(full).flatMap(name => name === "node_modules" || name === "__pycache__" ? [] : walk(root, `${path}/${name}`));
}

export function findUnreached(root: string): { path: string; lines: number }[] {
  const npm: Record<string, string> = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts ?? {};
  const seen = new Set<string>(), commands = new Set<string>(), queue: string[] = [];

  const isFile = (path: string) => existsSync(join(root, path)) && statSync(join(root, path)).isFile();
  const reach = (base: string) => {
    const found = ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts", "/index.tsx"].map(suffix => base + suffix).find(isFile);
    if (found && code.test(found) && !seen.has(found) && !test.test(found)) { seen.add(found); queue.push(found); }
  };
  const run = (name: string) => {
    if (commands.has(name) || npm[name] === undefined) return;
    commands.add(name);
    for (const hook of [`pre${name}`, `post${name}`]) run(hook);
    scanText(npm[name]);
  };
  function scanText(text: string): void {
    for (const [, name] of text.matchAll(/\bnpm (?:run (?:--?[a-z-]+ )*|(?=(?:start|test)\b))([a-z0-9][a-z0-9:_-]*)/g)) run(name!);
    for (const [path] of text.matchAll(/\b(?:src|scripts|deploy|tools)\/[\w./-]*\w/g)) if (code.test(path)) reach(path);
  }

  for (const path of rootPaths.flatMap(path => walk(root, path))) {
    if (test.test(path)) continue;
    if (code.test(path)) reach(path);
    else scanText(readFileSync(join(root, path), "utf8"));
  }
  while (queue.length) {
    const file = queue.pop()!, text = readFileSync(join(root, file), "utf8");
    if (!/\.(?:ts|tsx|mts|cjs|mjs|js)$/.test(file)) { scanText(text); continue; }
    const relativeTo = (specifier: string) => relative(root, resolve(root, dirname(file), specifier));
    for (const { fileName } of ts.preProcessFile(text, true, true).importedFiles) {
      if (fileName.startsWith("@/")) reach(`src/${fileName.slice(2)}`);
      else if (fileName.startsWith(".")) reach(relativeTo(fileName));
    }
    // Files and npm commands a module starts by name.
    for (const [, path] of text.matchAll(/(?:["'`=,]|\.\/)((?:src|scripts|deploy|tools)\/[\w./-]*\w)/g)) if (code.test(path!)) reach(path!);
    for (const [, path] of text.matchAll(/["'`](\.\.?\/[\w./-]+)["'`]/g)) if (code.test(path!)) reach(relativeTo(path!));
    for (const [, name] of text.matchAll(/["']run["'],\s*["']([a-z0-9:_-]+)["']/g)) run(name!);
  }

  return [...walk(root, "src"), ...walk(root, "scripts")]
    .filter(path => code.test(path) && !test.test(path) && !/\.d\.[cm]?ts$/.test(path) && !seen.has(path))
    .sort()
    .map(path => ({ path, lines: readFileSync(join(root, path), "utf8").split("\n").length - 1 }));
}

if (process.argv[1]?.endsWith("report-unreached-modules.ts")) {
  const unreached = findUnreached(process.cwd());
  for (const { path, lines } of unreached) console.log(`${String(lines).padStart(6)}  ${path}`);
  console.log(`${unreached.length} modules, ${unreached.reduce((sum, file) => sum + file.lines, 0)} lines not reached`);
}
