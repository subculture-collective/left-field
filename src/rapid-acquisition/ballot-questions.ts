/**
 * Statewide ballot questions whose precinct votes are retained, written in one
 * plain sentence each. These are the closest thing to a measured opinion a
 * district has: everyone who turned out was asked, on the same day.
 *
 * `counted` is the answer the pages count, with `stand` the words that follow
 * "voted". It is the answer that agrees with the demand, not the winning one.
 */
export const QUESTION_TOPICS = {
  wages: "Wages and unions",
  taxes: "Taxes on high incomes and corporations",
  housing: "Housing",
  health: "Health care",
  schools: "Schools and child care",
  abortion: "Abortion",
  rights: "Equal rights",
  justice: "Police and prisons",
  immigration: "Immigration",
  climate: "Climate",
  marijuana: "Marijuana",
  democracy: "Elections and money in politics",
} as const;
export type QuestionTopic = keyof typeof QUESTION_TOPICS;

export interface BallotQuestion {
  readonly id: string;
  readonly stateCode: string;
  readonly year: 2022 | 2024 | 2026;
  /** What the ballot called it. */
  readonly name: string;
  /** How the precinct file names the contest: the start of its office field. For Massachusetts, whose own files hold one question each, the name again. */
  readonly office: string;
  readonly topic: QuestionTopic;
  /** What a yes vote did. */
  readonly yesMeant: string;
  readonly counted: "yes" | "no";
  readonly stand: string;
  /** The statewide yes share as published by the state, in percent; the retained precincts must add up to it. */
  readonly statewideYes: number;
}

type Entry = readonly [stateCode: string, year: 2022 | 2024 | 2026, number: string, name: string, office: string, topic: QuestionTopic, statewideYes: number, yesMeant: string, counted: "yes" | "no", stand: string];
/** The questions counted from the national precinct files of 2022 and 2024. */
const ENTRIES: readonly Entry[] = [
  ["AK", 2024, "1", "Ballot Measure 1", "BALLOT MEASURE NO. 1", "wages", 58.0, "Raise the minimum wage to $15 by 2027 and require paid sick leave", "yes", "for a $15 minimum wage and paid sick leave"],
  ["AZ", 2024, "138", "Proposition 138", "PROPOSITION 138", "wages", 25.2, "Let employers pay tipped workers up to 25% less than the minimum wage", "no", "against a lower wage for tipped workers"],
  ["CA", 2024, "32", "Proposition 32", "PROPOSITION 32", "wages", 49.3, "Raise the minimum wage to $18", "yes", "for an $18 minimum wage"],
  ["MO", 2024, "a", "Proposition A", "PROPOSITION A", "wages", 57.6, "Raise the minimum wage to $15 and require paid sick leave", "yes", "for a $15 minimum wage and paid sick leave"],
  ["NE", 2022, "433", "Initiative 433", "INITIATIVE MEASURE 433", "wages", 58.7, "Raise the minimum wage to $15 by 2026", "yes", "for a $15 minimum wage"],
  ["NV", 2022, "2", "Question 2", "STATE QUESTION NO. 2", "wages", 55.2, "Raise the minimum wage to $12 for all workers", "yes", "for a $12 minimum wage"],
  ["IL", 2022, "1", "Workers' Rights Amendment", "FOR THE PROPOSED AMENDMENT TO ADD SECTION 25", "wages", 58.7, "Put the right to bargain collectively in the state constitution", "yes", "for a constitutional right to bargain collectively"],
  ["OR", 2024, "119", "Measure 119", "STATE MEASURE 119", "wages", 56.8, "Require cannabis businesses to stay neutral when their workers organize a union", "yes", "for protecting union drives at cannabis businesses"],
  ["TN", 2022, "1", "Amendment 1", "CONSTITUTIONAL AMENDMENT # 1", "wages", 69.8, "Put the state's right-to-work law in its constitution", "no", "against putting right-to-work in the constitution"],

  ["CO", 2022, "ff", "Proposition FF", "PROPOSITION FF", "taxes", 56.7, "Cut tax deductions for incomes of $300,000 or more to pay for free school meals", "yes", "for higher taxes on incomes over $300,000 to pay for school meals"],
  ["CO", 2022, "121", "Proposition 121", "PROPOSITION 121", "taxes", 65.2, "Cut the state income tax rate", "no", "against cutting the state income tax"],
  ["IL", 2024, "a3", "Advisory question on a tax on incomes over $1 million", "ADVISORY QUESTION 3", "taxes", 60.8, "Ask for a 3% extra tax on income over $1 million to pay for property tax relief", "yes", "for an extra tax on incomes over $1 million"],
  ["OR", 2024, "118", "Measure 118", "STATE MEASURE 118", "taxes", 22.5, "Tax large corporations' sales and share the money among residents", "yes", "for a tax on large corporations' sales, paid out to residents"],
  ["WA", 2024, "2109", "Initiative 2109", "INITIATIVE MEASURE NO. 2109", "taxes", 35.9, "Repeal the tax on large capital gains", "no", "to keep the tax on large capital gains"],
  ["ND", 2024, "4", "Measure 4", "PROPOSITION RELATED TO PROHIBITING ALL POLITICAL SUBDIVISIONS", "taxes", 36.5, "End property taxes based on a property's value", "no", "against ending property taxes"],

  ["CA", 2024, "33", "Proposition 33", "PROPOSITION 33", "housing", 40.0, "Let cities and counties expand rent control", "yes", "for letting cities expand rent control"],
  ["CA", 2024, "5", "Proposition 5", "PROPOSITION 5", "housing", 45.0, "Let local bonds for affordable housing pass with 55% of the vote", "yes", "for making affordable housing bonds easier to pass"],
  ["CO", 2022, "123", "Proposition 123", "PROPOSITION 123", "housing", 52.6, "Set aside income tax money for affordable housing", "yes", "for setting aside tax money for affordable housing"],
  ["RI", 2024, "3", "Question 3", "STATE QUESTION 3", "housing", 65.8, "Borrow $120 million for housing and community development", "yes", "for a $120 million housing bond"],

  ["SD", 2022, "d", "Amendment D", "CONSTITUTIONAL AMENDMENT D", "health", 56.2, "Expand Medicaid", "yes", "for expanding Medicaid"],
  ["SD", 2024, "f", "Amendment F", "CONSTITUTIONAL AMENDMENT F", "health", 56.1, "Let the state require some people on expanded Medicaid to work", "no", "against Medicaid work requirements"],
  ["WA", 2024, "2124", "Initiative 2124", "INITIATIVE MEASURE NO. 2124", "health", 44.5, "Let workers opt out of the state's long-term care insurance", "no", "to keep long-term care insurance for all workers"],
  ["IL", 2024, "a2", "Advisory question on fertility treatment", "ADVISORY QUESTION 2", "health", 72.6, "Ask that all health plans cover medically assisted reproduction", "yes", "for insurance covering fertility treatment"],

  ["CO", 2024, "80", "Amendment 80", "AMENDMENT 80", "schools", 49.3, "Put a right to school choice, private schools included, in the constitution", "no", "against a constitutional right to school choice"],
  ["KY", 2024, "2", "Amendment 2", "CONSTITUTIONAL AMENDMENT 2", "schools", 35.2, "Let the state spend public money on private and charter schools", "no", "against public money for private schools"],
  ["NM", 2022, "1", "Constitutional Amendment 1", "CONSTITUTIONAL AMENDMENT 1", "schools", 70.3, "Spend more of the state's permanent fund on early childhood education and schools", "yes", "for spending more on early childhood education"],

  ["AZ", 2024, "139", "Proposition 139", "PROPOSITION 139", "abortion", 61.6, "Put a right to abortion in the constitution", "yes", "for a constitutional right to abortion"],
  ["CA", 2022, "1", "Proposition 1", "PROPOSITION 1", "abortion", 66.9, "Put a right to abortion and contraception in the constitution", "yes", "for a constitutional right to abortion"],
  ["CO", 2024, "79", "Amendment 79", "AMENDMENT 79", "abortion", 62.0, "Put a right to abortion in the constitution", "yes", "for a constitutional right to abortion"],
  ["FL", 2024, "4", "Amendment 4", "AMENDMENT NO 4", "abortion", 57.2, "Put a right to abortion before viability in the constitution", "yes", "for a constitutional right to abortion"],
  ["KY", 2022, "2", "Amendment 2 (2022)", "CONSTITUTIONAL AMENDMENT 2", "abortion", 47.7, "State that the constitution protects no right to abortion", "no", "against removing abortion rights from the constitution"],
  ["MO", 2024, "3", "Amendment 3", "CONSTITUTIONAL AMENDMENT 3", "abortion", 51.6, "Put a right to abortion before viability in the constitution", "yes", "for a constitutional right to abortion"],
  ["MT", 2024, "128", "CI-128", "CI-128", "abortion", 57.8, "Put a right to abortion in the constitution", "yes", "for a constitutional right to abortion"],
  ["NY", 2024, "1", "Proposal 1", "STATE PROPOSAL ONE", "abortion", 62.4, "Bar discrimination over pregnancy outcomes, gender identity and other grounds", "yes", "for equal rights that cover abortion and gender identity"],
  ["SD", 2024, "g", "Amendment G", "CONSTITUTIONAL AMENDMENT G", "abortion", 41.4, "Put a right to abortion in the constitution", "yes", "for a constitutional right to abortion"],

  ["CA", 2024, "3", "Proposition 3", "PROPOSITION 3", "rights", 62.6, "Put the right to marry, whatever the couple's sex or race, in the constitution", "yes", "for the right to same-sex marriage"],
  ["CO", 2024, "j", "Amendment J", "AMENDMENT J", "rights", 64.3, "Remove the constitution's ban on same-sex marriage", "yes", "for removing a ban on same-sex marriage"],
  ["HI", 2024, "1", "Question 1", "QUESTION #1", "rights", 55.9, "Remove the legislature's power to ban same-sex marriage", "yes", "for removing the power to ban same-sex marriage"],
  ["NV", 2022, "1", "Question 1", "STATE QUESTION NO. 1", "rights", 58.6, "Add an equal rights amendment to the constitution", "yes", "for an equal rights amendment"],

  ["CA", 2024, "6", "Proposition 6", "PROPOSITION 6", "justice", 46.7, "End forced labor in prisons", "yes", "for ending forced labor in prisons"],
  ["CA", 2024, "36", "Proposition 36", "PROPOSITION 36", "justice", 68.4, "Lengthen sentences for some theft and drug crimes", "no", "against longer sentences for theft and drug crimes"],
  ["CO", 2024, "130", "Proposition 130", "PROPOSITION 130", "justice", 52.8, "Spend $350 million of state money on local police", "no", "against $350 million more for police"],
  ["CO", 2024, "kk", "Proposition KK", "PROPOSITION KK", "justice", 54.4, "Tax guns and ammunition to pay for victim services", "yes", "for a tax on guns and ammunition"],

  ["AZ", 2024, "314", "Proposition 314", "PROPOSITION 314", "immigration", 62.6, "Make crossing the border outside a port of entry a state crime", "no", "against state immigration arrests"],

  ["WA", 2024, "2117", "Initiative 2117", "INITIATIVE MEASURE NO. 2117", "climate", 38.0, "Repeal the state's carbon market", "no", "to keep the state's carbon market"],
  ["CA", 2024, "4", "Proposition 4", "PROPOSITION 4", "climate", 59.8, "Borrow $10 billion for water, wildfire and climate projects", "yes", "for a $10 billion climate bond"],
  ["RI", 2024, "4", "Question 4", "STATE QUESTION 4", "climate", 67.5, "Borrow $53 million for green infrastructure", "yes", "for a $53 million green bond"],

  ["FL", 2024, "3", "Amendment 3", "AMENDMENT NO 3", "marijuana", 55.9, "Legalize marijuana for adults", "yes", "for legal marijuana"],
  ["MO", 2022, "3", "Amendment 3 (2022)", "CONSTITUTIONAL AMENDMENT 3", "marijuana", 53.1, "Legalize marijuana for adults", "yes", "for legal marijuana"],
  ["ND", 2024, "5", "Measure 5", "PROPOSITION RELATED TO THE LEGALIZATION OF CANNABIS", "marijuana", 47.5, "Legalize marijuana for adults", "yes", "for legal marijuana"],
  ["SD", 2024, "29", "Initiated Measure 29", "INITIATED MEASURE 29", "marijuana", 44.5, "Legalize marijuana for adults", "yes", "for legal marijuana"],
  ["AR", 2022, "4", "Issue 4", "ISSUE NO 4", "marijuana", 43.7, "Legalize marijuana for adults", "yes", "for legal marijuana"],

  ["ME", 2024, "1", "Question 1", "QUESTION 1", "democracy", 74.8, "Limit contributions to super PACs", "yes", "for limiting contributions to super PACs"],
  ["OH", 2024, "1", "Issue 1", "STATE ISSUE 1", "democracy", 46.3, "Give redistricting to a citizens' commission", "yes", "for giving redistricting to a citizens' commission"],
  ["FL", 2024, "6", "Amendment 6", "AMENDMENT NO 6", "democracy", 50.4, "End public funding of statewide campaigns", "no", "to keep public funding of campaigns"],
];

/** Massachusetts, from the state's own count of each question by precinct; see scripts/build-massachusetts-question-votes.ts. */
const MASSACHUSETTS: readonly (readonly [year: 2022 | 2024 | 2026, number: string, topic: QuestionTopic, statewideYes: number, yesMeant: string, counted: "yes" | "no", stand: string])[] = [
  [2026, "2", "wages", 64.3, "Let the state's public defenders bargain collectively", "yes", "for letting public defenders bargain collectively"],
  [2026, "5", "taxes", 47.6, "Tighten the cap on the revenue the state can collect in a year", "no", "against a tighter cap on state revenue"],
  [2026, "6", "climate", 61.1, "Set aside the sales tax on sporting goods for a conservation fund", "yes", "for setting sales tax money aside for conservation"],
  [2026, "8", "marijuana", 24.3, "Repeal the laws that allow marijuana to be sold", "no", "to keep marijuana sales legal"],
  [2026, "1", "democracy", 85.9, "Open most records of the legislature and the governor's office to the public", "yes", "for opening the legislature's and governor's records"],
  [2026, "4", "democracy", 56.7, "Let people register to vote on Election Day", "yes", "for Election Day voter registration"],
  [2024, "3", "wages", 54.1, "Let rideshare drivers form unions and bargain across the industry", "yes", "for letting rideshare drivers unionize"],
  [2024, "5", "wages", 35.9, "Raise the wage employers must pay tipped workers to the full minimum wage by 2029", "yes", "for the full minimum wage for tipped workers"],
  [2024, "2", "schools", 59.1, "Stop requiring students to pass the state's tests to get a high school diploma", "yes", "for ending the test requirement for a diploma"],
  [2024, "1", "democracy", 71.6, "Let the state auditor audit the legislature", "yes", "for auditing the legislature"],
  [2022, "1", "taxes", 52.2, "Add a 4% tax on income over $1 million for schools and transport", "yes", "for a 4% tax on incomes over $1 million"],
  [2022, "2", "health", 71.6, "Make dental insurers spend at least 83% of premiums on care", "yes", "for limiting what dental insurers keep"],
  [2022, "4", "immigration", 53.9, "Keep a law that lets immigrants without legal status get a driver's license", "yes", "for driver's licenses whatever a person's immigration status"],
];

const question = ([stateCode, year, number, name, office, topic, statewideYes, yesMeant, counted, stand]: Entry): BallotQuestion => ({ id: `${stateCode}-${year}-${number}`, stateCode, year, name, office, topic, yesMeant, counted, stand, statewideYes });
export const PRECINCT_FILE_QUESTIONS = ENTRIES.map(question) as readonly (BallotQuestion & { readonly year: 2022 | 2024 })[];
export const MASSACHUSETTS_QUESTIONS: readonly BallotQuestion[] = MASSACHUSETTS.map(([year, number, topic, statewideYes, yesMeant, counted, stand]) => question(["MA", year, number, `Question ${number}`, `Question ${number}`, topic, statewideYes, yesMeant, counted, stand]));
export const BALLOT_QUESTIONS: readonly BallotQuestion[] = [...PRECINCT_FILE_QUESTIONS, ...MASSACHUSETTS_QUESTIONS];

const byId = new Map(BALLOT_QUESTIONS.map((question) => [question.id, question]));
export const ballotQuestion = (id: string): BallotQuestion => byId.get(id) ?? (() => { throw new Error(`BALLOT_QUESTION_UNKNOWN:${id}`); })();

/** "PROPOSITION 3" must not match "PROPOSITION 36". */
export const questionFor = (stateCode: string, year: number, office: string): BallotQuestion | undefined =>
  PRECINCT_FILE_QUESTIONS.find((question) => question.stateCode === stateCode && question.year === year && office.startsWith(question.office) && !/[0-9A-Z]/.test(office[question.office.length] ?? ""));

/** "YES", "FOR THE MEASURE" and "APPROVED" all mean yes; anything that is neither is not an answer. */
export const answerOf = (candidate: string): "YES" | "NO" | null => /^(YES|FOR|APPROVED?)\b/i.test(candidate) ? "YES" : /^(NO|AGAINST|REJECT(ED)?)\b/i.test(candidate) ? "NO" : null;
