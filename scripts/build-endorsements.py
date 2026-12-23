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
the primary are left out.
"""
import collections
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


def references(text):
    """The address behind each named reference on the page."""
    found = {}
    for name, body in re.findall(r"<ref\s+name\s*=\s*\"?([^\">/]+?)\"?\s*>(.*?)</ref>", text, re.S | re.I):
        address = re.search(r"https?://[^\s|}\]<]+", body)
        if address:
            found.setdefault(name.strip(), address.group(0))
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
        title = re.search(r"title\s*=\s*((?:\[\[[^\]]*\]\]|\{\{[^{}]*\}\}|[^|}])*)", head)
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
    """(kind, endorser, address, remark) for every line of a box."""
    kind = None
    for line in body.split("\n"):
        line = line.strip()
        if re.match(r";|'''[^']+'''\s*$", line):
            label = plain(line)
            kind = next((name for name, words in HEADS if re.search(words, label, re.I)), None)
        elif line.startswith("*") and kind:
            address = re.search(r"https?://[^\s|}\]<]+", line)
            named = re.search(r"<ref\s+name\s*=\s*\"?([^\">/]+?)\"?\s*/>", line, re.I)
            text = plain(line)
            remark = " ".join(re.findall(r"\(([^)]*)\)", text)).lower()
            yield kind, text, address.group(0) if address else known.get(named.group(1).strip()) if named else None, remark


LATER = re.compile(r"post.?primary|after the primary|general election|for general|in general|in the general|revoked|rescinded|withdrew|withdrawn endorsement|previously endorsed only")


def table():
    """The hand-made list of endorsers, with the words each is known by."""
    known = json.load(open(ENDORSERS))["endorsers"]
    return [(one["id"], one["kind"], re.compile("|".join(f"(?:{words})" for words in one["words"])), re.compile("|".join(one["not"])) if one.get("not") else None) for one in known]


def person_of(text):
    """ "Bernie Sanders, U.S. senator from Vermont" is Bernie Sanders."""
    return re.split(r",| \(|;| – | - ", text)[0].strip()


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
                if district and stage == "primary" and not re.search(r"declined|no endorsement|did not endorse", title, re.I):
                    found[code, district].append((title, list(entries(body, known)), page["revid"], page["title"]))
        for (code, district, party), people in contests[year].items():
            if party != "D":
                continue
            runoff = any(one["runoff"] for one in people)
            order = sorted(people, key=lambda one: (-(one["runoff"] or 0) if runoff else 0, -one["votes"]))
            backed = [[] for _ in order]
            for title, listed, revision, page in found.get((code, district), []):
                words = MONEY.words(re.sub(r"\(.*?\)", "", title))
                if not words:
                    continue
                fits = sorted(((MONEY.likeness(person["name"], f"{words[-1]}, {' '.join(words[:-1])}"), -index) for index, person in enumerate(order)), reverse=True)
                if fits[0][0] == 0 or len(fits) > 1 and fits[0][0] == fits[1][0]:
                    exact = [index for index, person in enumerate(order) if MONEY.words(person["name"])[-1:] == words[-1:]]
                    if len(exact) != 1:
                        continue
                    fits = [(1, -exact[0])]
                backed[-fits[0][1]].extend((kind, text, address, remark) for kind, text, address, remark in listed if not LATER.search(remark))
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
                for key, sort, words, unless in known:
                    if (sort == "person") == (kind == "person") and words.search(name) and not (unless and unless.search(name)):
                        if key not in seen or (address and not seen[key]):
                            seen[key] = address
            rows += [[key, index] + ([address] if address else []) for key, address in seen.items()]
            used.update(seen)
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
    print(used.most_common())
    print("never found:", [key for key, *_ in known if key not in used])


def names(folder):
    known, seen = table(), collections.Counter()
    for *_, backed, _ in gather(folder):
        for listed in backed:
            for kind, text, _, _ in listed:
                name = person_of(text) if kind == "person" else re.sub(r"\s*\(.*", "", text)
                if not any((sort == "person") == (kind == "person") and words.search(name) and not (unless and unless.search(name)) for _, sort, words, unless in known):
                    seen[kind, name] += 1
    for (kind, name), count in seen.most_common(260):
        if count > 2:
            print(count, kind, name)


if __name__ == "__main__":
    {"fetch": fetch, "build": build, "names": names}[sys.argv[1]](sys.argv[2])
