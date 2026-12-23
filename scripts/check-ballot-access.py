#!/usr/bin/env python3
"""Read every page the ballot access rules cite again and say which quoted words are no longer there.

    python3 -I scripts/check-ballot-access.py DIR [STATE ...]

A rule in src/rapid-acquisition/ballot-access.json was written by hand from these words. When they are gone, open the
page, read what replaced them and correct the rule. Pages are kept in DIR, so delete it to read them afresh. A page that
cannot be read is listed too: some offices refuse automated reading now and then. Needs curl and pdftotext.
"""
import concurrent.futures
import hashlib
import html
import json
import os
import re
import subprocess
import sys
import unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILE = os.path.join(ROOT, "src", "rapid-acquisition", "ballot-access.json")
AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0 Safari/537.36"


def read(folder, url):
    """The page's text, from DIR or the web."""
    address = url.split("#")[0]
    name = os.path.join(folder, hashlib.sha256(address.encode()).hexdigest()[:20])
    if not os.path.exists(name):
        done = subprocess.run(["curl", "-sSL", "--compressed", "-m", "90", "-A", AGENT, "-o", name + ".part", "-w", "%{http_code}", "--", address], capture_output=True, text=True)
        if not done.stdout.endswith("200") or not os.path.exists(name + ".part"):
            raise OSError(f"HTTP {done.stdout[-3:]}")
        os.replace(name + ".part", name)
    with open(name, "rb") as source:
        raw = source.read()
    if raw.startswith(b"%PDF"):
        # Columns and tables read differently with and without the layout, so both are searched.
        return "\n".join(subprocess.run(["pdftotext", *how, name, "-"], capture_output=True).stdout.decode("utf8", "replace") for how in (["-layout"], []))
    text = re.sub(r"(?is)<(script|style)\b.*?</\1>", " ", raw.decode("utf8", "replace"))
    return html.unescape(re.sub(r"(?s)<[^>]+>", " ", text))


def plain(text):
    """Letters, digits and marks only, so line breaks and curly quotes do not matter."""
    text = unicodedata.normalize("NFKC", text)
    for pattern, mark in ((r"[‘’`]", "'"), (r"[“”]", '"'), (r"[‐-―−]", "-")):
        text = re.sub(pattern, mark, text)
    return re.sub(r"[^a-z0-9$%.,;:()'\"/-]+", "", text.lower())


def check(folder, page):
    """The quotes that are not on the page. An ellipsis in a quote stands for words left out."""
    body = plain(read(folder, page["url"]))
    return [quote for quote in page["quotes"] if not all(plain(part) in body for part in re.split(r"\s*(?:\.\.\.|…)\s*", quote) if plain(part))]


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    folder, wanted = sys.argv[1], {code.upper() for code in sys.argv[2:]}
    os.makedirs(folder, exist_ok=True)
    with open(FILE, encoding="utf8") as source:
        states = json.load(source)["states"]
    pages = [(code, page) for code, state in states.items() if not wanted or code in wanted for page in state["pages"]]
    found = gone = unread = 0
    with concurrent.futures.ThreadPoolExecutor(6) as pool:
        for (code, page), job in [(one, pool.submit(check, folder, one[1])) for one in pages]:
            try:
                missing = job.result()
            except OSError as error:
                unread += 1
                print(f"{code}  could not read ({error})  {page['url']}")
                continue
            found += len(page["quotes"]) - len(missing)
            gone += len(missing)
            for quote in missing:
                print(f"{code}  no longer there  {page['url']}\n      {quote[:200]}")
    print(f"{found} quotes still there, {gone} not; {unread} of {len(pages)} pages could not be read")
    sys.exit(1 if gone else 0)


main()
