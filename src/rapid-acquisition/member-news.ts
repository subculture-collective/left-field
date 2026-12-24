import { normalizeName } from "./holder-name-match";
import unreliable from "./unreliable-sites.json";
import { US_STATE_NAMES } from "./us-states";

/**
 * Which news stories are about a member, and what they are about.
 *
 * A story is read from its headline and one-line summary only, as GDELT's Global Article List carries them. It counts
 * for a member when it prints their full name (or "Rep." and a family name only one member of Congress has), in
 * capitals, near a word that says it is this person: a title, a state, "Democrat", "Congress". A state legislator, or
 * a name several people here share, needs the title right beside the name, or the state and a word like "lawmaker",
 * and does not count after "former" or "U.S.".
 */
export interface NewsPerson {
  /** "NY/alexandria-ocasio-cortez": state and name, so that a move to another seat keeps the stories. */
  readonly key: string; readonly name: string; readonly state: string; readonly federal: boolean; readonly democratic: boolean;
  /** Normalised full names: "alexandria ocasio cortez". */
  readonly variants: readonly string[];
  /** Normalised family name. */
  readonly family: string; readonly chamber: "house" | "senate" | "governor" | "legislature";
}
export interface Article { readonly date: string; readonly url: string; readonly domain: string; readonly title: string; readonly summary: string }

const words = (text: string): readonly string[] => text.normalize("NFKD").replace(/[̀-ͯ'’]/g, "").match(/[A-Za-z0-9]+/g) ?? [];

const TITLES = new Set(["rep", "reps", "representative", "representatives", "congressman", "congresswoman", "congressmember", "sen", "sens", "senator", "senators", "gov", "governor", "del", "delegate", "assemblyman", "assemblywoman", "assemblymember", "member", "leader", "whip", "speaker", "chair", "chairman", "chairwoman", "lawmaker", "lawmakers", "legislator", "democrat", "democrats", "elect", "dem", "dems", "candidate"]);
const POLITICS = new Set([...TITLES, "congress", "congressional", "senate", "house", "democratic", "legislature", "legislative", "legislators", "assembly", "statehouse", "capitol", "election", "reelection", "primary", "midterms", "voters", "gop", "republican", "republicans", "trump", "dccc", "caucus", "governors"].filter((word) => !["member", "leader", "chair", "chairman", "chairwoman", "candidate", "elect"].includes(word)));
const LEGISLATURE = /\b(?:reps?|representatives?|sens?|senators?|lawmakers?|legislators?|legislature|legislative|assembl(?:y|yman|ywoman|ymember)|delegates?|statehouse|state house|state senate|house speaker|general assembly)\b/;
const ADJECTIVES: Readonly<Record<string, readonly string[]>> = { AK: ["alaskans"], CA: ["californian", "californians", "calif"], CO: ["colorado"], FL: ["floridian", "floridians", "fla"], IL: ["ill"], KS: ["kan"], MA: ["mass"], MI: ["mich"], MN: ["minn", "dfl"], NY: ["n y"], NJ: ["n j"], NC: ["n c"], NM: ["n m"], NH: ["n h"], OK: ["oklahomans", "okla"], OR: ["oregonians", "ore"], PA: ["pa"], RI: ["r i"], SC: ["s c"], TN: ["tenn"], TX: ["texans"], VA: ["va"], WA: ["wash"], WI: ["wis"], WV: ["w va"], CT: ["conn"], DE: ["del"], GA: ["ga"], IN: ["ind"], MD: ["md"], MO: ["mo"], NV: ["nev"], AZ: ["ariz"], AL: ["ala"], AR: ["ark"], ME: ["maine"], VT: ["vt"], NE: ["neb"], KY: ["ky"], LA: ["la"], MS: ["miss"], MT: ["mont"], ND: ["n d"], SD: ["s d"], WY: ["wyo"] };

export interface NewsIndex { readonly people: readonly NewsPerson[]; readonly byName: ReadonlyMap<string, readonly number[]>; readonly byFirst: ReadonlySet<string>; readonly soleFamily: ReadonlyMap<string, number>; readonly shared: ReadonlySet<number> }
export function newsIndex(people: readonly NewsPerson[]): NewsIndex {
  const byName = new Map<string, number[]>(), families = new Map<string, number[]>();
  people.forEach((person, index) => {
    for (const variant of person.variants) byName.set(variant, [...(byName.get(variant) ?? []), index]);
    families.set(person.family, [...(families.get(person.family) ?? []), index]);
  });
  const soleFamily = new Map<string, number>();
  for (const [family, all] of families) { const sitting = all.filter((index) => people[index]!.federal); if (all.length === 1 && sitting.length === 1) soleFamily.set(family, all[0]!); }
  // Eight people here with the family name make it a common one, such as Johnson or Garcia, which people outside politics have too.
  const shared = new Set(people.flatMap((person, index) => families.get(person.family)!.length >= 8 || person.variants.some((variant) => byName.get(variant)!.length > 1) ? [index] : []));
  return { people, byName, byFirst: new Set([...byName.keys()].map((name) => name.split(" ")[0]!)), soleFamily, shared };
}

const capital = (word: string, shouting: boolean): boolean => /^[A-Z0-9]/.test(word) && (shouting || word.length < 2 || word !== word.toUpperCase() || word.length > 3);

export interface NewsMatch { readonly person: number; readonly inHeadline: boolean; readonly how: "title" | "state" | "politics" | "family" }
export function peopleIn(index: NewsIndex, { title, summary }: Pick<Article, "title" | "summary">): readonly NewsMatch[] {
  const found = new Map<number, NewsMatch>(), parts = [words(title), words(summary)], all = parts.flat().map((word) => word.toLowerCase()), text = ` ${all.join(" ")} `;
  const states = new Set(Object.entries(US_STATE_NAMES).flatMap(([code, name]) => [normalizeName(name), ...(ADJECTIVES[code] ?? [])].some((one) => text.includes(` ${one} `)) ? [code] : []));
  let politics: boolean | undefined;
  parts.forEach((list, part) => {
    const lower = list.map((word) => word.toLowerCase()), shouting = list.length > 3 && list.every((word) => word === word.toUpperCase());
    for (let at = 0; at < list.length; at += 1) {
      if (index.byFirst.has(lower[at]!)) for (let size = 2; size <= 4 && at + size <= list.length; size += 1) {
        const hits = index.byName.get(lower.slice(at, at + size).join(" "));
        if (!hits || !list.slice(at, at + size).every((word) => capital(word, shouting))) continue;
        const ahead = lower.slice(Math.max(0, at - 4), at), elsewhere = ahead.includes("former") || ahead.includes("late") || ahead.some((word) => /^congress(?:wo)?man$/.test(word)) || ahead.some((word, spot) => word === "us" || word === "u" && ahead[spot + 1] === "s");
        const titled = TITLES.has(lower[at - 1] ?? "") || /^(d|r)$/.test(lower[at + size] ?? "") && list[at + size] === list[at + size]!.toUpperCase();
        politics ??= all.some((word) => POLITICS.has(word));
        for (const hit of hits) {
          const person = index.people[hit]!, state = states.has(person.state); if (!person.federal && elsewhere) continue; // "former U.S. Rep. José Serrano" is the senator's father.
          const how = titled && (hits.length === 1 || state) ? "title" as const : state && politics && (person.federal || LEGISLATURE.test(text)) ? "state" as const : person.federal && !index.shared.has(hit) && politics ? "politics" as const : null;
          if (how && !found.has(hit)) found.set(hit, { person: hit, inHeadline: part === 0, how });
        }
      }
      const before = lower[at - 1] ?? "";
      if (before && /^(rep|congressman|congresswoman|sen|senator|gov|governor)$/.test(before) && capital(list[at]!, shouting)) for (let size = 1; size <= 3 && at + size <= list.length; size += 1) {
        const hit = index.soleFamily.get(lower.slice(at, at + size).join(" ")); if (hit === undefined || found.has(hit)) continue;
        const { chamber } = index.people[hit]!;
        if (chamber === "house" && /^(rep|congress)/.test(before) || chamber === "senate" && before.startsWith("sen") || chamber === "governor" && before.startsWith("gov")) found.set(hit, { person: hit, inHeadline: part === 0, how: "family" });
      }
    }
  });
  for (const [hit, match] of found) if (!match.inHeadline && shortInHeadline(index, hit, title, summary)) found.set(hit, { ...match, inHeadline: true });
  return [...found.values()];
}
/** "AOC", or a family name by itself, in the headline of a story whose summary gives the full name. */
function shortInHeadline({ people, shared, byFirst }: NewsIndex, person: number, title: string, summary: string): boolean {
  const { variants, family } = people[person]!, head = words(title), shouting = head.length > 3 && head.every((word) => word === word.toUpperCase());
  const initials = [...variants].sort((left, right) => right.length - left.length)[0]!.split(" ").map((part) => part[0]!.toUpperCase()).join("");
  if (initials.length > 2 && !shouting && head.includes(initials)) return true;
  if (shared.has(person)) return false;
  const name = family.split(" "), givens = new Set(variants.map((one) => one.split(" ")[0]!));
  const seen = (list: readonly string[]): readonly number[] => list.flatMap((_, at) => name.every((word, step) => list[at + step]?.toLowerCase() === word && capital(list[at + step]!, false)) ? [at] : []);
  // "Mike Quill" beside "Rosa Quill" leaves a bare "Quill" open.
  const other = (list: readonly string[], at: number): boolean => { const before = (list[at - 1] ?? "").toLowerCase(); return byFirst.has(before) && !givens.has(before); };
  const tail = words(summary), spots = seen(head);
  return !shouting && spots.length > 0 && !spots.some((at) => other(head, at)) && !seen(tail).some((at) => other(tail, at));
}

/** A headline without the paper's name at the end. */
export function bareHeadline(title: string): string {
  let bare = title.replace(/<[^>]*>/g, "").replace(/&amp;/g, "&").replace(/&#0?39;|&rsquo;|&lsquo;/g, "’").replace(/&quot;/g, "\"").replace(/\s+/g, " ").trim();
  for (let turn = 0; turn < 3; turn += 1) { const next = bare.replace(/\s+[|–—•-]+\s+[^|–—•]{2,45}$/, ""); if (next.length < 25 || next === bare) break; bare = next; }
  return bare.replace(/\s+[|–—•-]+$/, "");
}
const FILLER = new Set("a an and are as at be been but by for from has have he her his in into is it its new of off on or over says she that the their they this to us was who will with after amid about against rep sen gov state democrat democratic democrats congressman congresswoman representative senator governor".split(" "));
const headlineWords = (title: string, names: ReadonlySet<string>): ReadonlySet<string> => new Set(normalizeName(title).split(" ").filter((word) => word.length > 1 && !FILLER.has(word) && !names.has(word)).map((word) => word.replace(/(?:ing|ed|es|s)$/, "")));
/** Whether two headlines about the same member report the same thing: they share half the words of the shorter one. */
export function sameEvent(left: string, right: string, names: ReadonlySet<string>): boolean {
  const a = headlineWords(left, names), b = headlineWords(right, names), least = Math.min(a.size, b.size); if (least === 0) return normalizeName(left) === normalizeName(right);
  const both = [...a].filter((word) => b.has(word)).length; return both >= 3 && both / least >= 0.5 || both === least && least >= 2;
}

/** What a story is about, read off the words of its headline and summary. A story can have several, or none. */
export const NEWS_SUBJECTS = {
  fire: "Criticized, sued or investigated", race: "Elections and challengers", leaving: "Leaving, or running for something else", left: "Socialists and progressives", israel: "Israel and Gaza", money: "Donors and money",
  immigration: "Immigration and ICE", health: "Health care", costs: "Prices, rent and taxes", labor: "Unions and work", ai: "AI and data centers",
} as const;
export type NewsSubject = keyof typeof NEWS_SUBJECTS;
const SUBJECT_WORDS: Readonly<Record<Exclude<NewsSubject, "fire">, RegExp>> = {
  race: /\b(?:re-?election|primar(?:y|ies)|challengers?|challeng(?:es|ing) (?:rep|sen|gov|incumbent|democrat|congress)|rematch|midterms?|runoff|swing (?:district|seat)|campaign trail|(?:congressional|senate|house|gubernatorial) (?:race|candidates?|seat|campaign)|endors(?:es|ed|ement|ements|ing)|polls? (?:shows?|finds?)|new poll|debates?|unseat(?:s|ed)?|oust(?:s|ed)?|(?:wins|won|loses|lost) (?:re-?election|race|seat|primary|bid))\b/i,
  leaving: /\b(?:retir(?:e|es|ing|ement)|(?:not|won.?t) (?:be )?(?:seek(?:ing)?|run(?:ning)?)(?: for)? (?:re-?election|again|another)|step(?:s|ping)? down|resign(?:s|ing|ed|ation)?|final term|(?:runs?|running|bid|campaign|launch(?:es|ed)?|eyes?|considering|mulls?|weighs?)\b[^.]{0,30}\bfor (?:the )?(?:u\.?s\.? )?(?:senate|governor|mayor|president|congress|attorney general|lieutenant governor|state senate)|(?:senate|gubernatorial|presidential|mayoral) (?:bid|run))\b/i,
  left: /\b(?:democratic socialis(?:t|ts|m)|socialists?|DSA|progressives|working families party|justice democrats|our revolution|sunrise movement|left[- ]wing|leftists?|the squad|mamdani)\b/i,
  israel: /\b(?:israel(?:i|is|’s|'s)?|gaza|palestin(?:e|ian|ians)|netanyahu|aipac|antisemit(?:ic|ism)|anti-semitism|west bank|hamas|zionis(?:t|m))\b/i,
  money: /\b(?:donors?|donations?|donat(?:es|ed)|fund-?rais(?:er|ers|ing|es)|super pacs?|aipac|lobby(?:ist|ists|ing)|campaign (?:cash|finance|funds?|contributions?|donations?)|war chest|dark money|stock trad(?:e|es|ing)|insider trading|crypto|raised \$|raises \$|billionaires?)\b/i,
  immigration: /\b(?:immigra(?:nt|nts|tion)|deport(?:s|ed|ation|ations|ing)?|asylum|border patrol|sanctuary (?:city|cities|state|law|policy|policies)|undocumented|detention (?:center|centers|facility|facilities)|visas?|green cards?|DHS|homeland security)\b/i,
  health: /\b(?:medicare|medicaid|health ?care|health insurance|insulin|prescription drugs?|drug prices|hospitals?|abortions?|obamacare|affordable care act|vaccines?|mental health|nursing homes?|planned parenthood)\b/i,
  costs: /\b(?:affordab(?:le|ility)|cost of living|housing|rents?|renters?|tenants?|tariffs?|inflation|grocer(?:y|ies)|gas prices|utility bills?|electric(?:ity)? (?:bills?|rates?|prices)|property tax(?:es)?|tax (?:cuts?|hikes?|bill|credit|credits|plan|breaks?)|child ?care)\b/i,
  labor: /\b(?:unions?|labor (?:unions?|leaders|movement|board|law|laws)|strik(?:e|es|ing) (?:workers|nurses|teachers)|on strike|minimum wage|teamsters|afl-cio|seiu|uaw|overtime|collective bargaining|layoffs?|right[- ]to[- ]work|picket(?:s|ing)?)\b/i,
  ai: /\b(?:data cent(?:er|ers|re|res)|artificial intelligence|chatbots?|superintelligence|openai|nvidia)\b/i,
};
/** Capitals matter for these: ICE is not ice, and AI is nobody's name. */
const CAPITAL_WORDS: Readonly<Partial<Record<NewsSubject, RegExp>>> = { immigration: /\bICE\b/, ai: /\bA\.?I\.?(?=\W|$)/ };

const plainText = (text: string): string => text.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/’/g, "'").toLowerCase().replace(/[“”"]/g, "");
const WHO = String.raw`(?:(?:u\.?s\.?|dem|democratic|democrat|state|rep\.?|sen\.?|representative|senator|gov\.?|governor|congressman|congresswoman|then-rep\.?|mayor|incumbent|former|rep\.-elect|sen\.-elect) )*(?:(?!(?:from|by|with|for|after|over|as|to|and|but|while|on|in|how|why|that|since|before|than) )[\w.\-']+ ){0,3}?`;
const ATTACK = "(?:slams?|criticiz(?:es?|ed|ing)|blasts?|blasted|rips|condemns?|condemned|denounc(?:es?|ed|ing)|confront(?:s|ed|ing)?|heckl(?:es?|ed|ing)|boo(?:s|ed)|censur(?:es?|ed|ing)|sues|sued|accus(?:es|ing)|call(?:s|ed|ing)? out|rebuk(?:es?|ed|ing)|mock(?:s|ed|ing)?|investigat(?:es?|ing)|pressur(?:es?|ed|ing)|scold(?:s|ed)?|roast(?:s|ed)?|torch(?:es|ed)|scorch(?:es|ed)|protest(?:s|ed|ing)?)";
const TROUBLE = "(?:backlash|criticism|outrage|calls to (?:resign|quit|step|drop|withdraw|apologi[sz]e|explain|return)|questions?|scrutiny|heat|fire|ethics|complaint|lawsuit|charges|allegations?|accusations?|investigation|probe|censure|protests?|pressure|recall|fury|blowback)";
/** "A group with ties to Brad Lander sparks outrage" is about the group, and "Former aide to Gov. Healey indicted" about the aide. */
const ITSELF = String.raw`(?<!\b(?:to|of|with|for|by|against|from|over) (?:[\w.]+ ){0,2})\b`;
/** Whether a headline puts this member on the receiving end: "X slams Rep. Y" counts for Y, not for X. */
export function underFire(title: string, familyName: string): boolean {
  const name = familyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "[ -]");
  const rules = [
    new RegExp(String.raw`\b${ATTACK} (?:at |outside )?${WHO}${name}\b(?! (?:probe|investigation|critics|allies))`),
    new RegExp(String.raw`${ITSELF}${name},? (?:is |was |has |gets |now )?(?:fac(?:es|ing|ed)|draws|drew|sparks?|sparked|under) (?:[\w-]+ ){0,3}?${TROUBLE}\b`),
    new RegExp(String.raw`${ITSELF}${name},? (?:is |was |has been |gets |got )?(?:under fire|booed|heckled|confronted (?:by|over)|accused of|(?:criticized|slammed|blasted|ripped|mocked|condemned|rebuked|roasted|torched) (?:for|by|over|after)|censured|sued (?:by|over|for)|indicted|charged with|arrested|under investigation|apologi[sz](?:es|ed) (?:for|after|over))`),
    new RegExp(String.raw`\b(?:protest(?:s|ers)?|backlash|complaint|lawsuit|allegations?|probe|investigation|petition|criticism|outrage|charges|recall) (?:against|of|into|over|at|outside|involving) ${WHO}${name}\b`),
    new RegExp(String.raw`\b(?:indicted|embattled|scandal-plagued) ${WHO}${name}\b`),
  ];
  const text = plainText(title);
  // "Obama condemns probe into X" takes X's side.
  if (/\b(?:no criminal|no charges|no wrongdoing|cleared of|clears|dismisses|charges dropped|drops? (?:the |an? )?(?:complaint|charges|case|lawsuit|investigation|probe)|clos(?:es?|ed) (?:the |an? )?(?:investigation|probe|case))\b/.test(text)) return false;
  if (/\b(?:condemns?|slams?|blasts?|appalling|defends?|dismiss(?:es|ed)?)\b[^.]{0,40}\b(?:probe|investigation|charges|censure|attacks?)\b/.test(text)) return false;
  return rules.some((rule) => rule.test(text));
}
export function subjectsOf(title: string, summary: string): readonly NewsSubject[] {
  const text = `${title.replace(/’/g, "'")} . ${summary.replace(/’/g, "'")}`;
  return (Object.keys(SUBJECT_WORDS) as (keyof typeof SUBJECT_WORDS)[]).filter((subject) => SUBJECT_WORDS[subject].test(text) || (CAPITAL_WORDS[subject]?.test(text) ?? false));
}

/** "NY/alexandria-ocasio-cortez". */
export const newsKey = (state: string, name: string): string => `${state}/${normalizeName(name.replace(/[“"(][^”")]+[”")]/g, " ")).replace(/ /g, "-")}`;

/** Sites that copy other papers, print press releases, write share-price items by machine, or belong to a made-up local paper. */
const COPIES = new Set(`newsroomamerica.com wn.com newsnow.co.uk prokerala.com el-balad.com freerepublic.com newsbreak.com msn.com shafaqna.com clgnews.com memeorandum.com worldtribune.com 247realnews.com politicalwire.com newser.com digg.com fark.com drudge.com onenewspage.com realclearpolitics.com ianslive.in news.webindia123.com news.crossmap.com
  prnewswire.com globenewswire.com businesswire.com accesswire.com einpresswire.com einnews.com openpr.com pr.com standardnewswire.com readme.readmedia.com menafn.com streetinsider.com wispolitics.com wisbusiness.com uschamber.com legiscan.com listennotes.com
  themarketsdaily.com tickerreport.com dailypolitical.com insidermonkey.com investinglive.com finanznachrichten.de
  bignewsnetwork.com cedarnews.net europesun.com newyorkstatesman.com chinanationalnews.com dallassun.com nigeriasun.com batonrougepost.com dominicanrepublicpost.com calcuttanews.net dupagepolicyjournal.com digbycourier.ca northernpen.ca southerngazette.ca ganderbeacon.ca thelabradorian.ca quicknews-africa.net parentherald.com universityherald.com travelerstoday.com hngn.com lolwot.com 2paragraphs.com radaronline.com tmz.com globemagazine.com`.split(/\s+/));
/** Sites that argue for a side: party and campaign blogs, talk radio hosts, advocacy groups, state broadcasters abroad, hate sites. */
const PARTISAN = new Set(`opednews.com twitchy.com democraticunderground.com townhall.com pjmedia.com hotair.com redstate.com americanthinker.com legalinsurrection.com amren.com vdare.com theconservativetreehouse.com therightscoop.com rightspeak.net victorygirlsblog.com libertynewsnow.com texasgopvote.com politicaldog101.com alipac.us foreignpolicyjournal.com islamicinvitationturkey.com investmentwatchblog.com academeblog.org jonathanturley.org crooksandliars.com nationalmemo.com truthout.org mediamatters.org blackagendareport.com wsws.org peoplesworld.org nevadanewsandviews.com oregoncatalyst.com tonyskansascity.com progressive-charlestown.com blogforiowa.com thecollegefix.com afr.net pravdareport.com pravda.ru sana.sy wcbm.com themainewire.com edgarcountywatchdogs.com hannity.com lauraingraham.com davidpakman.com bearingarms.com marcellusdrilling.com wattsupwiththat.com maciverinstitute.com thehayride.com taylorfortx.com jihadwatch.org frontpagemag.com dailysignal.com westernjournal.com lifenews.com patriotpost.us thyblackman.com listenupyall.com beaufortcountynow.com`.split(/\s+/));
const UNRELIABLE = new Set(unreliable.sites);
const parents = (domain: string): readonly string[] => { const parts = domain.replace(/^www\./, "").split("."); return parts.map((_, at) => parts.slice(at).join(".")); };
export const isCopy = (domain: string): boolean => /\.(?:gov|mil)(?:\.[a-z]{2})?$/.test(domain) || parents(domain).some((one) => COPIES.has(one) || PARTISAN.has(one) || UNRELIABLE.has(one));
/** Stations that share one newsroom's copy count once. */
export const paperOf = (domain: string): string => { const all = parents(domain); return ["iheart.com", "patch.com", "yahoo.com"].find((one) => all.includes(one)) ?? all[0]!; };

/** One event as papers told it: the headline most papers printed, of those that name a member, how many papers ran it, and who is in it. */
export interface NewsStory {
  /** First day. */ d: string; /** Headline. */ t: string; /** Link. */ u: string; /** Paper. */ o: string; /** Papers that ran it. */ n: number;
  /** Members named in a headline. */ w: string[]; /** Members named only in a summary. */ m?: string[]; /** Members on the receiving end. */ f?: string[]; s?: NewsSubject[];
}
interface Printed { count: number; readonly papers: Set<string>; readonly u: string; readonly o: string; named: boolean }
interface Tally { articles: number; readonly titles: Map<string, Printed>; readonly papers: Set<string>; readonly subjects: Map<NewsSubject, number>; readonly fire: Map<string, number> }
const EVENT_DAYS = 4, tallies = new WeakMap<NewsStory, Tally>(), familyWords = new Map<string, readonly string[]>();
/** Stories by headline and by link, for papers that list an old article again weeks later. */
const printed = new WeakMap<NewsStory[], Map<string, NewsStory>>();
function printedIn(stories: NewsStory[]): Map<string, NewsStory> { let known = printed.get(stories); if (!known) { known = new Map(stories.flatMap((one) => [[one.t, one], [one.u, one]] as const)); printed.set(stories, known); } return known; }
const everyone = (story: NewsStory): readonly string[] => [...story.w, ...(story.m ?? [])];
/** Add an article to the story it belongs to, or start one. Returns the members who were not in that story before. */
export function addArticle(stories: NewsStory[], article: Article, who: readonly Readonly<{ person: NewsPerson; inHeadline: boolean }>[]): readonly string[] {
  const title = bareHeadline(article.title), keys = who.map(({ person }) => person.key), names = new Set(who.flatMap(({ person }) => { const parts = [...new Set(person.variants.flatMap((one) => one.split(" ")))]; familyWords.set(person.key, parts); return parts; }));
  if (title.split(" ").length < 4 || /\b(?:latest news|news archives?|page \d+|photos?:|crossword|horoscope)\b/i.test(title)) return [];
  const floor = new Date(Date.parse(article.date) - EVENT_DAYS * 86_400_000).toISOString().slice(0, 10), fire = who.filter(({ person, inHeadline }) => inHeadline && underFire(article.title, person.family)).map(({ person }) => person.key), paper = paperOf(article.domain);
  const known = printedIn(stories), again = known.get(article.url) ?? known.get(title); if (again && again.d < floor && everyone(again).some((key) => keys.includes(key))) return [];
  let story: NewsStory | undefined;
  for (let at = stories.length - 1; at >= 0 && stories[at]!.d >= floor; at -= 1) { const one = stories[at]!; if (one.u === article.url || one.t === title || everyone(one).some((key) => keys.includes(key)) && sameEvent(one.t, title, new Set([...names, ...everyone(one).flatMap((key) => familyWords.get(key) ?? key.split("/")[1]!.split("-"))]))) { story = one; break; } }
  const subjects = subjectsOf(article.title, article.summary), site = paper === "iheart.com" ? paper : article.domain.replace(/^www\./, "");
  if (!story) { story = { d: article.date, t: title, u: article.url, o: site, n: 0, w: [] }; stories.push(story); }
  known.set(title, story); known.set(article.url, story);
  const tally: Tally = tallies.get(story) ?? { articles: story.n, titles: new Map(story.n > 0 ? [[story.t, { count: story.n, papers: new Set<string>(), u: story.u, o: story.o, named: story.w.length > 0 }]] : []), papers: new Set<string>(), subjects: new Map((story.s ?? []).map((one) => [one, story.n])), fire: new Map((story.f ?? []).map((one) => [one, story.n])) }; tallies.set(story, tally);
  tally.articles += 1; if (!tally.papers.has(paper)) { tally.papers.add(paper); story.n += 1; }
  const added: string[] = [], headline = new Set(story.w), mention = new Set(story.m ?? []), named = who.some(({ inHeadline }) => inHeadline);
  const print = tally.titles.get(title) ?? { count: 0, papers: new Set<string>(), u: article.url, o: site, named: false }; tally.titles.set(title, print);
  if (!print.papers.has(paper)) { print.papers.add(paper); print.count += 1; } if (named) print.named = true;
  // A headline that names somebody beats one that does not, and then the one in the most papers wins.
  const all = [...tally.titles], [best, { u, o }] = all.reduce((left, right) => (Number(right[1].named) - Number(left[1].named) || right[1].count - left[1].count) > 0 ? right : left); Object.assign(story, { t: best, u, o });
  for (const { person: { key }, inHeadline } of who) { if (!headline.has(key) && !mention.has(key)) added.push(key); if (inHeadline) { headline.add(key); mention.delete(key); } else if (!headline.has(key)) mention.add(key); }
  story.w = [...headline]; if (mention.size > 0) story.m = [...mention]; else delete story.m;
  for (const one of subjects) tally.subjects.set(one, (tally.subjects.get(one) ?? 0) + 1);
  for (const one of fire) tally.fire.set(one, (tally.fire.get(one) ?? 0) + 1);
  // What a third of the papers say it is about, so that one odd summary among fifty does not decide. Half have to put somebody on the receiving end.
  const often = <K>(counts: ReadonlyMap<K, number>, one: number): K[] => [...counts].filter(([, count]) => count * one >= tally.articles).map(([key]) => key), subject = often(tally.subjects, 3), target = often(tally.fire, 2);
  if (subject.length > 0) story.s = subject; else delete story.s;
  if (target.length > 0) story.f = target; else delete story.f;
  return added;
}

export const NEWS_KEEP_DAYS = 184;
const NEWEST = 15, EACH_SUBJECT = 6, WATCHED: readonly NewsSubject[] = ["leaving", "left", "israel", "money", "race"];
/** What stays on file: for each member the newest stories that name them in the headline, the ones most papers ran, and the newest on the subjects a challenger asks about. The last days stay whole, so that next week's articles find the event they belong to. */
export function capStories(stories: readonly NewsStory[], through: string): NewsStory[] {
  const floor = new Date(Date.parse(through) - (NEWS_KEEP_DAYS - 1) * 86_400_000).toISOString().slice(0, 10), recent = stories.filter(({ d }) => d >= floor).sort((left, right) => right.d.localeCompare(left.d) || right.n - left.n || (left.u < right.u ? -1 : 1)), by = new Map<string, NewsStory[]>(), open = new Date(Date.parse(through) - (EVENT_DAYS - 1) * 86_400_000).toISOString().slice(0, 10), keep = new Set(recent.filter(({ d }) => d >= open));
  for (const story of recent) for (const key of everyone(story)) by.set(key, [...(by.get(key) ?? []), story]);
  for (const [key, all] of by) {
    const named = all.filter(({ w }) => w.includes(key)), list = named.length >= NEWEST ? named : [...named, ...all.filter((one) => !named.includes(one)).slice(0, NEWEST - named.length)];
    for (const one of [...list.slice(0, NEWEST), ...[...named].sort((left, right) => right.n - left.n).slice(0, EACH_SUBJECT), ...named.filter(({ f }) => f?.includes(key)).slice(0, EACH_SUBJECT), ...WATCHED.flatMap((subject) => named.filter(({ s }) => s?.includes(subject)).slice(0, EACH_SUBJECT))]) keep.add(one);
  }
  return recent.filter((one) => keep.has(one));
}
