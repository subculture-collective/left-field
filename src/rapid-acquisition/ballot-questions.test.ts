import { describe, expect, it } from "vitest";

import { answerOf, ballotQuestion, BALLOT_QUESTIONS, MASSACHUSETTS_QUESTIONS, PRECINCT_FILE_QUESTIONS, questionFor, QUESTION_TOPICS } from "./ballot-questions";

describe("BALLOT_QUESTIONS", () => {
  it("has 55 questions from the precinct files and 13 from Massachusetts, with ids that are all different", () => {
    expect(PRECINCT_FILE_QUESTIONS).toHaveLength(55);
    expect(MASSACHUSETTS_QUESTIONS).toHaveLength(13);
    expect(BALLOT_QUESTIONS).toEqual([...PRECINCT_FILE_QUESTIONS, ...MASSACHUSETTS_QUESTIONS]);
    const ids = BALLOT_QUESTIONS.map((question) => question.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("builds each id from its state, year and number", () => {
    for (const question of BALLOT_QUESTIONS) expect(question.id, question.name).toMatch(new RegExp(`^${question.stateCode}-${question.year}-[a-z0-9]+$`));
    expect(ids("MO", 2024)).toEqual(["MO-2024-a", "MO-2024-3"]);
  });

  it("gives every question a known topic, a counted side and words for each", () => {
    for (const question of BALLOT_QUESTIONS) {
      expect(Object.keys(QUESTION_TOPICS), question.id).toContain(question.topic);
      expect(["yes", "no"], question.id).toContain(question.counted);
      expect(question.name.length, question.id).toBeGreaterThan(0);
      expect(question.yesMeant.length, question.id).toBeGreaterThan(5);
      expect(question.stand.length, question.id).toBeGreaterThan(5);
      expect(question.statewideYes, question.id).toBeGreaterThan(0);
      expect(question.statewideYes, question.id).toBeLessThan(100);
    }
  });

  it("has a question for every topic", () => {
    expect(new Set(BALLOT_QUESTIONS.map((question) => question.topic))).toEqual(new Set(Object.keys(QUESTION_TOPICS)));
  });
});

function ids(stateCode: string, year: number): string[] {
  return BALLOT_QUESTIONS.filter((question) => question.stateCode === stateCode && question.year === year).map((question) => question.id);
}

describe("ballotQuestion", () => {
  it("finds a question by id and refuses one it does not know", () => {
    expect(ballotQuestion("CA-2024-36")).toMatchObject({ stateCode: "CA", year: 2024, name: "Proposition 36", counted: "no" });
    expect(() => ballotQuestion("CA-2024-99")).toThrow("BALLOT_QUESTION_UNKNOWN:CA-2024-99");
  });
});

describe("questionFor", () => {
  it("finds the question a precinct file's office field names", () => {
    expect(questionFor("CA", 2024, "PROPOSITION 32")?.id).toBe("CA-2024-32");
    expect(questionFor("FL", 2024, "AMENDMENT NO 4")?.id).toBe("FL-2024-4");
    expect(questionFor("ND", 2024, "PROPOSITION RELATED TO THE LEGALIZATION OF CANNABIS")?.id).toBe("ND-2024-5");
  });

  it("does not confuse Proposition 3 with Proposition 36, 32 or 33", () => {
    expect(questionFor("CA", 2024, "PROPOSITION 3")?.id).toBe("CA-2024-3");
    expect(questionFor("CA", 2024, "PROPOSITION 36")?.id).toBe("CA-2024-36");
    expect(questionFor("CA", 2024, "PROPOSITION 33")?.id).toBe("CA-2024-33");
    expect(questionFor("CA", 2024, "PROPOSITION 3 CONSTITUTIONAL AMENDMENT")?.id).toBe("CA-2024-3");
    expect(questionFor("CA", 2024, "PROPOSITION 36 - THEFT AND DRUG CRIMES")?.id).toBe("CA-2024-36");
    expect(questionFor("CA", 2024, "PROPOSITION 37")).toBeUndefined();
    expect(questionFor("CA", 2024, "PROPOSITION 3A")).toBeUndefined();
  });

  it("does not take Amendment J for Amendment JJ, or Proposition KK for K", () => {
    expect(questionFor("CO", 2024, "AMENDMENT J")?.id).toBe("CO-2024-j");
    expect(questionFor("CO", 2024, "AMENDMENT JK")).toBeUndefined();
    expect(questionFor("CO", 2024, "PROPOSITION KK")?.id).toBe("CO-2024-kk");
    expect(questionFor("CO", 2024, "PROPOSITION K")).toBeUndefined();
  });

  it("needs the state and the year to agree", () => {
    expect(questionFor("CA", 2022, "PROPOSITION 1")?.id).toBe("CA-2022-1");
    expect(questionFor("CA", 2024, "PROPOSITION 1")).toBeUndefined();
    expect(questionFor("NY", 2024, "PROPOSITION 32")).toBeUndefined();
    expect(questionFor("KY", 2022, "CONSTITUTIONAL AMENDMENT 2")?.id).toBe("KY-2022-2");
    expect(questionFor("KY", 2024, "CONSTITUTIONAL AMENDMENT 2")?.id).toBe("KY-2024-2");
  });

  it("finds each question from its own office text, and no other question from it", () => {
    for (const question of PRECINCT_FILE_QUESTIONS) {
      expect(questionFor(question.stateCode, question.year, question.office), question.id).toBe(question);
      expect(questionFor(question.stateCode, question.year, `${question.office} (YES/NO)`), question.id).toBe(question);
      expect(questionFor(question.stateCode, question.year, `${question.office}9`), question.id).toBeUndefined();
      expect(questionFor(question.stateCode, question.year, `${question.office}X`), question.id).toBeUndefined();
    }
  });
});

describe("answerOf", () => {
  it("reads yes for YES, FOR and APPROVED, in any case", () => {
    for (const text of ["YES", "yes", "Yes", "FOR", "For", "FOR THE MEASURE", "FOR PROPOSITION 3", "APPROVED", "APPROVE", "Yes - Proposition 3", "YES (continued)"]) expect(answerOf(text), text).toBe("YES");
  });

  it("reads no for NO, AGAINST and REJECTED, in any case", () => {
    for (const text of ["NO", "no", "No", "AGAINST", "Against", "AGAINST THE AMENDMENT", "REJECTED", "REJECT", "No - Proposition 3"]) expect(answerOf(text), text).toBe("NO");
  });

  it("gives nothing for a candidate's name, whatever letters it starts with", () => {
    for (const text of ["JOHN SMITH", "Yesenia Lopez", "Noah Brown", "Forrest Hill", "Norman Rockwell", "Approvals Office", "Rejection Notice", "Noel", "Nobody", "FORMER", "YESTERDAY", "", " YES", "Write-in", "Scattering"]) expect(answerOf(text), JSON.stringify(text)).toBeNull();
  });

  it("gives nothing for a line that is not an answer", () => {
    for (const text of ["OVER VOTES", "UNDER VOTES", "BLANK", "TOTAL", "NOT APPROVED"]) expect(answerOf(text), text).toBeNull();
  });
});
