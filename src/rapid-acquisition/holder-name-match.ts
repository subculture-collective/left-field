import reviewed from "./holder-names-reviewed.json";

/**
 * Match a roster holder to a ballot name without inferring identity.
 *
 * The family name must match in full: every token of it appears in the
 * candidate's name, or the same letters do across whole words, since rosters
 * and ballots space a name differently ("Du Buclet" and "DuBuclet",
 * "DeStefano" and "De Stefano"). The given name then matches when it is absent, equals a
 * token, is an initial of the candidate's first token, is a nickname that is
 * a prefix of the formal first name (or the reverse: "Ed" and "Edward", "Kim"
 * and "Kimberly"), or is a common nickname of it ("Bill" and "William"). The
 * holder's recorded nickname, where a roster keeps one, counts as a given
 * name. A source that marks its incumbents, "(I)" or "*", settles identity on
 * the family name alone.
 *
 * A family name of two or more words ("Graham Nordone") also matches a ballot
 * that prints only one of them, but only when the given name matches the
 * ballot's first name outright or as a nickname, never by initial or prefix.
 *
 * A "LAST, First" ballot name is reordered first; a comma before a suffix
 * ("Jeffrie Long, Jr.") is not a reordering. Nothing here says who won.
 *
 * A ballot name a reviewed source shows to be someone else (a namesake
 * relative running for the holder's seat) never matches that holder, not even
 * on the family name; see `KNOWN_NAMESAKES`. A ballot name no rule could
 * connect to the roster's (a married name, a misprint) matches only as a
 * sourced entry in `KNOWN_BALLOT_NAMES`.
 */
export interface HolderName {
  readonly familyName: string;
  readonly givenName: string;
  /** A name the roster says the holder goes by ("Chuck" for Charles), counted as another given name. */
  readonly nickname?: string;
  /** Ballot names that share the holder's name but belong to someone else; see `KNOWN_NAMESAKES`. */
  readonly namesakes?: readonly string[];
  /** Whole ballot names a source shows to be this holder's; see `KNOWN_BALLOT_NAMES`. */
  readonly ballotNames?: readonly string[];
}

export const normalizeName = (value: string): string => value.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/**
 * Common English given-name nicknames, formal name first. A pair matches when both names appear in one entry.
 * Prefix nicknames ("Dan", "Kim", "Greg") need no entry; the prefix rule already accepts them.
 */
const NICKNAMES: readonly (readonly string[])[] = [
  ["william", "bill", "billy", "will", "willie"], ["robert", "bob", "bobby", "rob", "robb", "robbie", "bert"], ["richard", "dick", "rick", "ricky", "rich", "richie"],
  ["michael", "mike", "mickey"], ["thomas", "tom", "tommy"], ["ernest", "ernie"], ["bernard", "bernie"], ["vincent", "vinnie", "vinney", "vince"], ["gregory", "greg", "gregg"], ["jeffrey", "jeffery", "jeff"], ["james", "jim", "jimmy", "jamie"], ["joseph", "joe", "joey"], ["john", "jack", "johnny"],
  ["charles", "chuck", "charlie", "chip"], ["david", "dave", "davey"], ["daniel", "danny"], ["edward", "ed", "eddie", "ted", "teddy", "ned"], ["edwin", "ed", "eddie"], ["theodore", "ted", "teddy"],
  ["anthony", "tony"], ["antonio", "tony"], ["andrew", "andy", "drew", "dru"], ["andres", "andy"], ["arnold", "arnie"], ["arthur", "art", "artie"], ["gerard", "gerry"], ["stephen", "stephan", "steve", "stevie"], ["steven", "steve", "stevie"], ["lawrence", "larry"], ["laurence", "larry"], ["gerald", "jerry", "gerry"],
  ["terrence", "terry"], ["terence", "terry"], ["ronald", "ronnie"], ["donald", "donnie"], ["nicholas", "nicolas", "nick", "nicky"], ["patrick", "pat"], ["peter", "pete"],
  ["alexander", "alex", "al"], ["albert", "al", "bert"], ["alfred", "al", "fred"], ["henry", "hank", "harry"], ["harold", "hal", "harry"], ["frederick", "fred", "freddie"],
  ["francis", "frank"], ["franklin", "frank"], ["jonathan", "jon"], ["nathaniel", "nate", "nat"], ["nathan", "nate"], ["gabriel", "gabe"], ["jacob", "jake"],
  ["randall", "randy"], ["randolph", "randy"], ["leonard", "len", "lenny"], ["luis", "lou"], ["manuel", "manny"], ["eugene", "gene"], ["zachary", "zachery", "zach", "zack"], ["phillip", "phil"],
  ["benjamin", "ben", "benny"], ["samuel", "sam", "sammy"], ["matthew", "matt"], ["timothy", "tim", "timmy"], ["christopher", "chris"], ["kenneth", "ken", "kenny"],
  ["elizabeth", "liz", "beth", "betsy", "betty", "lisa", "libby", "eliza"], ["elisabeth", "liz", "lisa", "beth"], ["margaret", "peggy", "maggie", "meg", "marge", "margie"],
  ["patricia", "patty", "pattie", "pat", "trish", "tricia"], ["rebecca", "becky", "becca"], ["deborah", "debbie", "deb"], ["debra", "debbie", "deb"],
  ["katherine", "kate", "katie", "kathy", "kat"], ["catherine", "cathy", "kate", "katie"], ["kathryn", "kate", "katie", "kathy"], ["kathleen", "kathy", "kathi", "katie", "kate"],
  ["christine", "chris", "tina", "christy"], ["christina", "chris", "tina", "christy"], ["jennifer", "jen", "jenny"], ["jacqueline", "jackie"], ["susan", "sue", "susie"],
  ["suzanne", "sue", "suzy"], ["nicole", "nichole", "nikki", "nicky"], ["victoria", "vicky", "vicki", "tori"], ["cynthia", "cindy"], ["virginia", "ginny"], ["dorothy", "dottie", "dot"],
  ["abigail", "abby"], ["judith", "judy"], ["martin", "marty"], ["anissa", "nissa"], ["nelida", "nellie", "nelly"], ["gwendolyn", "gwen"], ["roberta", "bobbie"],
  ["anne", "annie"], ["cassandra", "cas"], ["jacquelyn", "jackie"], ["jasper", "jaz"], ["julia", "julie"], ["leonidas", "lou"], ["matthea", "mattie"], ["melissa", "missy"],
  ["allison", "alison", "allyson", "ally"], ["angela", "angie"], ["sandra", "sandy"], ["sophia", "sophie"], ["eleanor", "ellie", "nora"], ["melinda", "mindy"], ["martha", "marty"], ["alexandra", "ali", "alex"],
];
type ReviewedName = Readonly<{ name: string; source: string; note: string }>;
/**
 * What a person looked up because no rule could settle it, one holder at a time, keyed by roster person id. Each entry
 * cites its source. `holder-name-review.ts` lists the names still to look up. Three kinds:
 * - `namesakes`: a ballot name that is somebody else, such as a relative who ran for the holder's seat.
 * - `givenNames`: the first name a ballot prints for a holder whose roster keeps another. It is that person's own
 *   name, not a nickname others share.
 * - `ballotNames`: a whole ballot name that belongs to the holder although the family name differs (a married name, a
 *   misprint). Only that exact name matches.
 */
export const KNOWN_NAMESAKES: Readonly<Record<string, readonly ReviewedName[]>> = reviewed.namesakes;
export const KNOWN_GIVEN_NAMES: Readonly<Record<string, ReviewedName>> = reviewed.givenNames;
export const KNOWN_BALLOT_NAMES: Readonly<Record<string, readonly ReviewedName[]>> = reviewed.ballotNames;

/** What is known about one holder's ballot names beyond the roster, ready to add to a `HolderName`. */
export const knownNamesOf = (personId: string): Pick<HolderName, "namesakes" | "nickname" | "ballotNames"> => {
  const namesakes = KNOWN_NAMESAKES[personId], given = KNOWN_GIVEN_NAMES[personId], ballot = KNOWN_BALLOT_NAMES[personId];
  return { ...(given ? { nickname: given.name } : {}), ...(namesakes ? { namesakes: namesakes.map((entry) => entry.name) } : {}), ...(ballot ? { ballotNames: ballot.map((entry) => entry.name) } : {}) };
};
const isNamed = (names: readonly string[] | undefined, candidateName: string): boolean =>
  names?.some((name) => normalizeName(name) === normalizeName(candidateName.replace(/\((?:I|i)\)|\*/g, " "))) ?? false;
const isNamesake = (holder: HolderName, candidateName: string): boolean => isNamed(holder.namesakes, candidateName);

/**
 * A member's name as the Congress roster records it. Some go by a middle name and keep only an initial before it
 * ("J. Luis Correa", "W. Gregory Steube"); there the middle name counts as a given name too.
 */
export const congressHolderName = (name: Readonly<{ first?: string; middle?: string; last?: string; nickname?: string }> | undefined): HolderName => {
  const first = name?.first ?? "";
  return { familyName: name?.last ?? "", givenName: name?.middle && /^[A-Z]\.?$/.test(first) ? `${first} ${name.middle}` : first, ...(name?.nickname ? { nickname: name.nickname } : {}) };
};

const NICKNAME_GROUPS: ReadonlyMap<string, ReadonlySet<string>> = (() => {
  const groups = new Map<string, Set<string>>();
  for (const entry of NICKNAMES) for (const name of entry) groups.set(name, new Set([...(groups.get(name) ?? []), ...entry]));
  return groups;
})();
/** Other given names people with this one commonly go by. */
export const nicknamesFor = (given: string): readonly string[] => [...(NICKNAME_GROUPS.get(normalizeName(given)) ?? [])].filter((name) => name !== normalizeName(given));
const nicknameOf = (left: string, right: string): boolean => NICKNAME_GROUPS.get(left)?.has(right) ?? false;

const INCUMBENT_MARK = /\((?:I|i)\)|\*/;
/** True when the source itself marks this candidate as the incumbent. */
export const carriesIncumbentMark = (candidateName: string): boolean => INCUMBENT_MARK.test(candidateName);

const SUFFIX = /^(jr|sr|ii|iii|iv|v)$/;

/** Ballot names as tokens, with "LAST, First" put back in given-family order and incumbent markers removed. */
export const candidateTokens = (candidateName: string): readonly string[] => {
  const stripped = candidateName.replace(/\((?:I|i)\)|\*/g, " ");
  // A suffix between commas ("HAFEN, II, GREGORY") goes last, so the given name is read first.
  const parts = stripped.split(",").map((part) => normalizeName(part)).filter((part) => part !== "");
  const isSuffix = (part: string): boolean => part.split(" ").every((token) => SUFFIX.test(token));
  const [family = "", ...rest] = parts.filter((part) => !isSuffix(part));
  return [...rest, family, ...parts.filter(isSuffix)].join(" ").split(" ").filter((token) => token !== "");
};

const familyTokens = (holder: HolderName): readonly string[] => normalizeName(holder.familyName).split(" ").filter((token) => token !== "");
/** Leading initials as one word: "R. J. Hawk" and "RJ Hawk" are the same name. */
const joinedInitials = (tokens: readonly string[]): string => {
  const end = tokens.findIndex((token) => token.length > 1);
  return tokens.slice(0, end < 0 ? tokens.length : end).join("");
};
/** The holder's given-name tokens and recorded nickname; only the first given token may be an initial. */
const givenNames = (holder: HolderName): readonly string[] => {
  const given = normalizeName(holder.givenName).split(" ").filter((token) => token !== ""), initials = joinedInitials(given);
  return [...new Set([...given.filter((token, index) => index === 0 || token.length > 1), ...(initials.length > 1 ? [initials] : []), ...normalizeName(holder.nickname ?? "").split(" ").filter((token) => token.length > 1)])];
};

/** Every family-name token is in the candidate's name, or consecutive whole words of two letters or more spell it. */
const carriesFamily = (family: readonly string[], tokens: readonly string[]): boolean => {
  if (family.every((token) => tokens.includes(token))) return true;
  const joined = family.join("");
  return tokens.some((_, start) => {
    let run = "";
    for (const token of tokens.slice(start)) {
      if (token.length < 2 || run.length >= joined.length) return false;
      run += token;
      if (run === joined) return true;
    }
    return false;
  });
};

/**
 * The candidate carries the holder's family name: every token of it, or for a family name of two or more words,
 * any one of them. The looser half only widens what counts as a possible match, never what settles one.
 */
export function familyMatches(holder: HolderName, candidateName: string): boolean {
  const family = familyTokens(holder);
  if (family.length === 0 || isNamesake(holder, candidateName)) return false;
  if (isNamed(holder.ballotNames, candidateName)) return true;
  const tokens = candidateTokens(candidateName);
  return carriesFamily(family, tokens) || (family.length > 1 && family.some((token) => tokens.includes(token)));
}

const givenMatches = (given: string, tokens: readonly string[]): boolean => {
  if (tokens.includes(given)) return true;
  const first = tokens[0] ?? "";
  if (given.length === 1) return first.startsWith(given);
  if (first.length >= 2 && (first.startsWith(given) || given.startsWith(first))) return true;
  if (joinedInitials(tokens) === given) return true;
  return tokens.some((token) => nicknameOf(given, token));
};

export function holderMatches(holder: HolderName, candidateName: string): boolean {
  const family = familyTokens(holder);
  if (family.length === 0 || isNamesake(holder, candidateName)) return false;
  if (isNamed(holder.ballotNames, candidateName)) return true;
  const tokens = candidateTokens(candidateName), givens = givenNames(holder);
  if (carriesFamily(family, tokens)) return givens.length === 0 || givens.some((given) => givenMatches(given, tokens)) || carriesIncumbentMark(candidateName);
  // Part of a compound family name: the first name must match outright or as a nickname.
  const first = tokens[0] ?? "";
  return family.length > 1 && family.some((token) => tokens.includes(token)) && givens.some((given) => given.length > 1 && (given === first || nicknameOf(given, first)));
}

/** The one candidate the holder matches, or null when none or several do. */
export function uniqueHolderMatch<T extends { readonly name: string }>(holder: HolderName, candidates: readonly T[]): T | null {
  const matches = candidates.filter((candidate) => holderMatches(holder, candidate.name));
  return matches.length === 1 ? matches[0]! : null;
}
