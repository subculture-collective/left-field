// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { PlanSeat, TargetShare } from "@/lib/campaign-math";

import { CampaignPlanner } from "./campaign-planner";

afterEach(() => { cleanup(); window.history.replaceState(null, "", "/"); });

const seat = (patch: Partial<PlanSeat> = {}): PlanSeat => ({
  id: "seat_test", label: "NY-99", office: "U.S. House", holder: "Holder", party: "Democratic", nextElection: 2028, race: "primary",
  turnout: { primary: [{ value: 10_000, label: "Last Democratic primary, 2026", source: "10,000 votes." }, { value: 16_000, label: "A typical contested primary here", source: "16,000 votes." }], general: [{ value: 40_000, label: "Last general election, 2024", source: "40,000 votes." }] },
  generalBase: { value: 38, label: "Harris’s share in 2024", source: "Harris took 38% of the votes for her or Trump." }, runoffShare: null, advance: 1, shared: [], ...patch,
});
const targets: readonly TargetShare[] = [{ advance: 1, candidates: 3, contests: 40, share: 38.4, medianLast: 52 }, { advance: 2, candidates: 3, contests: 30, share: 24.9, medianLast: 30 }];
const start = { race: "primary", candidates: 2, overrides: {} } as const;
const win = (): string => document.querySelector(".plan-win")!.textContent!;
const input = (name: string): HTMLInputElement => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: string, value: string): void => { fireEvent.change(input(name), { target: { value } }); };
const answer = (term: string): string => { const row = screen.getByText(term, { selector: "dt" }).parentElement!; return within(row).getByText((_, element) => element?.tagName === "DD").textContent!; };

describe("CampaignPlanner", () => {
  it("shows the plan worked out from the seat's own count and the share for two candidates", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    expect(screen.getByRole("heading", { name: "What this primary takes" })).toBeTruthy();
    expect(input("Votes expected in this race").value).toBe("10,000");
    expect(input("Share of the vote to aim for").value).toBe("50");
    expect(win()).toBe("5,001 votes to win");
    expect(answer("Votes you start with")).toBe("1,500");
    expect(answer("Votes to find")).toBe("3,501");
  });

  it("puts a price on the votes from what other campaigns paid, for the primary only", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} costs={{ words: "For comparison.", link: "What it takes to win", href: "/challengers", price: { low: 17, middle: 30, high: 43, campaigns: 29, who: "earlier challengers" } }} />);
    const price = (): string => document.querySelector(".plan-price")?.textContent ?? "";
    expect(price()).toContain("At the $17 to $43 a vote that the middle half of earlier challengers paid, 5,001 votes cost $85,000 to $220,000.");
    expect(price()).toContain("This plan raises less than that");
    fireEvent.click(screen.getByLabelText("General election"));
    expect(price()).toBe("");
  });

  it("works out every part of the plan from the starting guesses", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    // 3,501 votes to find, 60% through conversations: 2,101; 75% of them vote: 2,802 supporters; 30% convert: 9,340 conversations.
    expect(answer("Through conversations")).toBe("2,101");
    expect(answer("Conversations")).toBe("9,340");
    expect(answer("To raise")).toMatch(/^\$\d{1,3}(,\d{3})*$/);
  });

  it("changes the votes to win and the address when a new turnout is typed", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    expect(window.location.search).toBe("");
    type("Votes expected in this race", "20,000");
    expect(win()).toBe("10,001 votes to win");
    expect(new URLSearchParams(window.location.search).get("turnout")).toBe("20000");
    expect(new URLSearchParams(window.location.search).get("seat")).toBe("seat_test");
    expect(answer("Votes you start with")).toBe("3,000");
  });

  it("starts a typed value from a clean copy of the plan, and keeps the other defaults", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    type("Votes expected in this race", "20,000");
    // Households follow the typed turnout, at 1.6 voters each.
    expect(input("Households to mail").value).toBe("12,500");
    expect(input("Share of the vote to aim for").value).toBe("50");
  });

  it("ignores text that is not a number and keeps the last good value", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    type("Votes expected in this race", "abc");
    expect(win()).toBe("5,001 votes to win");
    expect(window.location.search).toBe("?seat=seat_test");
  });

  it("puts a typed value back with Undo, and every value back with Undo all changes", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    type("Votes expected in this race", "20,000");
    type("Share of the vote to aim for", "60");
    expect(win()).toBe("12,001 votes to win");
    fireEvent.click(screen.getByRole("button", { name: /the change to votes expected in this race/ }));
    expect(win()).toBe("6,001 votes to win");
    expect(new URLSearchParams(window.location.search).has("turnout")).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Undo all changes" }));
    expect(win()).toBe("5,001 votes to win");
    expect(window.location.search).toBe("?seat=seat_test");
  });

  it("starts from a count the seat has when its button is pressed", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    const typical = screen.getByRole("button", { name: "A typical contested primary here" });
    expect(screen.getByRole("button", { name: "Last Democratic primary, 2026" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(typical);
    expect(typical).toHaveAttribute("aria-pressed", "true");
    expect(win()).toBe("8,001 votes to win");
    expect(input("Votes expected in this race").value).toBe("16,000");
  });

  it("changes the defaults when the general election is chosen", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    fireEvent.click(screen.getByRole("radio", { name: "General election" }));
    expect(screen.getByRole("heading", { name: "What this general election takes" })).toBeTruthy();
    expect(input("Votes expected in this race").value).toBe("40,000");
    expect(input("Share of the vote to aim for").value).toBe("50");
    expect(input("Votes you have before any contact").value).toBe("38");
    expect(win()).toBe("20,001 votes to win");
    expect(answer("Votes you start with")).toBe("15,200");
    expect(input("Supporters who actually vote").value).toBe("85");
    expect(new URLSearchParams(window.location.search).get("race")).toBe("general");
    expect(screen.queryByLabelText("Candidates")).toBeNull();
    fireEvent.click(screen.getByRole("radio", { name: "Primary" }));
    expect(input("Votes expected in this race").value).toBe("10,000");
    expect(window.location.search).toBe("?seat=seat_test");
  });

  it("drops what was typed for the race when the other race is chosen, and keeps the rest", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    type("Votes expected in this race", "123");
    type("Doors knocked an hour", "30");
    // Choosing the radio button takes the focus off the box, which is what puts its typed text away.
    fireEvent.blur(input("Votes expected in this race"));
    fireEvent.click(screen.getByRole("radio", { name: "General election" }));
    expect(input("Votes expected in this race").value).toBe("40,000");
    expect(input("Doors knocked an hour").value).toBe("30");
    expect(new URLSearchParams(window.location.search).get("doors")).toBe("30");
    expect(new URLSearchParams(window.location.search).has("turnout")).toBe(false);
  });

  it("takes the share to aim for from the number of candidates", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    fireEvent.change(screen.getByLabelText("Candidates"), { target: { value: "3" } });
    expect(input("Share of the vote to aim for").value).toBe("38.4");
    expect(win()).toBe("3,841 votes to win");
    expect(new URLSearchParams(window.location.search).get("candidates")).toBe("3");
    fireEvent.change(screen.getByLabelText("Candidates"), { target: { value: "2" } });
    expect(input("Share of the vote to aim for").value).toBe("50");
    expect(new URLSearchParams(window.location.search).has("candidates")).toBe(false);
  });

  it("drops a typed share when the number of candidates changes", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    type("Share of the vote to aim for", "45");
    fireEvent.blur(input("Share of the vote to aim for"));
    fireEvent.change(screen.getByLabelText("Candidates"), { target: { value: "3" } });
    expect(input("Share of the vote to aim for").value).toBe("38.4");
    expect(new URLSearchParams(window.location.search).has("share")).toBe(false);
  });

  it("opens from an address: the race, the number of candidates and what was typed", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={{ race: "primary", candidates: 3, overrides: { turnout: 12_000, other: 9_000 } }} />);
    expect(input("Votes expected in this race").value).toBe("12,000");
    expect(input("Everything else").value).toBe("9,000");
    expect(input("Share of the vote to aim for").value).toBe("38.4");
    expect(screen.getByLabelText("Candidates")).toHaveValue("3");
    expect(win()).toBe("4,609 votes to win");
  });

  it("leaves the address alone until something changes", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={{ race: "primary", candidates: 3, overrides: { turnout: 12_000 } }} />);
    expect(window.location.search).toBe("");
  });

  it("says votes to go on, and lists three candidates up, when the primary sends two on", () => {
    render(<CampaignPlanner seat={seat({ advance: 2 })} targets={targets} initial={{ race: "primary", candidates: 3, overrides: {} }} />);
    expect(screen.getByRole("heading", { name: "What this all-party primary takes" })).toBeTruthy();
    expect(win()).toBe("2,491 votes to go on to the general election");
    expect(Array.from((screen.getByLabelText("Candidates") as HTMLSelectElement).options).map((option) => option.value)).toEqual(["3", "4", "5", "6"]);
    expect(input("Share of the vote to aim for").value).toBe("24.9");
  });

  it("warns when the plan needs more conversations than there are voters", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    expect(screen.queryByText(/more conversations than there are expected voters/)).toBeNull();
    type("Conversations that end with a supporter", "1");
    expect(screen.getByText(/needs more conversations than there are expected voters/)).toBeTruthy();
  });

  it("warns that a statewide race is won on air, and not a House race", () => {
    const { unmount } = render(<CampaignPlanner seat={seat({ office: "U.S. Senate" })} targets={targets} initial={start} />);
    expect(screen.getByText(/A statewide race is won mostly on air and in the press/)).toBeTruthy();
    unmount();
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    expect(screen.queryByText(/A statewide race/)).toBeNull();
  });

  it("works without a seat, from a placeholder count", () => {
    render(<CampaignPlanner seat={null} targets={targets} initial={start} />);
    expect(input("Votes expected in this race").value).toBe("20,000");
    expect(win()).toBe("10,001 votes to win");
    expect(screen.getByText(/only fills the space until you start from a seat or enter your own/)).toBeTruthy();
    type("Votes expected in this race", "30,000");
    expect(new URLSearchParams(window.location.search).has("seat")).toBe(false);
    expect(new URLSearchParams(window.location.search).get("turnout")).toBe("30000");
  });

  it("shows a three by three table of what if turnout or support is wrong, with the plan in the middle", () => {
    render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(within(rows[0]!).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Votes cast", "Start with 5%", "Start with 15%", "Start with 25%"]);
    expect(within(rows[1]!).getByRole("rowheader")).toHaveTextContent("7,500");
    expect(within(rows[3]!).getByRole("rowheader")).toHaveTextContent("12,500");
    const middle = within(rows[2]!).getAllByRole("cell")[1]!;
    expect(middle).toHaveClass("plan-now");
    expect(middle).toHaveTextContent("3,501");
  });

  it("prints on request", () => {
    let printed = 0;
    const original = window.print;
    window.print = () => { printed += 1; };
    try {
      render(<CampaignPlanner seat={seat()} targets={targets} initial={start} />);
      fireEvent.click(screen.getByRole("button", { name: "Print this plan" }));
      expect(printed).toBe(1);
    } finally { window.print = original; }
  });
});
