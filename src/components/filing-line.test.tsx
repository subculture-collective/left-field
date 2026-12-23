import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { filingFor, type SeatFiling } from "@/rapid-acquisition/filing-deadlines";

import { FilingLine, SeatFilingLine } from "./filing-line";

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

describe("SeatFilingLine", () => {
  const text = (seat: Parameters<typeof SeatFilingLine>[0]["seat"]): string => render(<SeatFilingLine seat={seat} />).container.textContent!;

  it("uses the state's retained guide when there is one, with its fees and sources", () => {
    const { container } = render(<SeatFilingLine seat={{ stateCode: "NJ", chamber: "state_senate", nextElection: 2027 }} />);
    expect(container.textContent).toMatch(/^Filing deadline: Mar 29, 2027, before 4 p\.m\., for the Jun 8, 2027 primary\./);
    expect(container.textContent).toContain("Fees and signatures: 250 signatures");
    expect(screen.getByRole("link", { name: "New Jersey Legislature, P.L. 2025, c. 20" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Sources and notes/ })).not.toBeInTheDocument();
  });

  it("uses the guide for Texas's 2028 filing even though its fees are not published yet", () => {
    expect(text({ stateCode: "TX", chamber: "house", nextElection: 2028 })).toMatch(/^Filing deadline: Dec 13, 2027, 6 p\.m\., for the Mar 7, 2028 primary\./);
  });

  it("gives the calendar's date and primary for a seat with no guide, and links its sources and calendar file", () => {
    const { container } = render(<SeatFilingLine seat={{ stateCode: "NY", chamber: "house", nextElection: 2028 }} />);
    expect(container.textContent).toMatch(/^Filing deadline: Apr 6, 2028, for the Jun 27, 2028 primary\. Designating petitions are due by the twelfth Thursday before the primary\./);
    expect(container.textContent).toContain("Worked out from the state’s election law; the state has not published the date yet.");
    expect(container.textContent).toMatch(/Checked Dec 23, 2026\. Sources and notes; add NY dates to your calendar\.$/);
    expect(screen.getByRole("link", { name: "Sources and notes" })).toHaveAttribute("href", "/calendar#ny-2028-congress");
    expect(screen.getByRole("link", { name: "add NY dates to your calendar" })).toHaveAttribute("href", "/calendar/filing-deadlines.ics?state=NY");
  });

  it("keeps the abbreviation's period in a time of day, as the guide does", () => {
    expect(text({ stateCode: "KY", chamber: "governor", nextElection: 2027 })).toMatch(/^Filing deadline: Jan 8, 2027, 4 p\.m\., for the May 18, 2027 primary\./);
  });

  it("does not say a date the state printed was worked out", () => {
    const line = text({ stateCode: "HI", chamber: "house", nextElection: 2028 });
    expect(line).toMatch(/^Filing deadline: Jun 6, 2028/);
    expect(line).not.toContain("Worked out");
  });

  it("names the runoff when the state holds one", () => {
    expect(text({ stateCode: "AL", chamber: "house", nextElection: 2028 })).toMatch(/^Filing deadline: Nov 12, 2027, 5 p\.m\., for the Mar 7, 2028 primary\..* Runoff, if needed: Apr 4, 2028\./);
  });

  it("says no deadline is set, and still gives the primary and runoff, when the state has none", () => {
    expect(text({ stateCode: "SC", chamber: "house", nextElection: 2028 })).toMatch(/^Filing deadline: not set for 2028\. Primary: Jun 13, 2028\. From 2027 the law closes filing.* Runoff, if needed: Jun 27, 2028\./);
    const line = text({ stateCode: "MA", chamber: "state_house", nextElection: 2028 });
    expect(line).toMatch(/^Filing deadline: not set for 2028\. The law says the last Tuesday in May/);
    expect(line).not.toContain("Primary:");
  });

  it("gives the legislature's own date where its row differs from Congress's", () => {
    expect(text({ stateCode: "NM", chamber: "state_house", nextElection: 2028 })).toMatch(/^Filing deadline: Mar 14, 2028, for the Jun 6, 2028 primary\./);
    expect(text({ stateCode: "NM", chamber: "house", nextElection: 2028 })).toMatch(/^Filing deadline: Feb 1, 2028, for the Jun 6, 2028 primary\./);
  });

  it("renders nothing for a seat with no next election or no calendar row", () => {
    expect(render(<SeatFilingLine seat={{ stateCode: "NY", chamber: "house", nextElection: null }} />).container).toBeEmptyDOMElement();
    expect(render(<SeatFilingLine seat={{ stateCode: "NY", chamber: "house", nextElection: 2030 }} />).container).toBeEmptyDOMElement();
  });
});
