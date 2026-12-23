#!/usr/bin/env python3
"""Which state legislators' term limits run out, and the first election they are barred from.

  python3 -I scripts/build-open-seats.py fetch <folder>
  npx tsx scripts/list-seat-holders.ts <folder>/holders.json
  python3 -I scripts/build-open-seats.py build <folder>

`fetch` keeps each chamber's member table from Wikipedia and the lists eight
chambers publish themselves. `build` matches both to the holders Left Field has
and writes src/rapid-acquisition/open-seats.json: one line for each holder whose
limit falls between 2027 and 2030. It prints every holder it could not match and
where the state's own list and the worked-out year disagree.

A year is worked out from the year the holder was first elected to their current
run, by the rule RULES gives. Arkansas, California and Ohio use the year
Wikipedia lists, which already counts time in the other chamber and mid-term
arrivals. EXCEPTIONS are cases read by hand.
"""
import collections, html, json, os, re, subprocess, sys, time, unicodedata, urllib.parse, urllib.request
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "src/rapid-acquisition/open-seats.json")
AGENT = {"User-Agent": "Mozilla/5.0 (term-limit list; generic client)"}
READ = "2026-12-23"
PAGES = {
    "AR": ("Arkansas House of Representatives", "Arkansas Senate"), "AZ": ("Arizona House of Representatives", "Arizona Senate"),
    "CA": ("California State Assembly", "California State Senate"), "CO": ("Colorado House of Representatives", "Colorado Senate"),
    "FL": ("Florida House of Representatives", "Florida Senate"), "LA": ("Louisiana House of Representatives", "Louisiana State Senate"),
    "ME": ("Maine House of Representatives", "Maine Senate"), "MI": (None, "Michigan Senate"), "MO": ("Missouri House of Representatives", "Missouri Senate"),
    "MT": ("Montana House of Representatives", "Montana Senate"), "ND": ("North Dakota House of Representatives", "North Dakota Senate"),
    "NE": (None, "Nebraska Legislature"), "NV": ("Nevada Assembly", "Nevada Senate"), "OH": ("Ohio House of Representatives", "Ohio Senate"),
    "OK": ("Oklahoma House of Representatives", "Oklahoma Senate"), "SD": ("South Dakota House of Representatives", "South Dakota Senate"),
}
# The chambers that publish their own list of whose time runs out when.
LISTS = {
    "CO-H": "https://content.leg.colorado.gov/sites/default/files/2026-house-term-limits-updated-0204-accessible.pdf",
    "CO-S": "https://content.leg.colorado.gov/sites/default/files/2026-senate-term-limits-updated-0326-accessible.pdf",
    "FL-H": "https://www.flhouse.gov/FileStores/Web/HouseContent/Approved/Public%20Guide/Uploads/Documents/TermLimits.pdf",
    "LA-H": "https://www.house.louisiana.gov/H_Reps/H_Reps_Term2028",
    "LA-S": "https://senate.la.gov/Senators_ByTermLimits",
    "ME-H": "https://legislature.maine.gov/house/house/MemberProfiles/WillTermOut",
    "MO-S": "https://senate.mo.gov/Senators/TermLimits",
    "SD": "https://mylrc.sdlegislature.gov/api/Documents/72128.pdf",
}
# What the law says, and where it says it.
RULES = {
    "AR": ("16 years in the legislature for members first elected before 2021, and 12 in a row for everyone since", "https://www.sos.arkansas.gov/uploads/elections/Issue_2_for_Website.pdf"),
    "AZ": ("four two-year terms in a row in each chamber, counting any part of a term", "https://www.azleg.gov/const/4/21.p2.htm"),
    "CA": ("12 years in the legislature in a lifetime", "https://clerk.assembly.ca.gov/sites/clerk.assembly.ca.gov/files/ARTICLE_IV_Session_2017-18.pdf"),
    "CO": ("eight years in a row in each chamber", LISTS["CO-H"]),
    "FL": ("eight years in a row in each chamber", LISTS["FL-H"]),
    "LA": ("three four-year terms in a row in each chamber, counting more than half a term as one", LISTS["LA-S"]),
    "ME": ("four two-year terms in a row in each chamber", "https://legislature.maine.gov/statutes/21-A/title21-Asec553.html"),
    "MI": ("12 years in the legislature in a lifetime", "https://www.legislature.mi.gov/Laws/MCL?objectName=mcl-Article-IV-54"),
    "MO": ("eight years in each chamber in a lifetime", "https://www.sos.mo.gov/cmsimages/bluebook/2025-2026/4_Legislative.pdf"),
    "MT": ("eight years in any 16 in each chamber", "https://archive.legmt.gov/bills/mca/title_0000/article_0040/part_0010/section_0080/0000-0040-0010-0080.html"),
    "ND": ("eight years in each chamber, counted from January 2023", "https://ndlegis.gov/constit/a15.pdf"),
    "NE": ("two four-year terms in a row, counting more than half a term as one", "https://nebraskalegislature.gov/laws/articles.php?article=III-12"),
    "NV": ("12 years in each chamber in a lifetime", "https://www.leg.state.nv.us/const/nvconst.html"),
    "OH": ("eight years in a row in each chamber", "https://codes.ohio.gov/ohio-constitution/section-2.2"),
    "OK": ("12 years in the legislature in a lifetime, not counting the rest of someone else's term", "https://oklegal.onenet.net/okcon/V-17A.html"),
    "SD": ("four two-year terms in a row in each chamber", LISTS["SD"]),
}
NOTES = {
    "ND": "The limit does not say whether someone may run for a term they could not finish. The legislature's own lawyers have read it as barring that, and this page follows them; a court could disagree.",
    "MT": "Counted from the year each member's current run began, so someone who also served earlier could be out sooner.",
    "OK": "Time a senator served in the House earlier can bring the limit forward, and this list does not catch that.",
    "MI": "Only senators in office since January 2019 are listed. Time in the House counts too, so others may be out by 2030.",
}
EXCEPTIONS = {
    # Appointed in mid-2022 to terms ending January 2025: more than half a term, so it counts as the first of two.
    ("NE-S", "Robert Dover"): 2028, ("NE-S", "Kathleen Kauth"): 2028,
    # Served before Oklahoma's limit or with a gap this page cannot count.
    ("OK-H", "Danny Williams"): None, ("OK-H", "Ken Luttrell"): None,
}

fold = lambda text: "".join(char for char in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(char))
def words(name):
    clean = re.sub(r"['’.]", "", re.sub(r"\(.*?\)|\".*?\"|“.*?”", "", fold(name)))
    return [word for word in re.findall(r"[a-z]+", clean) if word not in {"jr", "sr", "ii", "iii", "iv", "v"}]
def year_in(text):
    match = re.search(r"(19|20)\d\d", text or ""); return int(match[0]) if match else None


class Tables(HTMLParser):
    """Every table on a page as rows of text, with cells that span rows or columns repeated."""
    def __init__(self):
        super().__init__(); self.done, self.open, self.cell, self.skip = [], [], None, 0
    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag in ("style", "script", "sup"): self.skip += 1
        if tag == "table": self.open.append([])
        elif tag == "tr" and self.open: self.open[-1].append([])
        elif tag in ("td", "th") and self.open and self.open[-1]:
            span = lambda name: int(re.sub(r"\D", "", attrs.get(name, "1")) or 1)
            self.cell = [span("rowspan"), span("colspan"), ""]; self.open[-1][-1].append(self.cell)
        elif tag == "br" and self.cell: self.cell[2] += " "
    def handle_endtag(self, tag):
        if tag in ("style", "script", "sup"): self.skip = max(0, self.skip - 1)
        if tag == "table" and self.open: self.done.append(self.grid(self.open.pop())); self.cell = None
        elif tag in ("td", "th"): self.cell = None
    def handle_data(self, data):
        if self.cell is not None and not self.skip: self.cell[2] += data
    @staticmethod
    def grid(rows):
        out, carry = [], {}
        for row in rows:
            line, column, cells = [], 0, iter(row)
            while True:
                if column in carry and carry[column][0] > 0: line.append(carry[column][1]); carry[column][0] -= 1; column += 1; continue
                cell = next(cells, None)
                if cell is None: break
                text = re.sub(r"\s+", " ", cell[2]).strip()
                for _ in range(cell[1]):
                    line.append(text)
                    if cell[0] > 1: carry[column] = [cell[0] - 1, text]
                    column += 1
            out.append(line)
        return out


def fetch(folder):
    os.makedirs(folder + "/wiki", exist_ok=True); os.makedirs(folder + "/official", exist_ok=True)
    get = lambda url: urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=60).read()
    for state, titles in PAGES.items():
        for chamber, title in zip("HS", titles):
            if title is None: continue
            page = json.loads(get("https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "parse", "page": title, "prop": "text|revid", "format": "json", "formatversion": 2, "redirects": 1})))["parse"]
            with open(f"{folder}/wiki/{state}-{chamber}.json", "w") as out: json.dump({"title": page["title"], "rev": page["revid"], "html": page["text"]}, out)
            time.sleep(1.5)
    for key, url in LISTS.items():
        pdf = url.lower().endswith(".pdf"); target = f"{folder}/official/{key.lower()}.{'pdf' if pdf else 'html'}"
        with open(target, "wb") as out: out.write(get(url))
        if pdf: subprocess.run(["pdftotext", "-layout", target, target[:-3] + "txt"], check=True)


def official(folder):
    """What each state's own list gives: chamber, then (district or None, folded surname) to the first barred year."""
    read = lambda name: open(f"{folder}/official/{name}", encoding="utf-8", errors="replace").read()
    def lines(name):
        text = re.sub(r"<(script|style).*?</\1>", "", read(name), flags=re.S)
        return [line.strip() for line in html.unescape(re.sub(r"<[^>]+>", "\n", text)).split("\n") if line.strip()]
    surname = lambda name: " ".join(words(name.split(",")[0])); out = collections.defaultdict(dict)
    for key in ("CO-H", "CO-S"):
        for match in re.finditer(r"^([A-Z][^\n]*?,[^\n]*?)\s{2,}(\d+)\s.*?(20\d\d)\s*$", read(key.lower() + ".txt"), re.M): out[key][match[2], surname(match[1])] = int(match[3])
    # Florida prints the last year someone may still run.
    for match in re.finditer(r"^\s*(.+?)\*?\s{2,}[RD]\s+(\d+)\s+(\S.*?)\s+(20\d\d)\s*$", read("fl-h.txt"), re.M): out["FL-H"][match[2], surname(match[1])] = int(match[4]) + 2
    page = lines("me-h.html")
    for at, line in enumerate(page[:-2]):
        if line.isdigit() and page[at + 1] == "State Representative": out["ME-H"][line, surname(page[at + 2])] = 2028
    page, seat = lines("mo-s.html"), None
    for at, line in enumerate(page[:-2]):
        match = re.match(r"District (\d+)$", line)
        if match and page[at + 1] == "Senator": seat = (match[1], words(page[at + 2])[-1])
        if line == "Ineligible for Reelection" and seat: out["MO-S"][seat] = int(page[at + 1])
    page = lines("la-s.html")
    for at, line in enumerate(page[:-3]):
        if line == "Year Elected:" and page[at + 2] == "Final Term": out["LA-S"][None, surname(page[at - 1])] = int(page[at + 3][-4:]) - 1
    page = lines("la-h.html")
    for at, line in enumerate(page[1:-1], 1):
        if line == "District" and page[at + 1].isdigit(): out["LA-H"][page[at + 1], surname(page[at - 1])] = 2027
    # South Dakota lists its members by term: those in their third can run once more, in 2026.
    parts = re.split(r"\n\s+(\d)(?:th|rd|nd|st) Term\n", read("sd.txt"))
    for term, body in zip(parts[1::2], parts[2::2]): out["SD"][term] = fold(body)
    return out


def tables(folder, key):
    page = json.load(open(f"{folder}/wiki/{key}.json")); parser = Tables(); parser.feed(page["html"])
    table = max((t for t in parser.done if len(t) >= 20 and t[0][0] == "District" and len(t[0]) >= 5), key=len); head = table[0]
    at = lambda names: next((i for i, name in enumerate(head) if name.lower().replace("-", " ") in names), None)
    name = max(i for i, title in enumerate(head) if title in ("Name", "Member", "Representative", "State Representative"))
    start, limit = at(("start", "first elected", "first election")), at(("term limited", "eligible for reelection")); district = None
    for row in table[1:]:
        if len(row) <= max(3, name): continue
        district = next((cell for cell in row[:2] if re.search(r"\d", cell)), district)
        yield (re.sub(r"(st|nd|rd|th)?( district)?$", "", district.strip().lower()).lstrip("0"), row[name], row[start] if start is not None and start < len(row) else None, row[limit] if limit is not None and limit < len(row) else None)


def barred(key, district, holder, start, limit, lists):
    """(first election year this holder may not run in, whether the state's own list says so)."""
    state, chamber = key.split("-"); year = year_in(start)
    if (key, holder) in EXCEPTIONS: return EXCEPTIONS[key, holder], False
    if key in lists:
        for (number, surname), out in lists[key].items():
            if (number is None or number == district) and set(surname.split()) & set(words(holder)): return out, True
        if key in ("ME-H", "LA-H"): return None, True
    if state == "SD":
        for term, body in lists["SD"].items():
            if fold(holder) in body: return 2036 - 2 * int(term) - 2, True
    if state in ("AR", "CA", "OH", "ME"): return year_in(limit), False
    if state == "MO": return (year_in(limit) - 1 if year_in(limit) else None), False
    if year is None: return None, False
    elected = year if year % 2 == 0 else year - 1 if state in ("AZ", "CO", "SD", "NE") else year + 1
    if state in ("AZ", "CO", "SD", "NE", "FL", "MT"): return elected + 8, False
    if state in ("NV", "OK"): return elected + 12, False
    if state == "LA": return (2027 if year <= 2017 else 2031), False
    if state == "ND": return (None if year > 2022 else 2028 if int(re.sub(r"\D", "", district)) % 2 == 0 else 2030), False
    if state == "MI": return (2030 if year <= 2019 else None), False
    return None, False


def build(folder):
    lists, seats = official(folder), collections.defaultdict(list)
    for seat in json.load(open(folder + "/holders.json")):
        match = re.match(r"seat_state_([a-z]{2})_(lower|upper|unicameral)_(.+)_(\d+)$", seat["id"])
        if match: seats[f"{match[1].upper()}-{'H' if match[2] == 'lower' else 'S'}", match[3].lstrip("0").lower()].append(seat)
    out, revisions, listed = [], {}, collections.Counter()
    for file in sorted(os.listdir(folder + "/wiki")):
        key = file[:-5]
        if PAGES.get(key[:2], (None, None))["HS".index(key[3])] is None: continue
        page = json.load(open(f"{folder}/wiki/{file}")); revisions[key] = page["rev"]; found, missed, agree, differ = 0, [], 0, []
        for district, name, start, limit in tables(folder, key):
            who = words(name)
            if not who or "vacant" in who: continue
            near = [seat for seat in seats.get((key, district), []) if words(seat["holder"]) and (who[-1] in words(seat["holder"]) or words(seat["holder"])[-1] in who)]
            if len(near) > 1: near = [seat for seat in near if words(seat["holder"])[0] == who[0]] or near
            if len(near) != 1: missed.append(f"{district} {name}"); continue
            found += 1; seat = near[0]; first, own = barred(key, district, seat["holder"], start, limit, lists)
            if own and key[:2] in ("CO", "FL", "SD", "LA") and first:
                worked = barred(key, district, seat["holder"], start, limit, {"SD": {}})[0]
                if worked == first: agree += 1
                else: differ.append(f"{seat['holder']} {first} not {worked}")
            if first is None or seat["next"] is None: continue
            # Won in November 2026 although a list had them barred: an exempt part of a term came first, and this term is the last.
            if first <= 2026 and seat["outcome"] == "incumbent_won": first = seat["next"]
            # Barred from a 2026 election their seat held: they leave in January 2027.
            if first <= 2026 and seat["outcome"] != "not_up_in_2026": continue
            if first <= 2026: first = seat["next"]
            if first > 2030: continue
            # Missouri, Nebraska and South Dakota print the January a term began; the election was the year before.
            since = year_in(start); since = since - 1 if since and since % 2 and key[:2] in ("MO", "NE", "SD") else since
            out.append([seat["id"], seat["person"], since, first, "list" if own else "worked"]); listed[key, first] += 1
        print(f"{key}: {found} matched, {len(missed)} not {missed[:4]}" + (f"; list and rule agree on {agree}, differ on {differ[:6]}" if agree or differ else ""))
    out.sort(key=lambda row: row[0])
    with open(OUT, "w", encoding="utf-8") as file:
        file.write('{\n"read": ' + json.dumps(READ) + ',\n"states": ' + json.dumps({state: {"rule": rule, "url": url, **({"note": NOTES[state]} if state in NOTES else {}), "lists": {key: LISTS[key] for key in LISTS if key[:2] == state}, "pages": {key: f"https://en.wikipedia.org/w/index.php?oldid={rev}" for key, rev in revisions.items() if key[:2] == state}} for state, (rule, url) in RULES.items()}, ensure_ascii=False, indent=1) + ',\n"holders": [\n' + ",\n".join(json.dumps(row, ensure_ascii=False) for row in out) + "\n]\n}\n")
    print(len(out), "holders;", dict(collections.Counter(row[3] for row in out)))


if __name__ == "__main__":
    {"fetch": fetch, "build": build}[sys.argv[1]](sys.argv[2])
