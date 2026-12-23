import { execFileSync, spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { answerOf, questionFor } from "./ballot-questions";
import { readRetainedSource, type SourceLock } from "./intake/source-lock";
import { districtName, isCandidateRow, type PrecinctOffice, type PrecinctRow, type VoteSide } from "./precinct-vote-allocation";

const OFFICES: Readonly<Record<string, PrecinctOffice>> = { "US PRESIDENT": "president", "US HOUSE": "us_house", "STATE HOUSE": "lower", "STATE SENATE": "upper" };
const fail = (code: string): never => { throw new Error(`STATE_DISTRICT_PRESIDENTIAL_${code}`); };

function csvLine(line: string): string[] {
  if (!line.includes('"')) return line.split(",");
  const fields: string[] = []; let field = "", quoted = false;
  for (let index = 0; index < line.length; index++) {
    const character = line[index]!;
    if (quoted) { if (character === '"' && line[index + 1] === '"') { field += '"'; index++; } else if (character === '"') quoted = false; else field += character; }
    else if (character === '"') quoted = true;
    else if (character === ",") { fields.push(field); field = ""; } else field += character;
  }
  fields.push(field);
  return fields;
}

/** One state's general-election rows from a retained MIT Election Lab archive: president, Congress, legislature and the ballot questions Left Field follows. */
export async function* precinctRows(root: string, lock: SourceLock, id: string, stateCode: string, year: 2022 | 2024): AsyncGenerator<PrecinctRow> {
  const { entry } = readRetainedSource(lock, id, root);
  const path = join(root, entry.retainedPath!), files = execFileSync("unzip", ["-Z1", path]).toString("utf8").split("\n").filter((name) => /\.csv$/i.test(name) && !name.startsWith("__MACOSX"));
  if (files.length !== 1) fail(`ARCHIVE_FILES:${id}:${files.length}`);
  const child = spawn("unzip", ["-p", path, files[0]!], { stdio: ["ignore", "pipe", "inherit"] });
  const closed = new Promise<number | null>((resolve, reject) => { child.once("error", reject); child.once("close", resolve); });
  let column: Record<string, number> | null = null;
  for await (const line of createInterface({ input: child.stdout, crlfDelay: Infinity })) {
    const cells = csvLine(line);
    if (!column) { column = Object.fromEntries(cells.map((name, index) => [name.trim(), index])); continue; }
    const at = (name: string): string => cells[column![name] ?? fail(`COLUMN_MISSING:${id}:${name}`)] ?? "";
    const contest = at("office"), office = OFFICES[contest], place = { county: at("county_fips").replace(/\.0$/, "").padStart(5, "0"), jurisdiction: at("jurisdiction_name"), precinct: at("precinct"), total: at("mode") === "TOTAL", votes: Number(at("votes")) };
    const question = office ? undefined : questionFor(stateCode, year, contest), answer = question && answerOf(at("candidate"));
    if (question && answer && Number.isFinite(place.votes)) { yield { ...place, office: "question", district: question.id, side: "other", candidate: answer }; continue; }
    if (!office || (office === "president" && year !== 2024) || at("special") === "TRUE" || at("stage") !== "GEN") continue;
    const candidate = at("candidate");
    if (!isCandidateRow(candidate) || !Number.isFinite(place.votes)) continue;
    const district = at("district");
    if (office !== "president" && (district === "" || district === "STATEWIDE" && office !== "us_house")) continue;
    const party = at("party_simplified");
    const side: VoteSide = office === "president"
      ? candidate.includes("HARRIS") ? "democratic" : candidate.includes("TRUMP") ? "republican" : "other"
      : party === "DEMOCRAT" ? "democratic" : party === "REPUBLICAN" ? "republican" : "other";
    yield { ...place, office, district: office === "president" ? "" : office === "us_house" ? district.replace(/^0+(?=\d)/, "") : districtName(district), side, candidate };
  }
  if (await closed !== 0) fail(`UNZIP:${id}`);
}
