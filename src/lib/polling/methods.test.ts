import { describe, expect, it } from "vitest";

import { buildMethods, EMPTY_METHODS, precisionText, renderMethods, weightingText, type MethodsFacts, type MethodsInputs } from "./methods";

const facts: MethodsFacts = { completes: 800, deff: 1.5, effectiveN: 533.3, marginPoints: 4.2, weighting: null, wording: null };
const filled: MethodsInputs = { ...EMPTY_METHODS, sponsor: "A volunteer group", fieldwork: "the volunteer team", population: "Adults in the district", frame: "A purchased contact list", selection: "list", mode: "Text to web", languages: "English and Spanish", dates: "from June 1 to June 7", contacted: "9,000", responseRate: "8% (AAPOR RR1)", contact: "poll@example.org" };

describe("methods statement", () => {
  it("shows every missing element as [not stated: …]", () => {
    const text = renderMethods(buildMethods(EMPTY_METHODS, { ...facts, completes: null, marginPoints: null, deff: null, effectiveN: null }), null, "text");
    for (const element of ["who paid for or commissioned the poll", "who collected the data", "the population the poll describes", "dates of fieldwork", "number contacted", "response rate", "weighting", "questionnaire", "contact for details", "how people were chosen", "number of completed interviews"]) expect(text, element).toContain(`[not stated: ${element}`);
  });
  it("has no gaps when everything is filled in", () => {
    const text = renderMethods(buildMethods(filled, { ...facts, weighting: "none", wording: "Q1. ..." }), "Q1. ...", "markdown");
    expect(text).not.toContain("[not stated");
    expect(text).toContain("**Sponsor.** A volunteer group");
    expect(text).toContain("Completed interviews: 800.");
  });
  it("states the margin as the margin for a random sample of this size and says it is not a measured error", () => {
    const text = precisionText(filled, facts);
    expect(text).toContain("The margin for a random sample of this size is ±4.2 percentage points at 95% confidence");
    expect(text).toContain("design effect of 1.50");
    expect(text).toContain("not a measured error");
  });
  it("says an opt-in sample has no true margin", () => {
    const text = precisionText({ ...filled, selection: "optin" }, facts);
    expect(text).toContain("not a probability sample and it has no true margin of error");
  });
  it("describes weighting from the facts, including missing values and a cap", () => {
    const text = weightingText(filled, {
      ...facts,
      weighting: { dimensions: [{ label: "Sex", categories: ["Male", "Female"], blank: 3, leftOut: 2 }, { label: "Age group", categories: ["18 to 29", "30 to 44"], blank: 0, leftOut: 0 }], targetDescription: "Targets are Census estimates for adults.", trimCap: 5, trimSettled: false, converged: false, maxGapPoints: 1.4 },
    });
    expect(text).toContain("sex (Male, Female) and age group (18 to 29, 30 to 44)");
    expect(text).toContain("5 on sex");
    expect(text).toContain("capped at 5 times the median");
    expect(text).toContain("up to 1.4 percentage points");
    expect(text).toContain("Kish design effect from weighting is 1.50");
  });
  it("notes the AAPOR basis without claiming membership", () => {
    expect(renderMethods(buildMethods(filled, facts), null, "text")).toContain("Using it does not make a poll a member");
  });
});
