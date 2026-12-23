#!/usr/bin/env python3
"""The latest general election for every seat in Congress and every governor, from Wikipedia's state pages.

    python3 -I scripts/build-general-results.py fetch DIR    # about 180 pages, asked for ten at a time
    python3 -I scripts/build-general-results.py build DIR    # write src/rapid-acquisition/general-results.json

The House Clerk prints the official count for Congress some months after an election, and Left Field uses that for 2024.
Until the 2026 volume is out these pages are the only place with every race in one form. Each contest keeps the revision
it was read from. `build` stops on a race it cannot read, so a gap is never silent, and lists where the page's own total
is not the sum of its candidates. Delete DIR to read the pages afresh.
"""
import datetime
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src", "rapid-acquisition", "general-results.json")
AGENT = {"User-Agent": "election-results-check/1.0 (generic client)"}
STATES = {"AL": "Alabama", "AK": "Alaska", "AZ": "Arizona", "AR": "Arkansas", "CA": "California", "CO": "Colorado", "CT": "Connecticut", "DE": "Delaware", "FL": "Florida", "GA": "Georgia", "HI": "Hawaii", "ID": "Idaho", "IL": "Illinois", "IN": "Indiana", "IA": "Iowa", "KS": "Kansas", "KY": "Kentucky", "LA": "Louisiana", "ME": "Maine", "MD": "Maryland", "MA": "Massachusetts", "MI": "Michigan", "MN": "Minnesota", "MS": "Mississippi", "MO": "Missouri", "MT": "Montana", "NE": "Nebraska", "NV": "Nevada", "NH": "New Hampshire", "NJ": "New Jersey", "NM": "New Mexico", "NY": "New York", "NC": "North Carolina", "ND": "North Dakota", "OH": "Ohio", "OK": "Oklahoma", "OR": "Oregon", "PA": "Pennsylvania", "RI": "Rhode Island", "SC": "South Carolina", "SD": "South Dakota", "TN": "Tennessee", "TX": "Texas", "UT": "Utah", "VT": "Vermont", "VA": "Virginia", "WA": "Washington", "WV": "West Virginia", "WI": "Wisconsin", "WY": "Wyoming"}
AT_LARGE = {"AK", "DE", "ND", "SD", "VT", "WY"}
SEATS = {"AL": 7, "AK": 1, "AZ": 9, "AR": 4, "CA": 52, "CO": 8, "CT": 5, "DE": 1, "FL": 28, "GA": 14, "HI": 2, "ID": 2, "IL": 17, "IN": 9, "IA": 4, "KS": 4, "KY": 6, "LA": 6, "ME": 2, "MD": 8, "MA": 9, "MI": 13, "MN": 8, "MS": 4, "MO": 8, "MT": 2, "NE": 3, "NV": 4, "NH": 2, "NJ": 12, "NM": 3, "NY": 26, "NC": 14, "ND": 1, "OH": 15, "OK": 5, "OR": 6, "PA": 17, "RI": 2, "SC": 7, "SD": 1, "TN": 9, "TX": 38, "UT": 4, "VT": 1, "VA": 11, "WA": 10, "WV": 2, "WI": 8, "WY": 1}
# The last election for each office that is not one everybody holds in the same year.
SENATE = {2026: "AL AK AR CO DE GA ID IL IA KS KY LA ME MA MI MN MS MT NE NH NJ NM NC OK OR RI SC SD TN TX VA WV WY".split(), 2022: "AL AK AZ AR CA CO CT GA HI ID IL IN IA KS KY LA MD MO NV NH NY NC ND OH OK OR PA SC SD UT VT WA WI".split()}
SPECIAL = {2026: ["FL", "OH"], 2022: []}
GOVERNOR = {2026: "AL AK AZ AR CA CO CT FL GA HI ID IL IA KS ME MD MA MI MN NE NV NH NM NY OH OK OR PA RI SC SD TN TX VT WI WY".split(), 2025: ["NJ", "VA"], 2024: "DE IN MO MT NC ND UT WA WV".split(), 2023: ["KY", "LA", "MS"]}
DAYS = {2026: "2026-11-03", 2025: "2025-11-04", 2024: "2024-11-05", 2023: "2023-11-07", 2022: "2022-11-08"}


def pages():
    """(name of the file, office, year, state, special, title) for every page."""
    for code, name in STATES.items():
        # California's races are on two pages of their own.
        for part, half in enumerate((" (districts 1–26)", " (districts 27–52)") if code == "CA" else ("",), 1):
            yield f"house-2026-{code}{part if half else ''}", "house", 2026, code, False, f"2026 United States House of Representatives election{'' if code in AT_LARGE else 's'} in {name}{half}"
    for special, years in ((False, SENATE), (True, SPECIAL)):
        for year, codes in years.items():
            for code in codes:
                several = "s" if (year, code) == (2022, "CA") else ""
                yield f"senate{'sp' if special else ''}-{year}-{code}", "senate", year, code, special, f"{year} United States Senate {'special ' if special else ''}election{several} in {STATES[code]}"
    for year, codes in GOVERNOR.items():
        for code in codes:
            yield f"governor-{year}-{code}", "governor", year, code, False, f"{year} {STATES[code]} gubernatorial election"


def ask(titles):
    """The pages with these titles, by the title asked for."""
    found, renamed, more = {}, {}, {}
    while True:
        query = {"action": "query", "prop": "revisions", "rvprop": "content|ids|timestamp", "rvslots": "main", "format": "json", "formatversion": "2", "redirects": "1", "titles": "|".join(titles), **more}
        for attempt in range(8):
            try:
                with urllib.request.urlopen(urllib.request.Request("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(query), headers=AGENT), timeout=120) as answer:
                    data = json.load(answer)
                break
            except urllib.error.HTTPError as error:
                if error.code != 429:
                    raise
                time.sleep(max(30 * (attempt + 1), int(error.headers.get("Retry-After") or 0)))
        else:
            sys.exit("Wikipedia still refuses; run it again later. What it sent is kept.")
        for kind in ("normalized", "redirects"):
            renamed.update({one["from"]: one["to"] for one in data["query"].get(kind, [])})
        found.update({page["title"]: page for page in data["query"]["pages"] if "revisions" in page})
        more = data.get("continue")
        if not more:
            break
        time.sleep(2)
    answers = {}
    for title in titles:
        name = title
        while name in renamed:
            name = renamed[name]
        if name in found:
            answers[title] = found[name]
    return answers


def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    wanted = [(name, title) for name, *_, title in pages() if not os.path.exists(f"{folder}/{name}.json")]
    for start in range(0, len(wanted), 10):
        part = wanted[start:start + 10]
        answers = ask([title for _, title in part])
        for name, title in part:
            if title not in answers:
                sys.exit(f"no page: {title}")
            page, revision = answers[title], answers[title]["revisions"][0]
            with open(f"{folder}/{name}.json", "w") as out:
                json.dump({"title": page["title"], "revid": revision["revid"], "timestamp": revision["timestamp"], "text": revision["slots"]["main"]["content"]}, out)
        time.sleep(3)


def boxes(text):
    """Every {{template}} at the top level, in order, with the headings between them."""
    depth, start = 0, 0
    for piece in re.finditer(r"\{\{|\}\}|^(=+)\s*(.*?)\s*\1\s*$", text, re.M):
        if piece.group(1):
            # A heading ends any template somebody forgot to close.
            depth = 0
            yield "heading", len(piece.group(1)), re.sub(r"''+|\[\[(?:[^\]|]*\|)?|\]\]", "", piece.group(2))
        elif piece.group(0) == "{{":
            if depth == 0:
                start = piece.end()
            depth += 1
        elif depth:
            depth -= 1
            if depth == 0:
                yield "box", 0, text[start:piece.start()]


def fields(body):
    """A template's name and its named arguments; a | inside a link or an inner template does not split."""
    parts, level, now = [], 0, ""
    for mark in re.split(r"(\{\{|\}\}|\[\[|\]\]|\|)", body):
        if mark in ("{{", "[["):
            level += 1
        elif mark in ("}}", "]]"):
            level -= 1
        if mark == "|" and level == 0:
            parts.append(now)
            now = ""
        else:
            now += mark
    parts.append(now)
    named = dict((key.strip().lower(), value.strip()) for key, _, value in (part.partition("=") for part in parts[1:]) if value)
    return re.sub(r"\s+", " ", parts[0]).strip().lower(), named


def tidy(text):
    text = re.sub(r"\{\{\s*(?:nowrap|small|nobold|abbr|party shading/[^|}]*)\s*\|([^{}|]*)(?:\|[^{}]*)?\}\}", r"\1", text, flags=re.I)
    text = re.sub(r"\{\{[^{}]*\}\}|<[^>]+>|''+", "", re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", text))
    return re.sub(r"\s+", " ", text.replace("&nbsp;", " ")).strip()


def person(text):
    # A ticket for governor is given as a list; the first name is the candidate for governor.
    ticket = re.search(r"\{\{\s*(?:ubl|unbulleted list|plainlist|flatlist)\s*\|(.*)\}\}", text, re.I | re.S)
    if ticket:
        text = next(part for part in re.split(r"\|(?![^\[]*\]\])|\n\*", ticket.group(1)) if part.strip(" *\n"))
    text = re.split(r"<br ?/?>|\s/\s", text)[0]
    return re.sub(r"\s*\((?:[^)]*incumbent[^)]*|write-in|withdrawn|withdrew|inc\.?)\)\s*", "", tidy(text), flags=re.I).strip()


def number(text):
    text = re.sub(r"[^\d]", "", re.sub(r"\(.*", "", tidy(text)))
    return int(text) if text else None


def party(text):
    text = re.sub(r"\s*\((?:United States|US|U\.S\.)[^)]*\)|\s*\((?:[A-Z][a-z]+ ?)+\)", "", tidy(text)).strip()
    if re.match(r"Independent politician|Independent \(", text):
        return "Independent"
    if re.match(r"No party|None$|Nonpartisan|Unaffiliated", text, re.I):
        return "No party"
    text = re.sub(rf"^(?:{'|'.join(STATES.values())}) (?:State )?(?=Democratic|Republican|Green)", "", text)
    if re.match(r"write.?in", text, re.I):
        return "Write-in"
    if re.match(r"Minnesota Democratic|Democratic\b|DFL", text):
        return "Democratic"
    if re.match(r"Republican\b|GOP", text):
        return "Republican"
    return re.sub(r"\s+(Party|party)\b.*$", "", text) or "Unknown"


NOT_GENERAL = re.compile(r"primary|convention|caucus|assembly|nominat|straw|poll|by county|by district|by congressional|blanket|jungle|aggregate|combined|round 1\b", re.I)
WRITE_IN = re.compile(r"^(?:other |total |all |misc[a-z]*\.? ?)?write-?ins?\b|^others?\b|scattering|^all others", re.I)
NOBODY = re.compile(r"none of (?:these|the above)", re.I)
NOT_VOTES = re.compile(r"^(?:blank|void|over|under|exhausted|spoil|inactive|invalid|rejected|continuing|informal|unused|void)", re.I)


def contests(text, office, code):
    """Each general election table on a page: (district, title, rows). A district can have several, such as a runoff."""
    text = re.sub(r"<!--.*?-->|<ref\b[^<>]*/>|<ref\b.*?</ref>", "", text, flags=re.S)
    district = ("AL" if code in AT_LARGE else None) if office == "house" else None
    trail, title, rows = [], None, None
    for kind, level, body in boxes(text):
        if kind == "heading":
            trail = [one for one in trail if one[0] < level] + [(level, body)]
            found = re.fullmatch(r"(?:\d{4} )?District (\d+)|(\d+)(?:st|nd|rd|th) (?:congressional )?district", body, re.I)
            if found and office == "house":
                district = (found.group(1) or found.group(2)).zfill(2)
            continue
        name, given = fields(body)
        if name.startswith("election box begin"):
            title, rows = tidy(given.get("title", "")), []
        elif name.startswith("election box end") and rows is not None:
            place = re.sub(r"post-primary", "", " > ".join(words for _, words in trail), flags=re.I)
            if rows and not NOT_GENERAL.search(title) and (not NOT_GENERAL.search(place) or (office, code) == ("governor", "LA") and "Jungle" in place):
                yield district, title, place, rows
            rows = None
        elif rows is not None and name.startswith("election box"):
            rows.append((name, given))


def read(rows):
    """One contest from a table's rows. A person on several parties' lines is counted once, with every line."""
    people, write_ins, nobody, stated, winner = {}, 0, 0, None, None
    for name, given in rows:
        votes, who, line = number(given.get("votes", "")), person(given.get("candidate", "")), given.get("party", "")
        if name.startswith("election box total"):
            stated = votes
        elif name.startswith("election box none of these"):
            nobody += votes or 0
        elif name.startswith("election box write"):
            write_ins += votes or 0
        elif re.match(r"election box (?:winning )?(?:candidate|write-in)", name):
            if re.fullmatch(r"total.*", tidy(line), re.I) or not who:
                continue
            if NOT_VOTES.match(who):
                continue
            if WRITE_IN.search(who):
                write_ins += votes or 0
                continue
            if NOBODY.search(who):
                nobody += votes or 0
                continue
            one = people.setdefault(re.sub(r"[^a-z]", "", who.lower()), {"name": who, "party": party(line), "votes": 0, "counted": True})
            if votes is None:
                one["counted"] = False
            else:
                one["votes"] += votes
            # A major party's line names the candidate, whichever line comes first.
            if party(line) in ("Democratic", "Republican") and one["party"] not in ("Democratic", "Republican"):
                one["party"] = party(line)
            if "winning" in name:
                winner = one
    listed = sorted(people.values(), key=lambda one: -one["votes"])
    return {"people": listed, "writeIns": write_ins + nobody, "stated": stated, "winner": winner["name"] if winner else None}


def ranked(text, place):
    """A ranked-choice count, which the pages give as a plain table: every candidate's first choices, and the last round."""
    text = re.sub(r"<!--.*?-->|<ref\b[^<>]*/>|<ref\b.*?</ref>", "", text, flags=re.S)
    if place:
        text = re.split(r"^==[^=].*$", text[re.search(rf"^==\s*{place}\s*==", text, re.M).end():], maxsplit=1, flags=re.M)[0]
    for table in re.findall(r"^\{\|.*?^\|\}", text, re.S | re.M):
        if not re.search(r"First choice|Round 1", table) or re.search(r"poll", table[:300], re.I):
            continue
        first, last = [], []
        for row in re.split(r"^\|-.*$", table, flags=re.M)[1:]:
            cells = [tidy(re.sub(r"\{\{sortname\|([^|}]*)\|([^|}]*)[^}]*\}\}", r"\1 \2", re.sub(r"^\s*(?:[a-z]+\s*=\s*(?:\"[^\"]*\"|\w+)\s*)+\|", "", cell, flags=re.I))) for cell in re.split(r"^[|!]|\|\|", row, flags=re.M)]
            cells = [cell for cell in cells if cell]
            counts = [int(cell.replace(",", "")) for cell in cells if re.fullmatch(r"\d[\d,]*", cell)]
            names = [cell for cell in cells if re.search(r"[A-Za-z]", cell) and not re.fullmatch(r"Eliminated.*", cell) and not re.search(r"=", cell)]
            if len(names) < 2 or not counts or re.search(r"total|blank|exhausted|overvote|write-in", " ".join(names), re.I):
                continue
            one = {"name": re.sub(r"\s*\((?:withdrew|incumbent)\)", "", person(names[1])), "party": party(names[0]), "votes": counts[0], "counted": True}
            first.append(one)
            if "Eliminated" not in row:
                last.append({**one, "votes": counts[-1]})
        yield first, sorted(last, key=lambda one: -one["votes"])


# Wikipedia gives these three as a table of rounds.
RANKED = {("house", 2026, "AK", "AL"): None, ("house", 2026, "ME", "02"): "District 2", ("senate", 2022, "AK", None): None}
# When a runoff or an earlier all-party election settled it.
SETTLED = {("house", 2026, "LA", "05"): "2026-12-12", ("house", 2026, "LA", "06"): "2026-12-12", ("senate", 2022, "GA", None): "2022-12-06", ("governor", 2023, "LA", None): "2023-10-14"}

# Counts mistyped on the pages, found by comparing the lines with the page's own total and with the state's count.
CORRECTED = {
    ("house", 2026, "AL", "01"): {"Jerry Carl": 137578, "Clyde Jones": 95812},  # Alabama's certified canvass, page 17
    ("house", 2026, "AL", "05"): {"Dale Strong": 142386},  # the same, page 25
    ("house", 2026, "IL", "07"): {"La Shawn Ford": 187874, "Chad Koppie": 22380},  # Illinois State Board of Elections, general election totals, page 33
    ("house", 2026, "NY", "05"): {"George Marsh": 32117},  # New York State Board of Elections, certified results, CD 5
    ("house", 2026, "WI", "07"): {"Michael Alfonso": 191846, "Fred Clark": 148645},  # Wisconsin Elections Commission, ward by ward report
}


def show(one):
    return {"name": one["name"], "party": one["party"], "votes": one["votes"] if one["counted"] else None}


def build(folder):
    out, trouble, notes = [], [], []
    kept = {}
    for name, office, year, code, special, _ in pages():
        with open(f"{folder}/{name}.json") as source:
            page = json.load(source)
        for district, title, place, rows in contests(page["text"], office, code):
            kept.setdefault((office, year, code, special, district), []).append((title, place, read(rows)))
        for district in [None] if office != "house" else ["AL"] if code in AT_LARGE else [str(one).zfill(2) for one in range(1, SEATS[code] + 1)]:
            kept.setdefault((office, year, code, special, district), [])
            kept[(office, year, code, special, district, "page")] = {"page": page["title"], "revision": page["revid"]} if kept[(office, year, code, special, district)] or (office, year, code, district) in RANKED else kept.get((office, year, code, special, district, "page"))
    for key in [key for key in kept if len(key) == 5]:
        office, year, code, special, district = key
        found, label, first = kept[key], f"{office} {year} {code}{'-' + district if district else ''}{' special' if special else ''}", None
        if key[:3] + (district,) in RANKED:
            with open(f"{folder}/{office}-{year}-{code}.json") as source:
                counts = list(ranked(json.load(source)["text"], RANKED[(office, year, code, district)]))
            if not counts:
                trouble.append(f"{label}: no table of rounds")
                continue
            first, people = counts[-1]
            one = {"people": people, "writeIns": 0, "stated": None, "winner": people[0]["name"]}
        else:
            if (office, year, code) == ("senate", 2022, "CA"):
                found = [row for row in found if "special" not in row[0]]
            if len(found) == 2 and (office, year, code, district) in SETTLED:
                first, one = found[0][2]["people"], found[1][2]
            elif len(found) == 1:
                one = found[0][2]
            else:
                trouble.append(f"{label}: {len(found)} tables {[title for title, *_ in found]}")
                continue
        for who, votes in CORRECTED.get((office, year, code, district), {}).items():
            next(row for row in one["people"] if row["name"] == who)["votes"] = votes
        people, uncounted = one["people"], [row["name"] for row in one["people"] if not row["counted"]]
        total = sum(row["votes"] for row in people) + one["writeIns"]
        if not people or uncounted and len(people) > 1:
            trouble.append(f"{label}: no votes for {uncounted}")
            continue
        if one["winner"] and one["winner"] != people[0]["name"]:
            trouble.append(f"{label}: marks {one['winner']} as the winner and {people[0]['name']} has the most votes")
        if one["stated"] and one["stated"] != total:
            notes.append(f"{label}: the page's total is {one['stated']:,}, its lines add up to {total:,}")
        contest = {"office": office, "stateCode": code, "district": district, "date": SETTLED.get((office, year, code, district), DAYS[year]), **({"special": True} if special else {}), "candidates": [show(row) for row in people], "writeInVotes": one["writeIns"], **kept[key + ("page",)]}
        if (office, code) == ("governor", "LA"):
            contest["settledBy"] = "primary"
        if first:
            contest["settledBy"] = "ranked" if (office, year, code, district) in RANKED else "runoff"
            contest["firstRound"] = [show(row) for row in sorted(first, key=lambda row: -row["votes"])]
        out.append(contest)
    print("\n".join(["Read by hand:", *trouble, "", "Totals that differ:", *notes]))
    print(len(out), "contests")
    if "--anyway" in sys.argv or not trouble:
        with open(OUT, "w") as target:
            json.dump({"readOn": datetime.date.today().isoformat(), "contests": out}, target, ensure_ascii=False, indent=1)
            target.write("\n")
    else:
        sys.exit("not written")


if __name__ == "__main__":
    if len(sys.argv) < 3 or sys.argv[1] not in ("fetch", "build"):
        sys.exit(__doc__)
    {"fetch": fetch, "build": build}[sys.argv[1]](sys.argv[2])
