import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { seatFacts } from "@/lib/seat-facts";

import { RegisteredLine } from "./registered-line";

const seat = seatFacts().find((entry) => entry.chamber === "house")!;
const base = { year: 2028, asOf: "2026-12-22" };

describe("the registered line on a seat", () => {
  it("says plainly when nobody has registered", () => {
    render(<RegisteredLine seat={seat} registered={{ ...base, candidates: [] }} />);
    expect(screen.getByText(/nobody had told the Federal Election Commission/)).toHaveTextContent("Registered for 2028: nobody had told the Federal Election Commission they are running here in 2028 as of Dec 22, 2026.");
  });

  it("puts candidates over $5,000 first and says a registration is not a place on the ballot", () => {
    render(<RegisteredLine seat={seat} registered={{ ...base, candidates: [{ name: "Ana Example", party: "Democratic", active: true, standing: "holder" }, { name: "Bo Sample", party: "Republican", active: false, standing: null }] }} />);
    expect(screen.getByText(/had raised or spent more than/)).toHaveTextContent("Ana Example (Democratic, holds the seat) had raised or spent more than $5,000 as of Dec 22, 2026. Also registered, with no report of that much money: Bo Sample (Republican). Anyone can register, and registering does not put a name on the ballot.");
  });

  it("shows nothing for a state office", () => {
    const { container } = render(<RegisteredLine seat={seatFacts().find((entry) => entry.chamber === "state_house")!} />);
    expect(container).toBeEmptyDOMElement();
  });
});
