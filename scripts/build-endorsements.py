#!/usr/bin/env python3
"""Who endorsed whom in contested Democratic primaries for the US House since 2018, from Wikipedia's lists.

    python3 -I scripts/build-endorsements.py fetch <folder>    the state pages, and the pages of districts that have their own
    python3 -I scripts/build-endorsements.py build <folder>    write src/rapid-acquisition/house-endorsements.json
    python3 -I scripts/build-endorsements.py names <folder>    endorsers with several entries that endorsers.json does not list

<folder> is the one build-house-primary-money.py uses: the primaries, their candidates and their votes come from it, so
the two pages count the same contests. The pages are kept in <folder>/endorsements.

Wikipedia's editors list endorsements under each candidate with the news report or page each rests on. A list is as
complete as its editors made it. Only the endorsers named in endorsers.json are kept: national groups, unions, parties and
the best-known politicians. A chapter or a union's local counts for the body it belongs to. Entries marked as made after
the primary are left out, and so are those whose source is dated after it. From a list for the general election, only
entries with a source dated before the primary are kept.
"""
import collections
import datetime
import importlib.util
import json
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "rapid-acquisition", "house-endorsements.json")
ENDORSERS = os.path.join(HERE, "..", "src", "rapid-acquisition", "endorsers.json")
sys.dont_write_bytecode = True


def module(name):
    spec = importlib.util.spec_from_file_location(name.replace("-", "_"), os.path.join(HERE, name + ".py"))
    loaded = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(loaded)
    return loaded


MONEY, PAGES = module("build-house-primary-money"), module("build-general-results")
YEARS, STATES = MONEY.YEARS, PAGES.STATES
# Primary days: 2018 and 2020 from the tables on Wikipedia's national pages; 2022 and 2024 written by hand and checked against
# the closing day of the reports campaigns file before a primary, or the state pages. 2026's come with the results.
DAYS = {year: {one[:2]: datetime.date(year, int(one[2:4]), int(one[4:])) for one in days.split()} for year, days in {
    2018: "AK0821 AL0605 AR0522 AZ0828 CO0626 CT0814 DE0906 FL0828 GA0522 HI0811 IA0605 ID0515 IL0320 IN0508 KS0807 KY0522 MA0904 MD0626 ME0612 MI0807 MN0814 MO0807 MS0605 MT0605 NC0508 ND0612 NE0515 NH0911 NJ0605 NM0605 NV0612 NY0626 OH0508 OK0626 OR0515 PA0515 RI0912 SC0612 SD0605 TN0802 TX0306 UT0626 VA0612 VT0814 WI0814 WV0508 WY0821",
    2020: "AK0818 AL0303 AR0303 AZ0804 CO0630 CT0811 DE0915 FL0818 GA0609 HI0808 IA0602 ID0602 IL0317 IN0602 KS0804 KY0623 MA0901 MD0602 ME0714 MI0804 MN0811 MO0804 MS0310 MT0602 NC0303 ND0609 NE0512 NH0908 NJ0707 NM0602 NV0609 NY0623 OH0428 OK0630 OR0519 PA0602 RI0908 SC0609 SD0602 TN0806 TX0303 UT0630 VA0623 VT0811 WI0811 WV0609 WY0818",
    2022: "AL0524 AR0524 AZ0802 CO0628 CT0809 DE0913 FL0823 GA0524 HI0813 IA0607 ID0517 IL0628 IN0503 KS0802 KY0517 MA0906 MD0719 ME0614 MI0802 MN0809 MO0802 MS0607 MT0607 NC0517 ND0614 NE0510 NH0913 NJ0607 NM0607 NV0614 NY0823 OH0503 OK0628 OR0517 PA0517 RI0913 SC0614 SD0607 TN0804 TX0301 UT0628 VA0621 VT0809 WI0809 WV0510 WY0816",
    2024: "AL0305 AR0305 AZ0730 CO0625 CT0813 DE0910 FL0820 GA0521 HI0810 IA0604 ID0521 IL0319 IN0507 KS0806 KY0521 MA0903 MD0514 ME0611 MI0806 MN0813 MO0806 MS0312 MT0604 NC0305 ND0611 NE0514 NH0910 NJ0604 NM0604 NV0611 NY0625 OH0319 OK0618 OR0521 PA0423 RI0910 SC0611 SD0604 TN0801 TX0305 UT0625 VA0618 VT0813 WI0813 WV0514 WY0820",
}.items()}
ON_BALLOT = {(2022, "CO", "03", "Sol Sandoval"): "Soledad Sandoval Tafoya", (2022, "NJ", "01", "Donald Norcross"): "Donald W. Norcoss"}  # as the FEC's results spell them
RUNOFF = datetime.timedelta(80)  # the longest wait between a primary and its runoff
AT_LARGE = {year: PAGES.AT_LARGE | ({"MT"} if year < 2022 else set()) for year in YEARS}


def fetch(folder):
    keep = f"{folder}/endorsements"
    os.makedirs(keep, exist_ok=True)

    def read(wanted):
        wanted = [(name, title) for name, title in wanted if not os.path.exists(f"{keep}/{name}.json")]
        for start in range(0, len(wanted), 10):
            part = wanted[start:start + 10]
            answers = PAGES.ask([title for _, title in part])
            for name, title in part:
                if title not in answers:
                    print("no page:", title)
                    continue
                page, revision = answers[title], answers[title]["revisions"][0]
                with open(f"{keep}/{name}.json", "w") as out:
                    json.dump({"title": page["title"], "revid": revision["revid"], "timestamp": revision["timestamp"], "text": revision["slots"]["main"]["content"]}, out)
            time.sleep(3)

    now = [(name, title) for name, _, year, _, _, title in PAGES.pages() if year == max(YEARS)]
    read(now + [(f"house-{year}-{code}", f"{year} United States House of Representatives election{'' if code in AT_LARGE[year] else 's'} in {name}") for year in YEARS[:-1] for code, name in STATES.items()])
    # A district with a page of its own says so in a line under its heading.
    own = set()
    for name in sorted(os.listdir(keep)):
        found = re.fullmatch(r"house-(\d{4})-([A-Z]{2})\d?\.json", name)
        for line in re.findall(r"\{\{\s*(?:main|main article|see also|further)\s*\|([^{}]*)\}\}", json.load(open(f"{keep}/{name}"))["text"], re.I) if found else []:
            for title, district in re.findall(rf"({found.group(1)} [A-Za-z ]+['’]s (\d+)(?:st|nd|rd|th) congressional district election)", line):
                own.add((f"house-{found.group(1)}-{found.group(2)}-{district.zfill(2)}", title.replace("’", "'")))
    read(sorted(own))


# ---- reading a page ----
def closed(text, start):
    """The end of the template that opens at start."""
    depth = 0
    for mark in re.finditer(r"\{\{|\}\}", text[start:]):
        depth += 1 if mark.group(0) == "{{" else -1
        if depth == 0:
            return start + mark.end()
    return len(text)


MONTHS = "January February March April May June July August September October November December".split()


def source(text):
    """The first address in a reference, and the day its own date line gives."""
    address, when = re.search(r"https?://[^\s|}\]<]+", text), None
    written = re.search(r"\|\s*date\s*=\s*([^|}]*)", text)
    if written:
        for pattern, order in ((r"(\d{4})-(\d\d)-(\d\d)", "ymd"), (r"([A-Z][a-z]+)\.? (\d{1,2}), (\d{4})", "mdy"), (r"(\d{1,2}) ([A-Z][a-z]+)\.? (\d{4})", "dmy")):
            found = re.search(pattern, written.group(1))
            if found:
                part = dict(zip(order, found.groups()))
                month = part["m"] if part["m"].isdigit() else next((index for index, name in enumerate(MONTHS, 1) if name.startswith(part["m"][:3])), 0)
                try:
                    when = datetime.date(int(part["y"]), int(month), int(part["d"]))
                except ValueError:
                    pass
                break
    return (address.group(0) if address else None), when


def references(text):
    """The source behind each named reference on the page."""
    found = {}
    for name, body in re.findall(r"<ref\s+name\s*=\s*\"?([^\">/]+?)\"?\s*>(.*?)</ref>", text, re.S | re.I):
        if "http" in body:
            found.setdefault(name.strip(), source(body))
    return found


def plain(text):
    text = re.sub(r"<ref[^>/]*/>|<ref.*?</ref>|<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"\{\{\s*(?:nowrap|no wrap|small|nobold|abbr)\s*\|([^{}|]*)[^{}]*\}\}", r"\1", text, flags=re.I)
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"\[https?://\S+\s*([^\]]*)\]", r"\1", text)
    return re.sub(r"\s+", " ", re.sub(r"'{2,}|<[^>]*>", "", text)).strip(" *:;")


PRIMARY, GENERAL = re.compile(r"primar|caucus|runoff|convention", re.I), re.compile(r"general", re.I)
HEADS = [("union", r"union|labor"), ("party", r"part(y|ies)|policial"), ("paper", r"newspaper|media|news org"), ("group", r"organi[sz]ation|pac\b|tribal|advocacy"), ("person", r"senator|representative|official|individual|legislator|politician|governor|president|mayor|judge|celebrit|activist|labor leader")]


def lists(text, alone):
    """(district, stage, name of the candidate, lines) for every endorsement box on a page."""
    path, district = {}, alone
    for piece in re.finditer(r"^(=+)\s*(.*?)\s*\1\s*$|\{\{\s*[Ee]ndorsements? box\s*\|", text, re.M):
        if piece.group(1):
            level, title = len(piece.group(1)), plain(piece.group(2))
            path = {key: value for key, value in path.items() if key < level} | {level: title}
            found = re.match(r"District (\d+)", title)
            if found and alone is None:
                district = found.group(1).zfill(2)
            continue
        end, body = closed(text, piece.start()), ""
        head = text[piece.start():end]
        if re.match(r"\{\{[^|]*\|\s*(?:1\s*=\s*)?bottom", head):
            continue
        title = re.search(r"title\s*=\s*((?:\[\[[^\]]*\]\]|\{\{[^{}]*\}\}|[^|}])*)", re.sub(r"<ref[^>/]*/>|<ref.*?</ref>", "", head, flags=re.S))
        if re.match(r"\{\{[^|]*\|\s*(?:1\s*=\s*)?top", head):
            stop = re.search(r"\{\{\s*[Ee]ndorsements? box\s*\|\s*(?:1\s*=\s*)?(?:bottom|top)", text[end:])
            body = text[end:end + stop.start()] if stop else ""
        else:
            inner = re.search(r"\|\s*list\s*=", head)
            body = head[inner.end():-2] if inner else ""
        stages = [value for _, value in sorted(path.items(), reverse=True)]
        stage = next(("primary" if PRIMARY.search(value) else "general" for value in stages if PRIMARY.search(value) or GENERAL.search(value)), "primary")
        yield district, stage, plain(title.group(1)) if title else "", body


def entries(body, known):
    """(kind, endorser, address, day, remark) for every line of a box."""
    kind = None
    for line in body.split("\n"):
        line = line.strip()
        if re.match(r";|'''[^']+'''\s*$", line):
            label = plain(line)
            kind = next((name for name, words in HEADS if re.search(words, label, re.I)), None)
        elif line.startswith("*") and kind:
            address, when = source(line)
            named = re.search(r"<ref\s+name\s*=\s*\"?([^\">/]+?)\"?\s*/>", line, re.I)
            text = plain(line)
            remark = " ".join(re.findall(r"\(([^)]*)\)", text)).lower()
            if not address and named:
                address, when = known.get(named.group(1).strip(), (None, None))
            yield kind, text, address, when, remark


LATER = re.compile(r"post.?primary|after the primary|general election|for general|in general|in the general|revoked|rescinded|withdrew|withdrawn endorsement|previously endorsed only")


def table():
    """The hand-made list of endorsers, with the words each is known by."""
    known = json.load(open(ENDORSERS))["endorsers"]
    return [(one["id"], one["field"], re.compile("|".join(f"(?:{words})" for words in one["words"])), re.compile("|".join(one["not"])) if one.get("not") else None) for one in known]


def person_of(text):
    """ "Bernie Sanders, U.S. senator from Vermont" is Bernie Sanders."""
    return re.split(r",| \(|;| – | - ", text)[0].strip()


LATE, APART = collections.Counter(), []


def follows(one, kind, text):
    """Whether a line of this kind names this endorser."""
    _, field, words, unless = one
    return (field == "person") == (kind == "person") and (field != "paper" or kind == "paper") and bool(words.search(text)) and not (unless and unless.search(text))


def gather(folder):
    """Every primary with its candidates in order of finish and what each one's list says."""
    keep, contests = f"{folder}/endorsements", MONEY.load(folder)
    for year in YEARS:
        found, pages = collections.defaultdict(list), {}
        for name in sorted(os.listdir(keep)):
            match = re.fullmatch(rf"house-{year}-([A-Z]{{2}})\d?(?:-(\d\d))?\.json", name)
            if not match or os.path.getsize(f"{keep}/{name}") == 0:
                continue
            page, code = json.load(open(f"{keep}/{name}")), match.group(1)
            text, known = re.sub(r"<!--.*?-->", "", page["text"], flags=re.S), references(page["text"])
            alone = match.group(2) or ("00" if code in AT_LARGE[year] else None)
            for district, stage, title, body in lists(text, alone):
                if district and not re.search(r"declined|no endorsement|did not endorse", title, re.I):
                    found[code, district].append((title, list(entries(body, known)), page["revid"], page["title"], stage))
        for (code, district, party), people in contests[year].items():
            if party != "D":
                continue
            runoff = any(one["runoff"] for one in people)
            order = sorted(people, key=lambda one: (-(one["runoff"] or 0) if runoff else 0, -one["votes"]))
            day = datetime.date.fromisoformat(order[0]["day"]) if order[0].get("day") else DAYS[year][code]
            last, backed = day + RUNOFF if runoff else day, [[] for _ in order]
            for title, listed, revision, page, stage in found.get((code, district), []):
                words = MONEY.words(re.sub(r"\(.*?\)", "", ON_BALLOT.get((year, code, district, title), title)))
                if not words:
                    continue
                fits = sorted(((MONEY.likeness(person["name"], f"{words[-1]}, {' '.join(words[:-1])}"), -index) for index, person in enumerate(order)), reverse=True)
                if fits[0][0] == 0 or len(fits) > 1 and fits[0][0] == fits[1][0]:
                    exact = [index for index, person in enumerate(order) if MONEY.words(person["name"])[-1:] == words[-1:]]
                    if len(exact) != 1 and stage == "general":
                        continue
                    if len(exact) != 1:
                        APART.append(f"{year} {code}-{district} {title}")
                        continue
                    fits = [(1, -exact[0])]
                # A winner's list often moves on to the general election. Only what is dated before the primary counts from there.
                if stage == "general":
                    listed = [one for one in listed if one[3] and one[3] <= last]
                backed[-fits[0][1]].extend((kind, text, address, when) for kind, text, address, when, remark in listed if not LATER.search(remark) and not (when and when > last))
                LATE.update("late" if when and when > last else "dated" if when else "undated" for *_, when, _ in listed)
                if listed:
                    pages[code, district] = (page, revision)
            yield year, code, district, order, runoff, backed, pages.get((code, district))


def build(folder):
    known, races, used = table(), [], collections.Counter()
    members = {fec: member for member in json.load(open(f"{folder}/legislators.json")) for fec in member["id"].get("fec", [])}
    for year, code, district, order, runoff, backed, page in gather(folder):
        total, rows = sum(one["votes"] for one in order), []
        for index, listed in enumerate(backed):
            seen = {}
            for kind, text, address, _ in listed:
                name = person_of(text) if kind == "person" else text
                for one in known:
                    if follows(one, kind, name) and not seen.get(one[0]):
                        seen[one[0]] = address
            rows += [[key, index] + ([address] if address else []) for key, address in seen.items()]
            used.update(seen.keys())
        race = {"year": year, "state": code, "district": district, "running": len(order)} | ({"runoff": True} if runoff else {})
        if page:
            race["page"] = f"https://en.wikipedia.org/w/index.php?title={page[0].replace(' ', '_')}&oldid={page[1]}"
        if any(one["incumbent"] for one in order):
            race["held"] = True
        if rows:
            race["candidates"] = [{"name": next((MONEY.member_name(members[key]) for key in one["ids"] if key in members), None) or MONEY.tidy(one["name"]), "share": round(100 * (one["votes"] / total), 1)} | ({"holder": True} if one["incumbent"] else {}) for one in order]
            race["listed"] = sorted(rows, key=lambda row: (row[1], row[0]))
        races.append(race)
    with open(OUT, "w") as out:
        out.write('{\n"readOn": ' + json.dumps(time.strftime("%Y-%m-%d", time.gmtime())) + ',\n"races": [\n' + ",\n".join(json.dumps(race, ensure_ascii=False, separators=(",", ":")) for race in races) + "\n]\n}\n")
    for year in YEARS:
        ours = [race for race in races if race["year"] == year]
        print(year, len(ours), "contested primaries,", sum("page" in race for race in ours), "with a list,", sum("listed" in race for race in ours), "with an endorser we follow")
    print(dict(LATE), used.most_common())
    print(len(APART), "lists of people who were not on the ballot:", APART)
    print("never found:", [key for key, *_ in known if key not in used])


def names(folder):
    known, seen = table(), collections.Counter()
    for *_, backed, _ in gather(folder):
        for listed in backed:
            for kind, text, _, _ in listed:
                name = person_of(text) if kind == "person" else re.sub(r"\s*\(.*", "", text)
                if not any(follows(one, kind, name) for one in known):
                    seen[kind, name] += 1
    for (kind, name), count in seen.most_common(260):
        if count > 2:
            print(count, kind, name)


if __name__ == "__main__":
    {"fetch": fetch, "build": build, "names": names}[sys.argv[1]](sys.argv[2])
