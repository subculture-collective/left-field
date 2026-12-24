/**
 * How each Massachusetts district voted on the ballot questions of November 2022, 2024 and 2026.
 *
 *     npx tsx scripts/build-massachusetts-question-votes.ts fetch DIR
 *     npx tsx scripts/build-massachusetts-question-votes.ts build DIR
 *
 * Writes src/rapid-acquisition/massachusetts-question-votes.json. Everything comes from the Secretary of the Commonwealth's
 * election statistics: the precinct file of each question, and the precinct file of each district's own general election that
 * year, which says which precincts vote in it. No precinct is shared between two districts of one chamber; the build stops if one
 * is, or if the districts of a chamber do not add up to the state.
 *
 * The statewide questions are described in src/rapid-acquisition/ballot-questions.ts. DIR is any folder outside the repository.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

import { seatFacts } from "@/lib/seat-facts";
import { MASSACHUSETTS_QUESTIONS } from "@/rapid-acquisition/ballot-questions";

const SITE = "https://electionstats.state.ma.us", OUT = "src/rapid-acquisition/massachusetts-question-votes.json", YEARS = [2022, 2024, 2026] as const;
const OFFICES = { house: 5, state_house: 8, state_senate: 9 } as const;
type Chamber = keyof typeof OFFICES;
/** The site's number for each statewide question. */
const STATEWIDE: Readonly<Record<string, number>> = {
  "MA-2022-1": 7390, "MA-2022-2": 7391, "MA-2022-4": 7393, "MA-2024-1": 11620, "MA-2024-2": 11621, "MA-2024-3": 11622, "MA-2024-5": 11624,
  "MA-2026-1": 11789, "MA-2026-2": 11790, "MA-2026-4": 11792, "MA-2026-5": 11793, "MA-2026-6": 11794, "MA-2026-8": 11796,
};
/** What the advisory questions, put to one house district at a time, told its representative to back. The two on abolishing Norfolk County are left out. */
const ADVISORY: readonly (readonly [year: (typeof YEARS)[number], topic: string, ids: readonly number[], stand: string])[] = [
  [2026, "democracy", [11762, 11763, 11765, 11766, 11767, 11782, 11783, 11786], "to cut the Speaker’s and Senate President’s control over legislators’ extra pay"],
  [2026, "health", [11761, 11764], "for single-payer health care"],
  [2026, "climate", [11759, 11760], "for a carbon fee paid back to residents"],
  [2026, "housing", [11769], "for a state social housing authority, paid for by taxes on vacant property and large fortunes"],
  [2024, "health", [11625, 11626, 11627, 11628, 11629, 11630, 11631, 11632, 11633, 11634, 11663], "for single-payer health care"],
  [2024, "climate", [11662], "for offshore and onshore wind power"],
  [2022, "health", [7395, 7396, 7398, 7400, 7405, 7407, 7409, 7411, 7416, 7421, 7423, 7425, 7428, 7432, 7436, 7438, 7440, 7445], "for single-payer health care"],
  [2022, "democracy", [7397, 7401, 7406, 7408, 7410, 7412, 7417, 7419, 7422, 7426, 7427, 7429, 7433, 7435, 7437, 7439, 7441, 7446], "to publish how legislators vote in committee"],
  [2022, "climate", [7399, 7402, 7420], "for a carbon fee paid back to residents"],
  [2022, "climate", [7418], "to bar public pension funds and colleges from investing in fossil fuels"],
];

async function get(folder: string, name: string, url: string): Promise<void> {
  if (existsSync(`${folder}/${name}`)) return;
  const answer = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (generic research client)" } });
  if (!answer.ok) throw new Error(`${answer.status} ${url}`);
  writeFileSync(`${folder}/${name}`, await answer.text());
  await new Promise((done) => setTimeout(done, 300));
}
/** The regular general elections on one page of results; a special election has "Special" in its row. */
const contests = (folder: string, year: number, chamber: Chamber): readonly Readonly<{ id: string; district: string }>[] => readFileSync(`${folder}/${chamber}-${year}.html`, "utf8").split(/<tr[^>]*id="election-id-/).slice(1).flatMap((part) => {
  const cells = [...part.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1]!.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim());
  return cells.slice(0, 5).some((cell) => /special/i.test(cell)) ? [] : [{ id: /^\d+/.exec(part)![0], district: cells[2]! }];
});
async function fetchAll(folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  for (const id of [...Object.values(STATEWIDE), ...ADVISORY.flatMap(([, , ids]) => ids)]) await get(folder, `question-${id}.csv`, `${SITE}/ballot_questions/download/${id}/precincts_include:1/`);
  for (const year of YEARS) for (const [chamber, office] of Object.entries(OFFICES)) {
    await get(folder, `${chamber}-${year}.html`, `${SITE}/elections/search/year_from:${year}/year_to:${year}/office_id:${office}/stage:General`);
    const list = contests(folder, year, chamber as Chamber);
    for (const { id } of list) await get(folder, `election-${id}.csv`, `${SITE}/elections/download/${id}/precincts_include:1/`);
    console.log(year, chamber, list.length);
  }
}

const cells = (line: string): string[] => [...`${line},`.matchAll(/("([^"]*)"|[^,]*),/g)].map((match) => (match[2] ?? match[1] ?? "").trim());
const file = (path: string): Readonly<{ head: readonly string[]; rows: readonly (readonly string[])[]; total: readonly string[] }> => {
  const [head, ...rest] = readFileSync(path, "utf8").split(/\r?\n/).filter((line) => line.trim() !== "").map(cells), isTotal = (row: readonly string[]): boolean => /^TOTAL/i.test(row[0] ?? "");
  return { head: head!, rows: rest.filter((row) => row[0] && !isTotal(row)), total: rest.find(isTotal)! };
};
const place = (row: readonly string[]): string => row.slice(0, 3).join("|"), number = (value: string | undefined): number => Number((value ?? "0").replace(/,/g, "") || 0);
const plain = (name: string): string => name.toLowerCase().replace(/&/g, "and").replace(/\bfirst\b/g, "1st").replace(/\bsecond\b/g, "2nd").replace(/\bthird\b/g, "3rd").replace(/\bfourth\b/g, "4th").replace(/\bfifth\b/g, "5th").replace(/[^a-z0-9]+/g, " ").trim();
const VACANT = "vacant:";
/**
 * Where only one precinct of a town votes in a race, the race files of 2022 give the town without the precinct. The ballots cast
 * there are the same in both files, so the precinct is the only one of that town with that many. A town with one
 * precinct needs no such match. Anything else stops the build.
 */
function namer(question: ReturnType<typeof file>): (row: readonly string[]) => string {
  return (row) => {
    if (row[1] || row[2]) return place(row);
    const town = question.rows.filter((one) => one[0] === row[0]), same = town.length === 1 ? town : town.filter((one) => one[one.length - 1] === row[row.length - 1]);
    if (same.length !== 1) throw new Error(`${same.length} precincts of ${row[0]} cast ${row[row.length - 1]} ballots`);
    return place(same[0]!);
  };
}
type Count = readonly [yes: number, no: number];
const sum = (rows: readonly Count[]): Count => rows.reduce<Count>((all, row) => [all[0] + row[0], all[1] + row[1]], [0, 0]);
const share = ([yes, no]: Count): string => ((100 * yes) / (yes + no)).toFixed(1);

function build(folder: string): void {
  const seats = seatFacts().filter(({ stateCode }) => stateCode === "MA"), whole = new Map<number, ReadonlyMap<string, readonly string[]>>(), names = new Map<string, string>();
  for (const year of YEARS) {
    const nameOf = namer(file(`${folder}/question-${STATEWIDE[`MA-${year}-1`]}.csv`)), districts = new Map<string, readonly string[]>();
    for (const chamber of Object.keys(OFFICES) as Chamber[]) {
      const seen = new Set<string>();
      let placed = 0;
      for (const { id, district } of contests(folder, year, chamber)) {
        const seat = seats.find((one) => one.chamber === chamber && (chamber === "house" ? Number(one.label.split("-")[1]) === Number(/\d+/.exec(district)?.[0]) : plain(one.label.replace(/^MA (?:House|Senate) /, "")) === plain(district)));
        // A vacant seat has no page. Its district still counts as asked, under the state's own name for it.
        const key = seat?.id ?? `${VACANT}${chamber}|${district}`;
        if (!seat) console.log(`no seat for ${chamber} ${district}; vacant?`); else if (chamber === "state_house") names.set(seat.id, district);
        if (districts.has(key)) throw new Error(`${chamber} ${district} has two general elections in ${year}`);
        const precincts = file(`${folder}/election-${id}.csv`).rows.map(nameOf);
        for (const one of precincts) if (seen.has(one)) throw new Error(`${one} votes in two ${chamber} districts in ${year}`); else seen.add(one);
        districts.set(key, precincts);
        placed += 1;
      }
      console.log(year, chamber, placed, "of", seats.filter((one) => one.chamber === chamber).length, "seats,", seen.size, "precincts");
    }
    whole.set(year, districts);
  }
  const chamberOf = new Map(seats.map((seat) => [seat.id, seat.chamber]));
  const questions = MASSACHUSETTS_QUESTIONS.map((question) => {
    const { head, rows, total } = file(`${folder}/question-${STATEWIDE[question.id]}.csv`), votes = new Map(rows.map((row) => [place(row), [number(row[3]), number(row[4])] as const]));
    if (head[3] !== "Yes" || head[4] !== "No") throw new Error(`columns of ${question.id}: ${head.join(",")}`);
    const statewide = sum([...votes.values()]);
    if (statewide[0] !== number(total[3]) || statewide[1] !== number(total[4])) throw new Error(`${question.id} does not add up: ${statewide.join()} and ${total.join()}`);
    if (Number(share(statewide)) !== question.statewideYes) console.log(`${question.id}: the list says ${question.statewideYes}%, the count is ${share(statewide)}%`);
    const lines = [...whole.get(question.year)!].map(([key, precincts]) => [key, ...sum(precincts.map((one) => votes.get(one) ?? (() => { throw new Error(`${one} has no line for ${question.id}`); })()))] as const);
    for (const chamber of Object.keys(OFFICES)) {
      const all = sum(lines.filter(([key]) => (chamberOf.get(key) ?? key.slice(VACANT.length).split("|")[0]) === chamber).map(([, yes, no]) => [yes, no]));
      if (all.join() !== statewide.join()) throw new Error(`the ${chamber} districts add up to ${all.join()} on ${question.id}, not ${statewide.join()}`);
    }
    return { id: question.id, page: `${SITE}/ballot_questions/view/${STATEWIDE[question.id]}/`, statewide, rows: lines.filter(([key]) => !key.startsWith(VACANT)) };
  });
  const advisory = ADVISORY.flatMap(([year, topic, ids, stand]) => ids.map((id) => {
    const { head, rows, total } = file(`${folder}/question-${id}.csv`), asked = new Set(rows.map(namer(file(`${folder}/question-${STATEWIDE[`MA-${year}-1`]}.csv`)))), houses = [...whole.get(year)!].filter(([key]) => chamberOf.get(key) === "state_house" || key.startsWith(`${VACANT}state_house|`));
    if (head[3] !== "Yes" || head[4] !== "No") throw new Error(`columns of ${id}`);
    const fits = houses.map(([seat, precincts]) => ({ seat, same: precincts.filter((one) => asked.has(one)).length, of: precincts.length })).sort((left, right) => right.same - left.same)[0]!;
    if (fits.same !== fits.of || asked.size !== fits.of) throw new Error(`question ${id} was put in ${asked.size} precincts, and ${fits.same} of them are ${fits.seat}'s ${fits.of}`);
    const vacant = fits.seat.startsWith(VACANT);
    return { year, seat: vacant ? null : fits.seat, district: vacant ? fits.seat.split("|")[1]! : names.get(fits.seat)!, topic, stand, yes: number(total[3]), no: number(total[4]), page: `${SITE}/ballot_questions/view/${id}/` };
  }));
  writeFileSync(OUT, `{\n"readOn": "${new Date().toISOString().slice(0, 10)}",\n"questions": [\n${questions.map(({ rows, ...rest }) => `{${JSON.stringify(rest).slice(1, -1)},"rows":[\n${rows.map((row) => JSON.stringify(row)).join(",\n")}\n]}`).join(",\n")}\n],\n"advisory": [\n${advisory.map((one) => JSON.stringify(one)).join(",\n")}\n]\n}\n`);
  for (const { id, statewide, rows } of questions) console.log(id, share(statewide), "% yes;", rows.length, "districts");
  for (const one of advisory) console.log(one.year, one.seat, one.district, share([one.yes, one.no]), one.stand);
}

const [command, folder] = process.argv.slice(2);
if (command === "fetch" && folder) void fetchAll(folder); else if (command === "build" && folder) build(folder); else throw new Error("fetch DIR or build DIR");
