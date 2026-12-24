import file from "./district-line-changes.json";
import type { StateChamber } from "./state-legislative-roster";

/** Legislative districts whose lines changed between two elections, in people. */
const CHANGES = file.changes as Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>>;

/** The share of a district's people who moved in or out between the two elections, 0 where under half a percent did. */
export const movedShare = (between: "2022-2024" | "2024-2026", stateCode: string, chamber: StateChamber, district: string): number => CHANGES[between]![`${stateCode}|${chamber}`]?.[district] ?? 0;

/** Above this, the 2024 vote is worked out again for the district's present lines, or not given. */
export const LINES_MOVED = 0.015;
export const linesChangedAfter2024 = (stateCode: string, chamber: StateChamber, district: string): boolean => movedShare("2024-2026", stateCode, chamber, district) > LINES_MOVED;
