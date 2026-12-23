// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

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
});
