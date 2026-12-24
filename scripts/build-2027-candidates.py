#!/usr/bin/env python3
"""Who has said they are running for a seat on a 2027 ballot, before the state prints a list.

    python3 -I scripts/build-2027-candidates.py fetch DIR
    python3 -I scripts/build-2027-candidates.py build DIR

Wikipedia keeps a page for each state's 2027 election that sorts people by what they have done: said they are running,
registered a committee, or said they are thinking about it. Each line carries a source. `fetch` saves the current
revision of every page in PAGES to DIR, outside the repository. `build` reads them with HAND, the people found in the
news, and writes src/rapid-acquisition/candidates-2027.json. People somebody else merely named are left out.

`build` also prints each holder a page says is not running who is missing from announced-departures.json.
"""
import datetime
import json
import os
import re
import sys
import urllib.parse
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "src", "rapid-acquisition", "candidates-2027.json")
DEPARTURES = os.path.join(ROOT, "src", "rapid-acquisition", "announced-departures.json")
API = "https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=ids|timestamp|content&rvslots=main&format=json&formatversion=2&titles="
PAGES = [
    ("NJ", "lower", "2027 New Jersey General Assembly election"),
    ("NJ", "upper", "2027 New Jersey Senate election"),
    ("VA", "lower", "2027 Virginia House of Delegates election"),
    ("VA", "upper", "2027 Virginia Senate election"),
    ("KY", "governor", "2027 Kentucky gubernatorial election"),
    ("LA", "governor", "2027 Louisiana gubernatorial election"),
    ("MS", "governor", "2027 Mississippi gubernatorial election"),
]
# What a heading says somebody has done. "Potential" and "Declined" are left out.
STEPS = {"declared": "running", "filed paperwork": "registered", "announcement pending": "expected", "publicly expressed interest": "considering", "formed exploratory committee": "considering"}
HAND = [
    {"state": "VA", "office": "lower", "district": "5", "name": "Glen Pine", "party": "Democratic", "step": "running", "holder": False, "who": "endorsed by Metro DC DSA",
     "source": {"publisher": "Metro DC DSA", "title": "Metro DC DSA Announces Spring 2027 Endorsements", "date": "2026-12-22", "url": "https://mdcdsa.org/2026/12/22/metro-dc-dsa-announces-spring-2027-endorsements/"}},
    {"state": "VA", "office": "lower", "district": "77", "name": "Shavonda Fernandez", "party": "Democratic", "step": "running", "holder": False, "who": "chair of the Richmond School Board",
     "source": {"publisher": "The Richmonder", "title": "Richmond School Board chair will run against DSA-backed incumbent in statehouse primary", "date": "2026-12-14", "url": "https://www.richmonder.org/richmond-school-board-chair-will-run-against-dsa-backed-incumbent-in-statehouse-primary/"}},
]
# What to say of somebody in a few words, where the page's own line is long or says more than what they do.
WHO = {
    "Rocky Adkins": "former adviser to the governor; ran in 2019", "Geary Cooney Jr.": "", "Damon Thayer": "former state Senate majority leader", "James Comer": "U.S. representative; ran in 2015",
    'Charles "Bruiser" Martin': "distiller", "Rick Hardin": "commonwealth’s attorney", "Savannah Maddox": "state representative; ran in 2023", "Thomas Massie": "outgoing U.S. representative", "Jacqueline Coleman": "lieutenant governor",
    "Dustin Granger": "financial adviser; Democratic nominee for treasurer in 2023", "Gary Crockett": "data scientist; ran for U.S. Senate in 2026", "Jamie Davis": "Democratic nominee for U.S. Senate in 2026", "John Fleming": "state treasurer",
    "Chuck Espy": "former mayor of Clarksdale and state representative", "Ivana Williams": "former highway patrol trooper", "Priscilla Williams-Till": "teacher; ran for U.S. Senate in 2026", "Robert Johnson III": "minority leader of the state House",
    "Andy Gipson": "state agriculture commissioner", "Delbert Hosemann": "lieutenant governor", "Larry McNair": "pastor and business owner", "Lynn Fitch": "attorney general", "Philip Gunn": "former speaker of the state House", "Shad White": "state auditor",
    "Edward Durr": "former state senator; ran for governor in 2025", "Anthony Ken Lee": "transportation engineer for the state", "Jeffrey E. Grant": "energy engineering executive", "Mike Pappas": "Bridgewater Township administrator and former U.S. representative",
    "Guy Citron": "entrepreneur; ran for the Assembly in 2025", "Quadir Selby": "former rapper; ran for the Assembly in 2021", "Stevenson Malloy": "historic commission member", "Catherine Payne": "mayor of Hillsborough Township",
    "Joe Hathaway": "Randolph councilmember; ran for Congress in 2026", "Tom Mastrangelo": "Morris County commissioner; ran in 2021 and 2023", "Quashinna Williams": "insurance agent and Army veteran", "Jason M. Corley": "athletic administrator for a school district",
}
PUBLISHERS = {"insidernj.com": "Insider NJ", "hudsoncountyview.com": "Hudson County View", "WTVA.com": "WTVA", "VPAP.org": "Virginia Public Access Project"}
REF = re.compile(r"<ref(?P<attrs>[^>/]*)>(?P<body>.*?)</ref>|<ref(?P<alone>[^>]*)/>", re.S)


def file_of(folder, title):
    return os.path.join(folder, title.replace(" ", "_") + ".json")


def fetch(folder):
    os.makedirs(folder, exist_ok=True)
    for _, _, title in PAGES:
        request = urllib.request.Request(API + urllib.parse.quote(title), headers={"User-Agent": "Mozilla/5.0 (research script)"})
        page = json.load(urllib.request.urlopen(request, timeout=60))["query"]["pages"][0]
        revision = page["revisions"][0]
        with open(file_of(folder, title), "w") as out:
            json.dump({"title": page["title"], "revision": revision["revid"], "at": revision["timestamp"], "text": revision["slots"]["main"]["content"]}, out)
        print(page["title"], revision["revid"], revision["timestamp"])


def name_of(attrs):
    found = re.search(r'name\s*=\s*"?([^"/>]+?)"?\s*$', attrs.strip()) or re.search(r'name\s*=\s*"([^"]+)"', attrs)
    return found.group(1).strip() if found else None


def plain(text):
    text = re.sub(r"\{\{\s*ushr\s*\|\s*(\w\w)\s*\|\s*(\w+)[^}]*\}\}", r"\1-\2", text, flags=re.I)
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"\[\[(?:[^\]|]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"''+.*?''+", "", text).replace("&#x20;", " ").replace("&nbsp;", " ")
    return re.sub(r"\s+", " ", text).strip(" ,")


def day(value):
    for form in ("%Y-%m-%d", "%B %d, %Y", "%b %d, %Y", "%d %B %Y", "%d %b %Y"):
        try:
            return datetime.datetime.strptime(value.strip(), form).date().isoformat()
        except ValueError:
            pass
    return ""


def source_of(body):
    fields = {key.strip().lower(): plain(value) if key.strip().lower() != "url" else value.strip() for key, value in re.findall(r"\|\s*([\w-]+)\s*=\s*((?:\[\[[^\]]*\]\]|[^|}])*)", body)}
    if not fields.get("url"):
        return None
    host = re.sub(r"^www\.", "", urllib.parse.urlparse(fields["url"]).netloc)
    if host == "njelecefilesearch.com":
        return {"publisher": "New Jersey Election Law Enforcement Commission", "title": "Candidate committee filing", "date": "", "url": fields["url"]}
    publisher = fields.get("work") or fields.get("website") or fields.get("publisher") or fields.get("newspaper") or host
    return {"publisher": PUBLISHERS.get(publisher, publisher), "title": fields.get("title", ""), "date": day(fields.get("date", "")), "url": fields["url"]}


def read(state, office, text):
    refs = {name_of(match["attrs"]): match["body"] for match in REF.finditer(text) if match["body"] and name_of(match["attrs"] or "")}
    district, party, step, out, declined = "" if office == "governor" else None, None, None, [], []
    for line in text.split("\n"):
        heading = re.match(r"^(=+)\s*(.*?)\s*\1\s*$", line)
        if heading:
            title = plain(heading[2]).lower()
            if len(heading[1]) == 2:
                found = re.match(r"district (\w+)$", title)
                district = found.group(1) if found and office != "governor" else "" if office == "governor" else None
                party = None
            if "democratic" in title or "republican" in title:
                party = "Democratic" if "democratic" in title else "Republican"
            elif title in ("independents", "independent"):
                party = "Independent"
            step = title if title in STEPS or title == "declined" else None
            continue
        if not line.startswith("*") or line.startswith("**") or district is None or party is None or step is None:
            continue
        cited = [refs.get(name_of(match["attrs"] or match["alone"] or "")) if not match["body"] else match["body"] for match in REF.finditer(line)]
        # One page writes "[[Name]]. incumbent" with a full stop.
        name, _, who = re.sub(r"\. (?=incumbent\b)", ", ", plain(REF.sub("", line.lstrip("* ")))).partition(",")
        name = re.sub(r"\s*\(.*?\)", "", name).strip()
        holder = office != "governor" and re.match(r"incumbent\b", who.strip()) is not None
        if step == "declined":
            if holder:
                declined.append((state, office, district, name))
            continue
        source = next((found for found in (source_of(body) for body in cited if body) if found), None)
        out.append({"state": state, "office": office, "district": district, "name": name, "party": party, "step": STEPS[step], "holder": holder, "who": "" if holder else WHO.get(name, re.sub(r"\s*\(\d{4}[–-](?:present|\d{4})\)", "", who).strip()), "source": source})
    return out, declined


def build(folder):
    rows, pages, declined = [], [], []
    for state, office, title in PAGES:
        page = json.load(open(file_of(folder, title)))
        found, gone = read(state, office, page["text"])
        pages.append({"state": state, "office": office, "title": page["title"], "at": page["at"][:10], "url": f"https://en.wikipedia.org/w/index.php?title={urllib.parse.quote(page['title'].replace(' ', '_'))}&oldid={page['revision']}"})
        rows += found
        declined += gone
        print(title, len(found), "people,", sum(not row["holder"] for row in found), "of them not the holder")
    for row in rows:
        # A line without a source of its own rests on the page.
        row["source"] = row["source"] or next({"publisher": "Wikipedia", "title": page["title"], "date": page["at"], "url": page["url"]} for page in pages if (page["state"], page["office"]) == (row["state"], row["office"]))
    # Somebody listed under two parties is one person.
    people = {}
    for row in rows:
        first = people.setdefault((row["state"], row["office"], row["district"], row["name"]), row)
        if first is not row:
            first["party"] = "Undecided"
    rows = list(people.values())
    known = {(row["state"], row["office"], row["district"], row["name"]) for row in rows}
    rows += [row for row in HAND if (row["state"], row["office"], row["district"], row["name"]) not in known]
    away = {(row["state"], row["chamber"], row["district"]) for row in json.load(open(DEPARTURES))["departures"]}
    for state, office, district, name in declined:
        if (state, office, district) not in away:
            print("not in announced-departures.json:", state, office, district, name)
    order = {"governor": 0, "upper": 1, "lower": 2}
    rows.sort(key=lambda row: (row["state"], order[row["office"]], int(row["district"] or 0), row["party"], not row["holder"], row["name"]))
    read_on = max(page["at"] for page in pages)
    with open(OUT, "w") as out:
        out.write('{\n"note": "People running or thinking of running for a seat on a 2027 ballot. Built by scripts/build-2027-candidates.py.",\n"read": ' + json.dumps(datetime.date.today().isoformat()) + ',\n"pages": [\n')
        out.write(",\n".join(json.dumps(page, ensure_ascii=False) for page in pages) + '\n],\n"candidates": [\n')
        out.write(",\n".join(json.dumps(row, ensure_ascii=False) for row in rows) + "\n]\n}\n")
    print(len(rows), "people; newest page revision", read_on)


if __name__ == "__main__":
    {"fetch": fetch, "build": build}[sys.argv[1]](sys.argv[2])
