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
  ["william", "bill", "billy", "will", "willie"], ["robert", "bob", "bobby", "rob", "robbie", "bert"], ["richard", "dick", "rick", "ricky", "rich", "richie"],
  ["michael", "mike", "mickey"], ["thomas", "tom", "tommy"], ["james", "jim", "jimmy", "jamie"], ["joseph", "joe", "joey"], ["john", "jack", "johnny"],
  ["charles", "chuck", "charlie", "chip"], ["david", "dave", "davey"], ["daniel", "danny"], ["edward", "ed", "eddie", "ted", "ned"], ["theodore", "ted", "teddy"],
  ["anthony", "tony"], ["antonio", "tony"], ["andrew", "andy", "drew", "dru"], ["andres", "andy"], ["arnold", "arnie"], ["arthur", "art", "artie"], ["gerard", "gerry"], ["stephen", "steve", "stevie"], ["steven", "steve", "stevie"], ["lawrence", "larry"], ["laurence", "larry"], ["gerald", "jerry", "gerry"],
  ["terrence", "terry"], ["terence", "terry"], ["ronald", "ronnie"], ["donald", "donnie"], ["nicholas", "nicolas", "nick", "nicky"], ["patrick", "pat"], ["peter", "pete"],
  ["alexander", "alex", "al"], ["albert", "al", "bert"], ["alfred", "al", "fred"], ["henry", "hank", "harry"], ["harold", "hal", "harry"], ["frederick", "fred", "freddie"],
  ["francis", "frank"], ["franklin", "frank"], ["jonathan", "jon"], ["nathaniel", "nate", "nat"], ["nathan", "nate"], ["gabriel", "gabe"], ["jacob", "jake"],
  ["randall", "randy"], ["randolph", "randy"], ["leonard", "len", "lenny"], ["luis", "lou"], ["manuel", "manny"], ["eugene", "gene"], ["zachary", "zach"], ["phillip", "phil"],
  ["benjamin", "ben", "benny"], ["samuel", "sam", "sammy"], ["matthew", "matt"], ["timothy", "tim", "timmy"], ["christopher", "chris"], ["kenneth", "ken", "kenny"],
  ["elizabeth", "liz", "beth", "betsy", "betty", "lisa", "libby", "eliza"], ["elisabeth", "liz", "lisa", "beth"], ["margaret", "peggy", "maggie", "meg", "marge"],
  ["patricia", "patty", "pattie", "pat", "trish", "tricia"], ["rebecca", "becky", "becca"], ["deborah", "debbie", "deb"], ["debra", "debbie", "deb"],
  ["katherine", "kate", "katie", "kathy", "kat"], ["catherine", "cathy", "kate", "katie"], ["kathryn", "kate", "katie", "kathy"], ["kathleen", "kathy", "kathi", "katie", "kate"],
  ["christine", "chris", "tina", "christy"], ["christina", "chris", "tina", "christy"], ["jennifer", "jen", "jenny"], ["jacqueline", "jackie"], ["susan", "sue", "susie"],
  ["suzanne", "sue", "suzy"], ["nicole", "nichole", "nikki"], ["victoria", "vicky", "tori"], ["cynthia", "cindy"], ["virginia", "ginny"], ["dorothy", "dottie", "dot"],
  ["abigail", "abby"], ["judith", "judy"], ["martin", "marty"], ["anissa", "nissa"], ["nelida", "nellie", "nelly"], ["gwendolyn", "gwen"], ["roberta", "bobbie"],
  ["anne", "annie"], ["cassandra", "cas"], ["jacquelyn", "jackie"], ["jasper", "jaz"], ["julia", "julie"], ["leonidas", "lou"], ["matthea", "mattie"], ["melissa", "missy"],
];
/**
 * Ballot names that match a holder by the rules below but are a different person, keyed by roster person id.
 * Each entry cites the source that settles it; the name rules never infer one.
 */
export const KNOWN_NAMESAKES: Readonly<Record<string, readonly Readonly<{ name: string; source: string; note: string }>[]>> = {
  "ocd-person/4cf7c975-678b-4e21-9877-6d22d7b37916": [{
    name: "Edward D Harbison",
    source: "https://nowgeorgia.com/?p=395170",
    note: "Ed Harbison (Georgia Senate 15) did not seek re-election in 2026; his son Edward ran in the May 19 Democratic primary and lost to Teddy Reese.",
  }],
  "ocd-person/498eadb3-9999-4055-9358-84ccfe64f788": ["Harmony Tomaszewski", "Tomaszewski, Harmony"].map((name) => ({ name, source: "https://alaskabeacon.com/voter-guides/contests/2026-house-district-34/", note: "Alaska House 34: the candidate is Harmony Tomaszewski; the holder is Frank Tomaszewski." })),
  "ocd-person/de8a5959-6572-44a9-bea5-ed73c27dd0ce": [{ name: "Janet Weninger", source: "https://www.kjzz.org/elections/2026-10-06/2026-arizona-house-13th-legislative-district-race-the-candidates-elex", note: "Arizona House 13: the candidate is Janet Weninger; the holder is Jeff Weninger." }],
  "ocd-person/ad18dba4-9247-4542-95b1-2ccef815dbc7": [{ name: "Josh Clark", source: "https://ballotpedia.org/Josh_Clark_(Georgia)", note: "Georgia House 100: the candidate is Josh Clark; the holder, David Clark, ran for lieutenant governor." }],
  "ocd-person/6daed22d-40c3-492c-948a-d3de94499e53": [{ name: "Paula Newell Ellis", source: "https://votesmart.org/candidate/biography/140713", note: "Kansas House 47: the candidate is Paula Newell Ellis; the holder is Ronald Ellis." }],
  "ocd-person/fff43ce1-d209-4556-ba74-32f9ba46d3c0": [{ name: "Brenden J. Kelley", source: "https://themissouritimes.com/press-release-brenden-kelley-announces-campaign-for-state-representative/", note: "Missouri House 127: the candidate is Brenden Kelley; the holder is Ann Kelley." }],
  "ocd-person/06e17e6f-a17c-4654-9ead-d0aa98a95110": [{ name: "Maryellen Murphy", source: "https://callnewspapers.com/maryellen-murphy-announces-candidacy-for-missouris-94th-house-district-seat/", note: "Missouri House 94: the candidate is Maryellen Murphy; the holder is Jim Murphy." }],
  "ocd-person/637f0db7-9c93-478e-904b-a36d0a2a67b1": [{ name: "Lona R Running Wolf", source: "https://nativenews.jour.umt.edu/projects/2026-urban/", note: "Montana House 16: the candidate is Lona Running Wolf; the holder is Tyson Running Wolf." }],
  "ocd-person/51c3b0b8-ee51-48bb-8b83-b50ea6f670ec": [{ name: "Joe Cohenour", source: "https://projects.montanafreepress.org/election-guide-2026/legislative-candidates-by-district/", note: "Montana House 83: the candidate is Joe Cohenour; the holder is Jill Cohenour." }],
  "ocd-person/5b8b4c48-b09c-4669-a145-c733ae32e293": [{ name: "Michael R. Morgan", source: "https://vtdigger.org/2026-general-election-guide/chittenden-county/", note: "Vermont Grand Isle-Chittenden: the candidate is Michael Morgan, who holds the district's other seat; this seat's holder is Leland Morgan." }],
  "ocd-person/81ee4925-031e-4d85-b35b-6561eefa9d24": [{ name: "Aida Nielsen", source: "https://legislature.vermont.gov/people/single/2026/40428", note: "Vermont Rutland-9: the candidate is Aida Nielsen; the holder is Todd Nielsen." }],
};

/**
 * Given names a ballot prints for a holder whose roster keeps a different one, keyed by roster person id. Each is
 * one person's own name, not a nickname others share, and cites the source that gives both.
 */
export const KNOWN_GIVEN_NAMES: Readonly<Record<string, Readonly<{ name: string; source: string; note: string }>>> = {
  "ocd-person/e783687f-ea0d-480a-a1ff-3072f491fb44": { name: "Aaron", source: "https://house.mn.gov/members/Profile/15641", note: "Minnesota House 26A: the roster has Ripper Repinski; the ballot printed Aaron Repinski." },
  "ocd-person/58b31138-e0a5-41ae-bd2f-5713e6c0cc0c": { name: "Nate", source: "https://en.wikipedia.org/wiki/Nate_Gustafson", note: "Wisconsin Assembly 55: the roster has Gus Gustafson; the ballot printed Nate Gustafson." },
  "ocd-person/6cb1ca03-2ea8-4ee8-9ecb-faa37f4c5966": { name: "Arthur", source: "https://rilegislature.gov/representatives/corvese/Pages/Biography.aspx", note: "Rhode Island House 55: the roster has Doc Corvese; the ballot printed Arthur J. Corvese." },
  "ocd-person/85b2ef21-1f02-4d9e-9f74-a40a2e942f7c": { name: "John", source: "https://en.wikipedia.org/wiki/John_Edwards_(Rhode_Island_politician)", note: "Rhode Island House 70: the roster has Jay Edwards; the ballot printed John G. Edwards." },
  "ocd-person/bd417e77-81d9-4e60-8b2a-b940da10bc37": { name: "Harold", source: "https://ballotpedia.org/Harold_Stewart", note: "Maine Senate 2: the roster has Trey Stewart; the ballot printed Harold L. Stewart III." },
  "ocd-person/236f5df6-87b6-488d-86cd-a1ed3a5adb81": { name: "Walter", source: "https://gc.nh.gov/house/members/member.aspx?pid=9950", note: "New Hampshire House Sullivan 3: the roster has Terry Spilsbury; the ballot printed Walter Spilsbury." },
  "ocd-person/3e2b0b14-23fb-4b1e-9d9f-48b97662ae1a": { name: "Michael", source: "https://ballotpedia.org/Michael_Novakhov", note: "New York Assembly 45: the roster has Misha Novakhov; the ballot printed Michael Novakhov." },
  "ocd-person/9b9857aa-5fad-4678-a4f9-7e40bc642f64": { name: "Donald", source: "https://archives.house.state.pa.us/people/member-biography?ID=7931", note: "Pennsylvania House 50: the roster has Bud Cook; the ballot printed Donald Cook." },
  "ocd-person/c3ad9b17-c8f5-450e-9aaa-f002e1414bd5": { name: "Gwendolyn", source: "https://archives.house.state.pa.us/people/member-biography?ID=8343", note: "Pennsylvania House 190: the roster has Roni Green; the ballot printed Gwendolyn Green." },
  "ocd-person/fefff26b-b89a-4400-b633-99e5aa09523b": { name: "Ismail", source: "https://www.pahouse.com/Smith-Wade-El/About/Biography", note: "Pennsylvania House 49: the roster has Izzy Smith-Wade-El; the ballot printed Ismail Smith-Wade-El." },
};

/**
 * Whole ballot names that belong to a holder although the family name differs from the roster's, keyed by roster
 * person id. Each cites the source that ties the two; only that exact name matches.
 */
export const KNOWN_BALLOT_NAMES: Readonly<Record<string, readonly Readonly<{ name: string; source: string; note: string }>[]>> = {
  "ocd-person/5c40c2b0-07c1-4c73-b15b-14d0ef6df40e": [{
    name: "Caroline Fairly",
    source: "https://www.house.texas.gov/members/4480",
    note: "Texas House 87: the roster has Caroline Dunmoyer and links the Texas House's page for member 4480, which names the member Caroline Fairly, as the 2024 and 2026 ballots did. No official source was found that explains the new name.",
  }],
  "ocd-person/9f0c5984-accf-45a3-8922-07aa7ade0030": [{
    name: "William MaGgregor",
    source: "https://malegislature.gov/Legislators/Profile/WFM1",
    note: "Massachusetts House 10th Suffolk: the 2026 primary file misspells William F. MacGregor, who was unopposed in it.",
  }],
};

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
const nicknameOf = (left: string, right: string): boolean => NICKNAME_GROUPS.get(left)?.has(right) ?? false;

const INCUMBENT_MARK = /\((?:I|i)\)|\*/;
/** True when the source itself marks this candidate as the incumbent. */
export const carriesIncumbentMark = (candidateName: string): boolean => INCUMBENT_MARK.test(candidateName);

const SUFFIX = /^(jr|sr|ii|iii|iv|v)$/;

/** Ballot names as tokens, with "LAST, First" put back in given-family order and incumbent markers removed. */
export const candidateTokens = (candidateName: string): readonly string[] => {
  const stripped = candidateName.replace(/\((?:I|i)\)|\*/g, " ");
  const comma = stripped.indexOf(",");
  const after = comma >= 0 ? normalizeName(stripped.slice(comma + 1)).split(" ").filter((token) => token !== "") : [];
  const suffixOnly = after.length > 0 && after.every((token) => SUFFIX.test(token));
  const ordered = comma >= 0 && !suffixOnly ? `${stripped.slice(comma + 1)} ${stripped.slice(0, comma)}` : stripped;
  return normalizeName(ordered).split(" ").filter((token) => token !== "");
};

const familyTokens = (holder: HolderName): readonly string[] => normalizeName(holder.familyName).split(" ").filter((token) => token !== "");
/** The holder's given-name tokens and recorded nickname; only the first given token may be an initial. */
const givenNames = (holder: HolderName): readonly string[] => [...new Set([...normalizeName(holder.givenName).split(" ").filter((token, index) => token !== "" && (index === 0 || token.length > 1)), ...normalizeName(holder.nickname ?? "").split(" ").filter((token) => token.length > 1)])];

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
