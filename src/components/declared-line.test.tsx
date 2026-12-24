// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { Declared, DeclaredPage } from "@/lib/declared-candidates";
import { seatFactsFor } from "@/lib/seat-facts";
import { DeclaredLine, DeclaredList } from "./declared-line";

afterEach(cleanup);
const seat = seatFactsFor("seat_state_va_upper_11_1")!, page: DeclaredPage = { state: "VA", office: "upper", title: "2027 Virginia Senate election", at: "2026-12-22", url: "https://en.wikipedia.org/w/index.php?oldid=1" };
const person: Declared = { state: "VA", office: "upper", district: "11", name: "Ana Example", party: "Democratic", step: "running", holder: false, who: "teacher", source: { publisher: "The Paper", title: "", date: "2026-12-01", url: "https://example.com/a" } };

describe("who says they are running, on a seat", () => {
  it("names each person with the report behind them", () => {
    render(<DeclaredLine seat={seat} declared={{ page, others: [person, { ...person, name: "Bo Sample", party: "Undecided", step: "considering", who: "", source: { ...person.source, date: "" } }], holder: { ...person, holder: true } }} />);
    expect(screen.getByText("Running in 2027:").parentElement).toHaveTextContent(`Running in 2027: Ana Example (Democratic, teacher): running, The Paper on Ana Example, Dec 1, 2026; Bo Sample: considering it, The Paper on Bo Sample. From Wikipedia’s list of Dec 22, 2026. ${seat.holder} is running again. The state’s own list comes after filing closes.`);
  });
  it("says after the last day to file that the state's list decides", () => {
    const after = new Date("2027-04-02T16:00:00Z"), { container, rerender } = render(<DeclaredLine seat={seat} now={after} declared={{ page, others: [person], holder: null }} />);
    expect(container).toHaveTextContent("Before filing closed: Ana Example (Democratic, teacher): running, The Paper on Ana Example, Dec 1, 2026. From Wikipedia’s list of Dec 22, 2026. The state’s own list says who is on the ballot.");
    rerender(<DeclaredList now={new Date("2027-03-30T16:00:00Z")} seats={[seatFactsFor("seat_state_nj_upper_23_1")!]} />);
    expect(container).toHaveTextContent("before filing closed, not a list of candidates");
  });
  it("says nobody else has come forward only where somebody lists them", () => {
    const { container, rerender } = render(<DeclaredLine seat={seat} declared={{ page, others: [], holder: null }} />);
    expect(container).toHaveTextContent("Running in 2027: nobody else has said they are running, going by Wikipedia’s list of Dec 22, 2026.");
    rerender(<DeclaredLine seat={seat} declared={null} />);
    expect(container).toBeEmptyDOMElement();
  });
  it("lists seats with somebody in the race and nothing for a state without one", () => {
    const { container, rerender } = render(<DeclaredList seats={[seatFactsFor("seat_state_nj_upper_23_1")!, seatFactsFor("seat_state_nj_upper_11_1")!]} />);
    expect(screen.getAllByRole("link", { name: /^NJ Senate/ })).toHaveLength(1);
    rerender(<DeclaredList seats={[seatFactsFor("seat_state_ny_lower_57_1")!]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
