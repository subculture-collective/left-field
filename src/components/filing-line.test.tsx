import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { filingFor, type SeatFiling } from "@/rapid-acquisition/filing-deadlines";

import { FilingLine } from "./filing-line";

describe("FilingLine", () => {
  it("leads with the deadline and links the official source", () => {
    const { container } = render(<FilingLine filing={filingFor("NJ", "state_senate", 2027)} />);
    expect(container.textContent).toMatch(/^Filing deadline: Mar 29, 2027, before 4 p\.m\., for the Jun 8, 2027 primary\./);
    expect(container.textContent).toContain("Fees and signatures: 250 signatures from voters of the candidate's party in the district.");
    expect(container.textContent).toContain("Checked Dec 22, 2026.");
    expect(screen.getByRole("link", { name: "New Jersey Division of Elections, 2027 Primary Election Timeline" })).toHaveAttribute("href", "https://www.nj.gov/state/elections/assets/pdf/chrons/2027-chron-primary-election.pdf");
    expect(screen.getByRole("link", { name: "New Jersey Legislature, P.L. 2025, c. 20" })).toBeInTheDocument();
  });

  it("says a rule is not published and when that was checked", () => {
    const { container } = render(<FilingLine filing={filingFor("MS", "state_house", 2027)} />);
    expect(container.textContent).toContain("Fees and signatures: not published for 2027 when checked Dec 22, 2026. The 2026 guide asks a party candidate for a $250 fee");
  });

  it("says a date is not published and when that was checked", () => {
    const notPublished = { status: "not_published", checkedOn: "2026-12-22", text: "", evidence: [{ sourceId: "tx-important-election-dates-html", quote: "" }] } as const;
    const filing: SeatFiling = { stateCode: "TX", electionYear: 2028, deadline: notPublished, primary: notPublished, toFile: notPublished };
    const { container } = render(<FilingLine filing={filing} />);
    expect(container.textContent).toMatch(/^Filing deadline: not published for 2028 when checked Dec 22, 2026\. Primary: not published for 2028 when checked Dec 22, 2026\./);
  });

  it("renders nothing for a seat with no retained calendar", () => {
    expect(render(<FilingLine filing={null} />).container).toBeEmptyDOMElement();
  });
});
