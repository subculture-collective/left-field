#!/usr/bin/env python3
"""Which state legislative districts changed between the 2022, 2024 and 2026 elections, counted in people.

    python3 -I scripts/build-district-line-changes.py CACHE   # write src/rapid-acquisition/district-line-changes.json

CACHE is a folder outside the repository. The Census Bureau's lists of blocks in each district and its 2020 count of
people by block are downloaded there when missing (3 GB). A district's change is the larger of two shares: its people
who were in another district before, and the people it had before who are now in another one.
"""
import collections
import io
import json
import os
import sys
import time
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "src", "rapid-acquisition", "district-line-changes.json")
DECENNIAL = "https://www2.census.gov/programs-surveys/decennial"
LINES = f"{DECENNIAL}/rdo/mapping-files"
FILES = {
    2022: {"lower": f"{LINES}/2023/2022-state-legislative-bef/sldl_2022.zip", "upper": f"{LINES}/2023/2022-state-legislative-bef/sldu_2022.zip"},
    2024: {"lower": f"{LINES}/2025/2024-state-legislative-bef/sldl24.zip", "upper": f"{LINES}/2025/2024-state-legislative-bef/sldu24.zip"},
    2026: {"lower": f"{LINES}/2027/2026-state-legislative-bef/sldl26.zip", "upper": f"{LINES}/2027/2026-state-legislative-bef/sldu26.zip"},
}
STATES = """01 AL Alabama|02 AK Alaska|04 AZ Arizona|05 AR Arkansas|06 CA California|08 CO Colorado|09 CT Connecticut|10 DE Delaware|12 FL Florida|13 GA Georgia|15 HI Hawaii|16 ID Idaho
17 IL Illinois|18 IN Indiana|19 IA Iowa|20 KS Kansas|21 KY Kentucky|22 LA Louisiana|23 ME Maine|24 MD Maryland|25 MA Massachusetts|26 MI Michigan|27 MN Minnesota|28 MS Mississippi|29 MO Missouri|30 MT Montana
31 NE Nebraska|32 NV Nevada|33 NH New_Hampshire|34 NJ New_Jersey|35 NM New_Mexico|36 NY New_York|37 NC North_Carolina|38 ND North_Dakota|39 OH Ohio|40 OK Oklahoma|41 OR Oregon|42 PA Pennsylvania|44 RI Rhode_Island
45 SC South_Carolina|46 SD South_Dakota|47 TN Tennessee|48 TX Texas|49 UT Utah|50 VT Vermont|51 VA Virginia|53 WA Washington|54 WV West_Virginia|55 WI Wisconsin|56 WY Wyoming"""
# Smaller moves than this are a few houses, or a corrected line.
LISTED = 0.005


def opened(url, cache):
    path = os.path.join(cache, os.path.basename(url))
    for attempt in range(4):
        if os.path.exists(path):
            return zipfile.ZipFile(path)
        try:
            request = urllib.request.Request(url, headers={"User-Agent": "census-block-reader"})
            with urllib.request.urlopen(request, timeout=600) as answer, open(path + ".part", "wb") as out:
                while chunk := answer.read(1 << 20):
                    out.write(chunk)
            os.rename(path + ".part", path)
        except OSError:
            time.sleep(10 * (attempt + 1))
    raise SystemExit(f"could not download {url}")


def districts(url, cache):
    """Block to district, by state. The national file is used where there is one, and each state's own in 2022."""
    out, archive = collections.defaultdict(dict), opened(url, cache)
    national = [name for name in archive.namelist() if name.startswith("National")]
    for name in national or archive.namelist():
        with archive.open(name) as member:
            for index, line in enumerate(io.TextIOWrapper(member, "latin1")):
                cells = line.strip().split(",")
                if index:
                    out[cells[0][:2]][cells[0]] = cells[-1]
    return out


def people(state, code, cache):
    archive = opened(f"{DECENNIAL}/2020/data/01-Redistricting_File--PL_94-171/{state}/{code.lower()}2020.pl.zip", cache)
    out = {}
    with archive.open(next(name for name in archive.namelist() if "geo2020" in name)) as member:
        for line in io.TextIOWrapper(member, "latin1"):
            cells = line.split("|")
            if cells[2] == "750" and cells[90] != "0":
                out[cells[9]] = int(cells[90])
    return out


def main(cache):
    lines = {year: {chamber: districts(url, cache) for chamber, url in files.items()} for year, files in FILES.items()}
    changes = {"2022-2024": {}, "2024-2026": {}}
    for fips, code, state in (one.split() for one in STATES.replace("\n", "|").split("|")):
        blocks = people(state, code, cache)
        for before, after in ((2022, 2024), (2024, 2026)):
            for chamber in ("lower", "upper"):
                old, new = lines[before][chamber].get(fips, {}), lines[after][chamber].get(fips, {})
                if code == "NE" and chamber == "lower":
                    continue
                if not old or not new:
                    raise SystemExit(f"no lines for {code} {chamber} {before}-{after}")
                was, now, both = collections.Counter(), collections.Counter(), collections.Counter()
                for block, count in blocks.items():
                    was[old.get(block)] += count
                    now[new.get(block)] += count
                    if old.get(block) == new.get(block):
                        both[new.get(block)] += count
                moved = {name.lstrip("0").lower(): round(1 - min(both[name] / count, both[name] / max(was[name], 1)), 3) for name, count in now.items()}
                listed = {name: share for name, share in sorted(moved.items(), key=lambda item: (len(item[0]), item[0])) if share >= LISTED}
                if listed:
                    changes[f"{before}-{after}"][f"{code}|{chamber}"] = listed
                    print(code, chamber, f"{before}-{after}", len(listed), "of", len(now))
    with open(OUT, "w", encoding="utf-8") as out:
        out.write(json.dumps({
            "note": "State legislative districts whose lines changed between two elections: the share of people who moved in or out, from 0.005. Built by scripts/build-district-line-changes.py from the Census Bureau's block files and the 2020 count.",
            "sources": [*(url for files in FILES.values() for url in files.values()), f"{DECENNIAL}/2020/data/01-Redistricting_File--PL_94-171/"],
            "changes": changes,
        }, indent=1).replace("\n    ", " ").replace("\n   }", " }") + "\n")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
