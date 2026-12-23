import { CITY_ELECTIONS_2027, CITY_ELECTIONS_CHECKED_ON, CITY_FILING_RULES, type CityDeadlineBasis, type CityElection } from "@/rapid-acquisition/city-elections";
import { US_STATE_NAMES } from "@/rapid-acquisition/us-states";

import { calendarFile, daysUntil, type CalendarEvent } from "./filing-calendar";
import { csvCell } from "./seat-finder";

export const CITY_OFFICE_CHOICES = { mayor: "Mayor", council: "City council" } as const;
export const CITY_SORT_CHOICES = { filing: "Filing date", harris: "Harris margin, highest first", city: "State and city" } as const;
export const CITY_WHEN_CHOICES = { open: "Still open to file", all: "Every city" } as const;
export const CITY_BASIS_WORDS: Readonly<Record<CityDeadlineBasis, string>> = { published: "Published", reported: "Reported", law: "From the law", open: "Not confirmed" };
export interface CityQuery { readonly state: string; readonly office: keyof typeof CITY_OFFICE_CHOICES | ""; readonly when: keyof typeof CITY_WHEN_CHOICES; readonly sort: keyof typeof CITY_SORT_CHOICES }

const pick = <K extends string>(value: unknown, choices: Readonly<Record<K, string>>, fallback: K): K => typeof value === "string" && Object.prototype.hasOwnProperty.call(choices, value) ? value as K : fallback;
export function parseCityQuery(params: Readonly<Record<string, string | string[] | undefined>>): CityQuery {
  return {
    state: typeof params.state === "string" && params.state.toUpperCase() in US_STATE_NAMES ? params.state.toUpperCase() : "",
    office: pick<keyof typeof CITY_OFFICE_CHOICES | "">(params.office, { ...CITY_OFFICE_CHOICES, "": "" }, ""), when: pick(params.when, CITY_WHEN_CHOICES, "open"), sort: pick(params.sort, CITY_SORT_CHOICES, "filing"),
  };
}
export const cityQuerySearch = (query: Partial<CityQuery>, page = 1): string => {
  const params = new URLSearchParams(Object.entries(query).filter(([key, value]) => value && !(key === "when" && value === "open") && !(key === "sort" && value === "filing")) as [string, string][]);
  if (page > 1) params.set("page", String(page));
  return params.size > 0 ? `?${params}` : "";
};

const isMayor = (name: string): boolean => /^mayor/i.test(name);
const isCouncil = (name: string): boolean => /council|commission|alder|selectmen/i.test(name);
export const electsMayor = (city: CityElection): boolean => city.offices.some(({ name }) => isMayor(name));
/** Closed means the last day to file is behind us. A city with no confirmed day stays in the list until its election. */
export const filingClosed = (city: CityElection, now: Date): boolean => city.deadline.date !== null ? daysUntil(city.deadline.date, now) < 0 : city.general !== null && daysUntil(city.general, now) < 0;

const byName = (left: CityElection, right: CityElection): number => left.stateCode.localeCompare(right.stateCode) || left.city.localeCompare(right.city);
/** A city without a date comes after the dated ones, in the order of its election. */
const byFiling = (left: CityElection, right: CityElection): number => (left.deadline.date ?? "9999").localeCompare(right.deadline.date ?? "9999") || (left.general ?? "9999").localeCompare(right.general ?? "9999") || byName(left, right);
const byHarris = (left: CityElection, right: CityElection): number => (right.president?.margin ?? -999) - (left.president?.margin ?? -999) || byName(left, right);
export function findCities(query: CityQuery, now: Date, cities: readonly CityElection[] = CITY_ELECTIONS_2027): CityElection[] {
  return cities.filter((city) => (!query.state || city.stateCode === query.state) && (!query.office || city.offices.some(({ name }) => (query.office === "mayor" ? isMayor : isCouncil)(name))) && (query.when === "all" || !filingClosed(city, now)))
    .sort(query.sort === "harris" ? byHarris : query.sort === "city" ? byName : byFiling);
}

/** The next days to close, with the cities of one state that share a day kept together. */
export function nextToClose(now: Date, limit = 6): { readonly date: string; readonly stateCode: string; readonly cities: readonly CityElection[] }[] {
  const groups = new Map<string, CityElection[]>();
  for (const city of findCities({ state: "", office: "", when: "open", sort: "filing" }, now)) {
    if (!city.deadline.date) break;
    const key = `${city.deadline.date} ${city.stateCode}`;
    groups.set(key, [...groups.get(key) ?? [], city]);
  }
  return [...groups.values()].slice(0, limit).map((cities) => ({ date: cities[0]!.deadline.date!, stateCode: cities[0]!.stateCode, cities }));
}
export const citiesInState = (stateCode: string, cities: readonly CityElection[] = CITY_ELECTIONS_2027): CityElection[] => cities.filter((city) => city.stateCode === stateCode).sort(byFiling);
/** The row on /cities, with the filter that keeps a city whose filing has closed on the page. */
export const cityHref = (city: CityElection, now: Date): string => `/cities${cityQuerySearch({ state: city.stateCode, when: filingClosed(city, now) ? "all" : "open" })}#${city.id}`;
export const cityOfArea = (area: string, cities: readonly CityElection[] = CITY_ELECTIONS_2027): CityElection | undefined => cities.find((city) => city.area === area);
export const cityLabel = (city: Pick<CityElection, "city" | "stateCode">): string => `${city.city}, ${city.stateCode}`;
/** "noon" or "5 p.m.", from the city itself or from the rule it files under. */
export const deadlineTime = ({ deadline }: CityElection): string | null => deadline.date === null ? null : deadline.time ?? (deadline.rule ? CITY_FILING_RULES[deadline.rule]?.time ?? null : null);
export const deadlineText = ({ deadline }: CityElection): string => deadline.text ?? (deadline.rule ? CITY_FILING_RULES[deadline.rule]?.text ?? "" : "");
/** "3 of 7 seats", "all 9 seats", or just what is known. */
export function seatsUp({ up, total }: CityElection["offices"][number]): string {
  if (up === null) return total === null ? "" : `some of ${total} seats`;
  if (total === null) return `${up} ${up === 1 ? "seat" : "seats"}`;
  return total === 1 ? "" : up === total ? `all ${total} seats` : `${up} of ${total} seats`;
}
export const cityMargin = (city: CityElection): string | null => {
  if (!city.president) return null;
  const { margin, from } = city.president, points = from === "districts" ? Math.abs(margin).toFixed(0) : Math.abs(margin).toFixed(1);
  return `${from === "districts" ? "About " : ""}${margin >= 0 ? "Harris" : "Trump"} +${points}`;
};

const BASIS_SENTENCE: Readonly<Record<CityDeadlineBasis, string>> = { published: "An official page gives this date.", reported: "From a news report or another unofficial page.", law: "Worked out from the law or charter; the city has not published it.", open: "" };
/** Filing days, primaries, elections and runoffs as all-day events. */
export function cityCalendarFile(cities: readonly CityElection[], page: string): string {
  const events = cities.flatMap((city): CalendarEvent[] => {
    const url = `${page}${cityQuerySearch({ state: city.stateCode, when: "all" })}#${city.id}`, name = cityLabel(city), confirm = `Checked ${CITY_ELECTIONS_CHECKED_ON}. Confirm with the city before you rely on it.`, time = deadlineTime(city);
    const event = (kind: string, date: string | null | undefined, title: string, description: string): CalendarEvent[] => date ? [{ uid: `${city.id}-2027-${kind}`, date, summary: `${name}: ${title}`, description: `${description} ${confirm}`.trim(), url }] : [];
    return [
      ...event("deadline", city.deadline.date, "last day to file for city office", [time ? `Due by ${time.replace(/\.$/, "")}.` : "", deadlineText(city), BASIS_SENTENCE[city.deadline.basis]].filter(Boolean).join(" ")),
      ...event("primary", city.primary?.date, city.primary?.kind?.startsWith("preliminary") ? "preliminary election" : "city primary", ""),
      ...event("general", city.general, "city election", ""), ...event("runoff", city.runoff, "city runoff", ""),
    ];
  });
  return calendarFile("Left Field city elections", CITY_ELECTIONS_CHECKED_ON, events);
}

type Column = readonly [header: string, value: (city: CityElection) => string | number | null];
const COLUMNS: readonly Column[] = [
  ["city", ({ city }) => city], ["state", ({ stateCode }) => stateCode], ["offices_up", ({ offices }) => offices.map((office) => [office.name, seatsUp(office)].filter(Boolean).join(", ")).join("; ")], ["offices_basis", ({ seats }) => seats],
  ["filing_opens", ({ opens }) => opens], ["filing_deadline", ({ deadline }) => deadline.date], ["filing_time", (city) => deadlineTime(city)], ["filing_basis", ({ deadline }) => deadline.basis], ["filing_rule", (city) => deadlineText(city) || null],
  ["primary", ({ primary }) => primary?.date ?? null], ["primary_type", ({ primary }) => primary?.kind ?? null], ["election", ({ general }) => general], ["runoff", ({ runoff }) => runoff], ["ballot", ({ ballot }) => ballot],
  ["president_2024_harris_margin", ({ president }) => president?.margin ?? null], ["president_2024_basis", ({ president }) => president?.from ?? null], ["census_area", ({ area }) => area], ["note", ({ note }) => note], ["sources", ({ sources }) => sources.map(({ url }) => url).join(" ")], ["checked_on", () => CITY_ELECTIONS_CHECKED_ON],
];
export const citiesCsv = (cities: readonly CityElection[]): string => `${[COLUMNS.map(([header]) => header).join(","), ...cities.map((city) => COLUMNS.map(([, value]) => csvCell(value(city))).join(","))].join("\r\n")}\r\n`;
