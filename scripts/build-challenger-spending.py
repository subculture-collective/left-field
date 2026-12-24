#!/usr/bin/env python3
"""What the people who ran against a sitting House Democrat spent their money on before the primary.

    python3 -I scripts/build-challenger-spending.py fetch DIR   # download the public files (about 310 MB)
    python3 -I scripts/build-challenger-spending.py build DIR   # write src/rapid-acquisition/challenger-spending.json
    python3 -I scripts/build-challenger-spending.py words DIR   # print the largest descriptions sorted into each kind

DIR stays outside the repository: the FEC's files name every person and firm a campaign paid. Only totals leave
this script. Campaigns describe each payment in their own words, and KINDS sorts those words; the first match
counts. Run `words` after adding a year and read the list. Run build-house-primary-money.py first, because the
challengers and the day each primary's report closed come from house-primary-money.json.
"""
import collections
import datetime
import io
import json
import os
import re
import sys
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AGENT = {"User-Agent": "election-results-check/1.0 (generic client)"}
YEARS = (2018, 2020, 2022, 2024, 2026)
FILES = ("oppexp", "cm", "ccl")
# Suraj Patel's 2018 and Kina Collins's 2022 campaigns, which the FEC's lists do not tie to a candidate that year.
OTHER_COMMITTEES = {(2018, "H8NY12129"): "C00657965", (2022, "H0IL07167"): "C00781104"}
# A runoff is part of the same fight, so payments count up to its day. The build stops if one is missing here.
RUNOFFS = {(2022, "TX"): datetime.date(2022, 5, 24), (2026, "TX"): datetime.date(2026, 5, 26)}
LEAST = 50_000  # below this a few bills make the whole mix
# The report due before a primary closes 20 days before the vote.
CLOSES = datetime.timedelta(days=20)

POLL = r"\bPOLL(S|ING|STER)?\b(?!\s*(WORK|WATCH|OBSERV|STAND|BOOK|CHALL|GREET|STAFF|SITE|PLACE|LOCATION))|SURVEY|FOCUS GROUP"
KINDS = tuple((name, re.compile(words)) for name, words in (
    ("unclear", r"^\W*$|CREDIT CARD(:| PAY| PRINCI| BILL)|WIRE TRANSFER DEBIT|^(?!.*PAYROLL).*MEMO ITEM|^(?!PAYROLL).*SEE BELOW$|^REIMBURSEMENTS?\W*$|REFUND|LOAN|OFFSET"),
    ("raising", r"FUND ?-?RAIS|DONOR|DONATION.*(FEE|PLATFORM|PROCESS|WEBSITE)|ACT ?BLUE|(CREDIT|PAYMENT|CARD|CONTRIBUTION|MERCHANT).*(PROCESS|FEE)|MERCHANT|^PROCESSING|^SERVICE FEE|TRANSACTION FEE|LIST (RENT|ACQ|PURCH)|EMAIL ACQ|CALL TIME|FINANCE (CONS|DIR)|CONDUIT|SOLICITATION"),
    ("staff", r"PAYROLL|SALAR|WAGE|STIPEND|EMPLOYEE|HEALTH ?(CARE|INS)|BENEFIT|CAMPAIGN (MANAGE|MGR|MGMT|WORK|DIRECTOR|STAFF)|\bSTAFF\b(?!.*(TRAVEL|MEAL|LODG))|MANAGER|\bINTERNS?\b|WORKERS COMP|MEDICARE|CONTRACT LABOR|(POLITICAL|FIELD|DEPUTY) DIRECTOR|^TAXES$"),
    ("voters", r"TEXT|PHONE ?-?BANK|\bSMS\b|\bCALLS?\b|ROBO|DIALER|DIALING|PHONE CANVAS|LIVE CALL|CANVAS|\bFIELD\b|PETITION|SIGNATURE|GOTV|CALLING|PEITION|SOUND TRUCK|VOTER ACCESS NETWORK|DOOR ?-?(KNOCK|TO)|(?<!DIGITAL )VOTER (CONTACT|IDENTIF|FILE|DATA|LIST|OUTREACH)|\bVAN\b|VOTE ?BUILDER|NGP|(?<!DIGITAL )OUTREACH|ORGANIZ|MOBILIZ|ELECTION DAY|E-?DAY|GRASSROOT"),
    ("ads", r"MEDIA|A?D?VERTI[SZ]|AVERTIS|\bADS?\b|\bTV\b|TELEVISION|RADIO|FACEBOOK|GOOGLE|BROADCAST|COMMERCIAL|VIDEO?|DIGITAL|BILLBOARD|CREATIVE|FILMING"),
    ("knowing", POLL + r"|RESEARCH|TRACKING"),
    ("mail", r"(?<![EG])(?<![EG]-)MAIL(?!CHIMP)|POSTAGE|PRINT|LITERATURE|FLYER|PALM ?CARD|POST ?CARD|POSTER|\bYARD\b|\bSIGN(S|AGE)?\b|\bLAWN\b|BROCHURE|BANNER|DOOR ?HANG|STICKER|STAMPS|CAMPAIGN MATERIAL|PARAPHERN"),
    ("ads", r"PRODUCTION|WEB|ONLINE|INTERNET|GRAPHIC|DESIGN|PHOTO|MARKETING|COMMUNICATION|\bPRESS\b|\bPR\b|PUBLIC RELATIONS|INSTAGRAM|\bBUYS?\b|BRANDING|E-?MAIL"),
    ("running", r"LEGAL|COMPLIANCE|ACCOUNT|TREASUR|BOOKKEEP|ATTORNEY|LAWYER|FILL?ING FEE|QUALIF|BALLOT|\bFEC\b|REPORTING|SOFTWARE|DATABASE|DATA MANAGE|BANK (FEE|CHARGE|SERVICE)|DEPT OF STATE"),
    ("advice", r"CONSUL|CONSUT|STRATEG|ADVIS|CAMPAIGN (SERVICES|SOLUTIONS)|POLITICAL SERVICES|MANAGEMENT|RETAINER"),
    ("running", r"RENT|OFFICE|TRAVEL|LODG|HOTEL|\bAIR|MILEAGE|MEAL|FOOD|CATER|EVENT|SUPPL|UTILIT|PHONE|SUBSCRI|PARKING|\bGAS\b|UBER|LYFT|TRANSPORT|INSURANCE|EQUIP|FURNI|COMPUTER|VENUE|REIMB|BEVERAGE|TICKET|MEMBERSHIP|SHIPP|DUES|MERCH|SHIRT|APPAREL|HOST|TECH|TRAIN|FUEL|\bCAR\b|TOLL|ADMINISTRATIVE|SECURITY|\bTAX"),
))
SOUGHT = {"polls": re.compile(POLL), "research": re.compile(r"^(?!.*(" + POLL + r"|DONOR)).*RESEARCH")}


def kind_of(purpose):
    return next((name for name, words in KINDS if words.search(purpose)), "unclear")


def rows(folder, kind, year):
    with zipfile.ZipFile(f"{folder}/{kind}{year % 100}.zip") as archive:
        for line in io.TextIOWrapper(archive.open(archive.namelist()[0]), "utf-8", errors="replace"):
            yield line.rstrip("\r\n").split("|")


def stage_fetch(folder):
    os.makedirs(folder, exist_ok=True)
    for year in YEARS:
        for kind in FILES:
            name = f"{kind}{year % 100}.zip"
            if os.path.exists(f"{folder}/{name}"):
                continue
            with urllib.request.urlopen(urllib.request.Request(f"https://www.fec.gov/files/bulk-downloads/{year}/{name}", headers=AGENT), timeout=600) as answer:
                data = answer.read()
            with open(f"{folder}/{name}", "wb") as out:
                out.write(data)
            print(name, len(data), flush=True)


def challengers():
    """(year, person) -> their FEC numbers that year and primary day, for everyone with a dated report in their primary or state."""
    with open(f"{ROOT}/src/rapid-acquisition/house-primary-money.json", encoding="utf-8") as file:
        contests = json.load(file)["contests"]
    closes = collections.defaultdict(collections.Counter)
    for contest in contests:
        for one in contest["candidates"]:
            if one.get("through"):
                closes[contest["year"], contest["state"]][one["through"]] += 1
                closes[contest["year"], contest["state"], contest["district"]][one["through"]] += 1
    found, undated = {}, []
    for contest in contests:
        year, state, district = contest["year"], contest["state"], contest["district"]
        days = closes.get((year, state, district)) or closes.get((year, state))
        day = days and datetime.date.fromisoformat(days.most_common(1)[0][0]) + CLOSES
        if any("runoff" in one for one in contest["candidates"]):
            day = RUNOFFS[year, state]
        for one in contest["candidates"]:
            if one.get("holder"):
                continue
            if day:
                found[year, one["person"]] = one.get("ids", [one["person"]]), day
            elif one.get("raised", 0) >= LEAST:
                undated.append(f"{one['name']} {state}-{district} {year}")
    return found, undated


def payments(folder):
    """(year, person, last day), and each payment they made by then as (dollars, purpose)."""
    people, undated = challengers()
    if undated:
        print("no day for the primary, left out:", "; ".join(undated))
    for year in YEARS:
        wanted, owner = {number: person for (when, person), (numbers, _) in people.items() if when == year for number in numbers}, {}
        for row in rows(folder, "cm", year):
            if row[8] in ("P", "A") and row[14] in wanted:
                owner[row[0]] = wanted[row[14]]
        for row in rows(folder, "ccl", year):
            if row[5] in ("P", "A") and row[0] in wanted:
                owner[row[3]] = wanted[row[0]]
        owner |= {committee: person for (when, person), committee in OTHER_COMMITTEES.items() if when == year and (year, person) in people}
        mine = [row for row in rows(folder, "oppexp", year) if row[0] in owner]
        # The file keeps every version of a report; the newest one counts.
        newest = {}
        for row in mine:
            report = tuple(row[at] for at in (0, 2, 3))
            newest[report] = max(newest.get(report, 0), int(row[22] or 0))
        paid = collections.defaultdict(list)
        for row in mine:
            if row[18] == "X" or int(row[22] or 0) != newest[tuple(row[at] for at in (0, 2, 3))]:
                continue  # "X" marks a line that only explains another one
            person = owner[row[0]]
            try:
                day = datetime.datetime.strptime(row[12], "%m/%d/%Y").date()
            except ValueError:
                continue
            if day <= people[year, person][1]:
                paid[person].append((float(row[13] or 0), row[15].upper().strip()))
        for person, bills in sorted(paid.items()):
            yield year, person, people[year, person][1], bills


def stage_build(folder):
    campaigns = []
    for year, person, last, bills in payments(folder):
        total = sum(dollars for dollars, _ in bills)
        if total < LEAST:
            continue
        kinds = collections.Counter()
        for dollars, purpose in bills:
            kinds[kind_of(purpose)] += dollars
        bought = {name: round(sum(dollars for dollars, purpose in bills if words.search(purpose))) for name, words in SOUGHT.items()}
        campaigns.append({"year": year, "person": person, "to": last.isoformat(), "total": round(total), "kinds": {name: round(value) for name, value in sorted(kinds.items()) if round(value)}, **{name: value for name, value in bought.items() if value > 0}})
    with open(f"{ROOT}/src/rapid-acquisition/challenger-spending.json", "w", encoding="utf-8") as out:
        about = "Payments over $200 that challengers to sitting House Democrats reported to the FEC, up to the primary, sorted by the campaign's own description of each. Campaigns that paid out under $50,000 are left out."
        out.write("{\n" + f'  "about": {json.dumps(about)},\n  "readOn": "{datetime.date.today().isoformat()}",\n  "campaigns": [\n' + ",\n".join("    " + json.dumps(one) for one in campaigns) + "\n  ]\n}\n")
    total = sum(one["total"] for one in campaigns)
    print(len(campaigns), "campaigns,", f"${total:,}")
    for name in dict(KINDS):
        print(f"  {name}: {100 * sum(one['kinds'].get(name, 0) for one in campaigns) / total:.1f}%")


def stage_words(folder):
    seen = collections.defaultdict(collections.Counter)
    for *_, bills in payments(folder):
        for dollars, purpose in bills:
            seen[kind_of(purpose)][purpose] += dollars
    for name, words in seen.items():
        print(f"\n{name}: " + "; ".join(f"{purpose or '(blank)'} {dollars:,.0f}" for purpose, dollars in words.most_common(60)))


if __name__ == "__main__":
    {"fetch": stage_fetch, "build": stage_build, "words": stage_words}[sys.argv[1]](sys.argv[2].rstrip("/"))
