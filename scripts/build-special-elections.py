#!/usr/bin/env python3
"""Special elections for Congress and state legislatures, from Wikipedia's running list.

  python3 -I scripts/build-special-elections.py          read Wikipedia, rewrite the data file
  python3 -I scripts/build-special-elections.py --check  say what would change, write nothing

Wikipedia's editors keep one table per state: who left, why, the election date
and who has said they are running, each with the news report it rests on. This
script turns those tables into src/rapid-acquisition/special-elections.json.

What was checked by hand (the filing deadline, the primary date, the state's own
page) is in special-elections-checked.json beside it, which this script never
writes. A race that disappears from Wikipedia is reported and dropped; a table
this script cannot read stops it.
"""
import datetime, html, json, os, re, sys, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src/rapid-acquisition/special-elections.json")
AGENT = {"User-Agent": "special-election-list/1.0 (generic client)"}
STATES = {"Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR", "California": "CA", "Colorado": "CO", "Connecticut": "CT", "Delaware": "DE", "District of Columbia": "DC", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI", "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA", "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME", "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI", "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO", "Montana": "MT", "Nebraska": "NE", "Nevada": "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT", "Virginia": "VA", "Washington": "WA", "West Virginia": "WV", "Wisconsin": "WI", "Wyoming": "WY"}
MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December"


def wikitext(title):
    query = urllib.parse.urlencode({"action": "parse", "page": title, "prop": "wikitext|revid", "format": "json", "formatversion": 2, "redirects": 1})
    request = urllib.request.Request("https://en.wikipedia.org/w/api.php?" + query, headers=AGENT)
    with urllib.request.urlopen(request, timeout=60) as reply:
        page = json.load(reply)
    if "parse" not in page:
        return None, None
    return page["parse"]["wikitext"], page["parse"]["revid"]


def fields(body):
    """The |name=value parts of one template, brackets inside values left alone."""
    out, depth, start = {}, 0, 0
    parts = []
    for i, char in enumerate(body):
        if body[i:i + 2] in ("[[", "{{"): depth += 1
        if body[i:i + 2] in ("]]", "}}"): depth -= 1
        if char == "|" and depth <= 0: parts.append(body[start:i]); start = i + 1
    parts.append(body[start:])
    for part in parts:
        if "=" in part:
            name, value = part.split("=", 1); out[name.strip().lower()] = value.strip()
    return out


def plain(text):
    text = re.sub(r"<!--.*?-->", "", text, flags=re.S)
    text = re.sub(r"<ref[^>/]*/>|<ref.*?</ref>", "", text, flags=re.S)
    for _ in range(3): text = re.sub(r"\{\{efn\|(?:[^{}]|\{\{[^{}]*\}\})*\}\}", "", text)
    text = re.sub(r"\{\{sortname\|([^|}]*)\|([^|}]*)[^}]*\}\}", r"\1 \2", text)
    text = re.sub(r"\{\{small\|([^{}]*)\}\}", r"\1", text)
    text = re.sub(r"\{\{[^{}]*\}\}", "", text)
    text = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", text)
    text = re.sub(r"\[https?://\S+ ([^\]]*)\]", r"\1", text)
    text = re.sub(r"<br\s*/?>", " ", text)
    text = re.sub(r"<[^>]+>", "", text).replace("'''", "").replace("''", "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def references(whole):
    """Named references, wherever on the page they are written out."""
    out = {}
    for match in re.finditer(r'<ref\s+name\s*=\s*"?([^">/]+?)"?\s*>(.*?)</ref>', whole, re.S):
        out[match[1].strip()] = match[2]
    return out


def source(text, named):
    """The first news report a cell cites: its title, publisher, date and address."""
    match = re.search(r'<ref(?:\s+name\s*=\s*"?([^">/]+?)"?\s*)?(/>|>(.*?)</ref>)', text, re.S)
    if not match: return None
    body = match[3] if match[3] else named.get((match[1] or "").strip(), "")
    found = re.search(r"\{\{\s*cite [a-z ]+\|(.*)\}\}", body, re.S | re.I)
    if not found: return None
    part = fields(found[1]); url = part.get("url", "")
    if not url.startswith("http"): return None
    return {"title": plain(part.get("title", "")), "publisher": plain(part.get("website") or part.get("work") or part.get("publisher") or urllib.parse.urlparse(url).netloc), "date": iso(part.get("date", "")), "url": url}


def iso(text):
    text = plain(text)
    if re.fullmatch(r"\d{4}-\d\d-\d\d", text): return text
    match = re.search(rf"({MONTHS}) (\d{{1,2}}), (\d{{4}})", text) or None
    if match: return datetime.datetime.strptime(match[0], "%B %d, %Y").date().isoformat()
    match = re.search(rf"(\d{{1,2}}) ({MONTHS}) (\d{{4}})", text)
    return datetime.datetime.strptime(match[0], "%d %B %Y").date().isoformat() if match else None


PARTY = {"dfl": "Democratic", "democratic": "Democratic", "minnesota democratic–farmer–labor party": "Democratic", "republican": "Republican", "independent": "Independent", "libertarian": "Libertarian", "green": "Green", "working families": "Working Families", "democratic–farmer–labor party": "Democratic"}


def candidates(cell):
    out = []
    for line in re.split(r"\n\s*\*", "\n" + cell)[1:]:
        line = re.sub(r"\{\{\s*(aye|nay|party stripe)[^}]*\}\}", "", line, flags=re.I)
        text = plain(line).strip("} ").strip()
        match = re.match(r"(.+?) \(([^()]+)\)", text)
        if not match: continue
        out.append({"name": match[1].strip(), "party": PARTY.get(match[2].strip().lower(), match[2].strip())})
    return out


def row(state, chamber, district, cells, named, whole):
    holder, party, first, results, runners = cells
    text = plain(results)
    when = re.search(rf"New member to be elected ({MONTHS}) (\d{{1,2}}), (\d{{4}})", text)
    why = re.split(r"\s*New member", text)[0].strip()
    note = "; ".join(plain(match) for match in re.findall(r"\{\{efn\|((?:[^{}]|\{\{[^{}]*\}\})*)\}\}", re.sub(r"<ref[^>/]*/>|<ref.*?</ref>", "", results, flags=re.S)))
    return {
        "state": state, "chamber": chamber, "district": district, "holder": plain(holder), "party": PARTY.get(plain(party).lower(), plain(party)),
        "why": why, "source": source(results, named), "date": iso(" ".join(when.groups()[:2]) + ", " + when[3]) if when else None,
        **({"settled": True} if re.search(r"(Republican|Democratic) (gain|hold)", text) else {}), **({"note": note} if note else {}),
        "candidates": candidates(runners),
    }


def legislature(whole):
    named, out = references(whole), []
    special = re.split(r"\n==\s*Special elections\s*==\n", whole)[-1].split("\n== Notes")[0]
    for part in re.split(r"\n===(?=[^=])", special)[1:]:
        name, body = part.split("===", 1); state = STATES[name.strip()]
        body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
        for chunk in re.split(r"\n\|-[^\n]*\n", body)[1:]:
            chunk = re.sub(r"\n\|\}\s*$", "", chunk.strip())
            heads = re.findall(r"^!\s*(.+)$", chunk, re.M)
            if len(heads) < 2 or "colspan" in heads[0] or "Chamber" in heads[0]: continue
            kind = plain(heads[0]); district = plain(re.sub(r"^nowrap\s*\|", "", heads[1]))
            cells, current = [], None
            for line in chunk.split("\n"):
                if line.startswith("!"): continue
                if line.startswith("|") and not line.startswith("|}"): cells.append(re.sub(r"^\|\s*", "", line)); continue
                if cells: cells[-1] += "\n" + line
            cells = [re.sub(r"^(nowrap|\{\{[Pp]arty shading/[^}]*\}\})\s*\|\s*", "", cell) for cell in cells]
            if len(cells) != 5: raise SystemExit(f"{name.strip()} {kind} {district}: read {len(cells)} cells, expected 5")
            chamber = "council" if "Council" in kind else "upper" if "Senate" in kind else "lower"
            out.append(row(state, chamber, "at-large" if district == "At-large" else district, cells, named, whole))
    return out


def congress(whole):
    named, out = references(whole), []
    table = whole.split("USCongressElectionTableHead", 1)[1].split("\n|}", 1)[0]
    for chunk in re.split(r"\n\|-[^\n]*\n", re.sub(r"<!--.*?-->", "", table, flags=re.S))[1:]:
        match = re.search(r"\{\{ushr\|([A-Z]{2})\|(\w+)", chunk)
        if not match: continue
        cells = []
        for line in chunk.split("\n"):
            if line.startswith("!"): continue
            if line.startswith("|") and not line.startswith("|}"): cells.append(re.sub(r"^\|\s*", "", line)); continue
            if cells: cells[-1] += "\n" + line
        cells = [re.sub(r"^(nowrap|\{\{[Pp]arty shading/[^}]*\}\})\s*\|\s*", "", cell) for cell in cells]
        if len(cells) != 5: raise SystemExit(f"U.S. House {match[1]}-{match[2]}: read {len(cells)} cells, expected 5")
        out.append(row(match[1], "congress", match[2], cells, named, whole))
    return out


def main():
    today = datetime.date.today(); year = today.year + (1 if today.month == 12 else 0)
    pages, rows = [], []
    for title, read in ((f"{year} United States House of Representatives elections" if year % 2 else None, congress), (f"{year} United States state legislative elections", legislature)):
        if title is None: continue
        text, revision = wikitext(title)
        if text is None: print("no page yet:", title); continue
        found = read(text); rows += found
        pages.append({"title": title, "url": f"https://en.wikipedia.org/w/index.php?oldid={revision}"}); print(len(found), "races on", title)
    if not rows: raise SystemExit("no races read; the page layout has probably changed")
    key = lambda r: (r["state"], r["chamber"], r["district"])
    before = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {"races": []}
    kept = {key(r): r for r in before["races"]}
    gone, new = [k for k in kept if k not in {key(r) for r in rows}], [key(r) for r in rows if key(r) not in kept]
    print("new:", new or "none"); print("no longer listed:", gone or "none")
    moved = [(key(r), kept[key(r)]["date"], r["date"]) for r in rows if key(r) in kept and kept[key(r)]["date"] != r["date"]]
    print("date changed:", moved or "none")
    if "--check" in sys.argv: return
    rows.sort(key=lambda r: (r["date"] or "9999", *key(r)))
    with open(OUT, "w", encoding="utf-8") as out:
        json.dump({"read": today.isoformat(), "pages": pages, "races": rows}, out, ensure_ascii=False, indent=1); out.write("\n")
    print("wrote", len(rows), "races")


main()
