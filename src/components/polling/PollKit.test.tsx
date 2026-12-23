// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { TargetSet } from "@/lib/polling/targets";

import { PollKit } from "./PollKit";

afterEach(() => { cleanup(); window.localStorage.clear(); });

/** 1,000 synthetic respondents: sex and age skewed, one question. */
function syntheticCsv(): string {
  const lines = ["id,gender,age,vote"];
  for (let index = 0; index < 1000; index++) {
    const female = index % 10 < 7;
    const age = index % 5 === 0 ? 70 : index % 5 === 1 ? 52 : index % 5 === 2 ? 38 : 24;
    lines.push(`${index},${female ? "Female" : "Male"},${age},"${index % 3 === 0 ? "Smith, A." : "Jones"}"`);
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** A district whose Census counts give only sex, so the targets are the shares of these two counts. */
const targetSet = (male: number, female: number): TargetSet => ({
  key: "test-district", label: "Test district", scope: "house", adults: male + female, citizenSharePercent: null, redrawn: false,
  dimensions: [{ id: "sex", label: "Sex", universe: "Adults", unavailable: null, categories: [{ id: "male", label: "Male", count: male }, { id: "female", label: "Female", count: female }] }],
});

describe("PollKit", () => {
  it("renders with no query and no targets", () => {
    render(<PollKit initial={null} states={[]} />);
    expect(screen.getByRole("heading", { name: "Assumptions" })).toBeTruthy();
    expect(screen.getAllByText(/margin for a random sample of this size/i).length).toBeGreaterThan(0);
  });

  it("takes a pasted file through mapping, raking and toplines without storing the rows", () => {
    render(<PollKit initial={null} states={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /Weight and report/ }));
    fireEvent.change(screen.getByLabelText("Or paste the CSV text here"), { target: { value: syntheticCsv() } });
    fireEvent.click(screen.getByRole("button", { name: "Use pasted text" }));
    expect(screen.getByText(/1,000 respondents, 4 columns/)).toBeTruthy();

    // Targets typed by hand: 50/50 sex.
    fireEvent.change(screen.getByLabelText("Male (%)"), { target: { value: "50" } });
    fireEvent.change(screen.getByLabelText("Female (%)"), { target: { value: "50" } });

    const results = screen.getByRole("region", { name: "Weighting result" });
    expect(within(results).getByText(/converged/)).toBeTruthy();
    expect(within(results).getByRole("table", { name: "Fit to targets" })).toBeTruthy();

    fireEvent.click(screen.getByLabelText("vote"));
    const toplines = screen.getByRole("region", { name: "Toplines" });
    expect(within(toplines).getByText("Jones")).toBeTruthy();
    expect(within(toplines).getByText("Smith, A.")).toBeTruthy();

    // Respondent rows are never written to storage.
    const stored = JSON.stringify(Object.fromEntries(Object.entries(window.localStorage)));
    expect(stored).not.toContain("Smith");
  });

  it("says why when a target category has nobody in it and offers a merge", () => {
    render(<PollKit initial={null} states={[]} />);
    fireEvent.click(screen.getByRole("button", { name: /Weight and report/ }));
    const csv = ["sex,age,educ"].concat(Array.from({ length: 60 }, (_, index) => `${index % 2 ? "M" : "F"},${index % 2 ? 25 : 50},Bachelor's degree`)).join("\n");
    fireEvent.change(screen.getByLabelText("Or paste the CSV text here"), { target: { value: csv } });
    fireEvent.click(screen.getByRole("button", { name: "Use pasted text" }));
    fireEvent.change(screen.getByLabelText("65 and older (%)"), { target: { value: "20" } });
    for (const [label, value] of [["18 to 29", "30"], ["30 to 44", "30"], ["45 to 64", "20"]]) fireEvent.change(screen.getByLabelText(`${label} (%)`), { target: { value } });
    expect(screen.getAllByText(/nobody answered/i).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: /^Merge/ }).length).toBeGreaterThan(0);
  });

  it("shows a subgroup's share of the sample on the Plan step as a percentage, not a fraction", () => {
    render(<PollKit initial={targetSet(500, 500)} states={[]} />);
    const table = screen.getByRole("table", { name: "Margin inside each group" });
    expect(within(table).getByRole("row", { name: /Sex: Male/ })).toHaveTextContent(/Sex: Male50\.0%/);
    expect(within(table).getByRole("row", { name: /Sex: Female/ })).toHaveTextContent(/Sex: Female50\.0%/);
    expect(table).not.toHaveTextContent(/\b0\.5%/);
  });

  it("scales the subgroup shares of an uneven target to add up to 100%", () => {
    render(<PollKit initial={targetSet(600, 400)} states={[]} />);
    const table = screen.getByRole("table", { name: "Margin inside each group" });
    expect(within(table).getByRole("row", { name: /Sex: Male/ })).toHaveTextContent(/Sex: Male60\.0%/);
    expect(within(table).getByRole("row", { name: /Sex: Female/ })).toHaveTextContent(/Sex: Female40\.0%/);
  });

  it("says no targets are set on the Plan step until there are some", () => {
    render(<PollKit initial={null} states={[]} />);
    expect(screen.getByText(/no targets are set yet, so there are no subgroup shares/)).toBeTruthy();
  });
});
