#!/usr/bin/env python3
"""Check the static site before it is pushed, because pushing publishes it.

Covers the four things this repository can break silently:

1. A local link or in-page anchor that points at nothing.
2. A mirror that fell out of step -- an English page with no `zh/` counterpart,
   or a language link that lands on the wrong page.
3. One of the four registered listing URLs disappearing from the repository root.
4. A file written for crawlers drifting from the pages: `sitemap.xml` missing a
   page or its hreflang alternates, `robots.txt` blocking a path, `llms.txt`
   linking to a page that is gone, or FAQ structured data (JSON-LD) that no
   longer says what the visible FAQ says.
5. The PacePal entry pages and the assistant guide drifting apart: both pages
   must name the watch face version the guide names, their start messages must
   link to the guide, and the guide must name the assistant repository to clone.

Standard library only, no build step. Run it from the repository root.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://paceandstaystrong.com/"
ASSISTANT_REPO = "https://github.com/atomchung/pacepal-recovery"

# Registered with an app platform under review. These paths cannot move.
LISTING_PATHS = ("index.html", "privacy.html", "terms.html", "support.html")

MIRRORED = ("index.html", "coach.html", "start.html", "privacy.html", "terms.html", "support.html", "demo.html", "pacepal-run.html", "pacepal.html", "agents.html")

# Published demo URLs remain as redirects to the connected product.
DEMO_PAGES = ("demo.html", "zh/demo.html", "ja/demo.html")

# Mirrored redirect stubs answer at their old URLs but are not pages to list.
REDIRECT_STUBS = ("start.html", "demo.html")

SITEMAP_NS = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9", "xhtml": "http://www.w3.org/1999/xhtml"}
JSON_LD = re.compile(r'<script type="application/ld\+json">(.*?)</script>', re.S)

LINK = re.compile(r'(?:href|src)="([^"]+)"')
ID = re.compile(r'\sid="([^"]+)"')
HTML_LANG = re.compile(r'<html lang="([^"]+)"')
HREFLANG = re.compile(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)">')

# Simplified-only forms. Every one of these has a different Traditional form, so
# a hit is a real mistake rather than a style preference.
SIMPLIFIED = set(
    "训练录说认让应该无开权实处备删网页项单这为与请统类设导览资讯档们学点动态样"
    "进过还费选择确时间员现长关门问题数据计转输载图试验证连结标级复杂简体极"
)

problems: list[str] = []


def fail(page: Path, message: str) -> None:
    problems.append(f"{page.relative_to(ROOT)}: {message}")


def pages() -> list[Path]:
    return sorted(p for p in ROOT.rglob("*.html") if ".git" not in p.parts)


def page_url(page: Path) -> str:
    """Public URL of a page, in the form its hreflang declarations use."""
    return SITE + page.relative_to(ROOT).as_posix().removesuffix("index.html")


class FaqText(HTMLParser):
    """Collect each `.faq-list` entry as (question, answer) visible text.

    The answer is the entry's paragraphs joined by one space, with whitespace
    collapsed -- the form the FAQPage JSON-LD repeats verbatim.
    """

    def __init__(self) -> None:
        super().__init__()
        self.entries: list[tuple[str, str]] = []
        self._div_depth = 0  # nesting inside .faq-list; 0 means outside it
        self._field: str | None = None
        self._question = ""
        self._paragraphs: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag == "div":
            if self._div_depth:
                self._div_depth += 1
            elif "faq-list" in (dict(attrs).get("class") or "").split():
                self._div_depth = 1
        elif not self._div_depth:
            return
        elif tag == "details":
            self._question, self._paragraphs = "", []
        elif tag == "summary":
            self._field = "summary"
        elif tag == "p":
            self._field = "p"
            self._paragraphs.append("")

    def handle_endtag(self, tag: str) -> None:
        if not self._div_depth:
            return
        if tag == "div":
            self._div_depth -= 1
        elif tag in ("summary", "p"):
            self._field = None
        elif tag == "details":
            answer = " ".join(" ".join(p.split()) for p in self._paragraphs)
            self.entries.append((" ".join(self._question.split()), answer))

    def handle_data(self, data: str) -> None:
        if self._field == "summary":
            self._question += data
        elif self._field == "p":
            self._paragraphs[-1] += data


def check_structured_data(page: Path, text: str) -> None:
    """Every JSON-LD block parses; a page with a FAQ declares it word for word."""
    nodes = []
    for raw in JSON_LD.findall(text):
        try:
            block = json.loads(raw)
        except json.JSONDecodeError as error:
            fail(page, f"JSON-LD does not parse: {error}")
            continue
        nodes.extend(block.get("@graph", [block]))
    by_type = {node.get("@type"): node for node in nodes}

    parser = FaqText()
    parser.feed(text)
    faq = by_type.get("FAQPage")
    if parser.entries and not faq:
        fail(page, "the page has a FAQ but no FAQPage JSON-LD")
    if faq:
        declared = [(q.get("name"), q.get("acceptedAnswer", {}).get("text")) for q in faq.get("mainEntity", [])]
        if declared != parser.entries:
            for number, (said, shown) in enumerate(zip(declared, parser.entries), 1):
                if said != shown:
                    fail(page, f"FAQPage JSON-LD entry {number} differs from the visible FAQ: {shown[0]!r}")
                    break
            else:
                fail(page, f"FAQPage JSON-LD has {len(declared)} entries, the visible FAQ has {len(parser.entries)}")

    app = by_type.get("SoftwareApplication")
    if page.name == "coach.html" and not app:
        fail(page, "missing SoftwareApplication JSON-LD")
    if app and "aggregateRating" in app:
        fail(page, "SoftwareApplication JSON-LD claims a rating; there are no reviews to cite")


def check_crawler_files(alternates: dict[str, dict[str, str]]) -> None:
    """robots.txt, sitemap.xml and llms.txt agree with the pages that exist."""
    robots = ROOT / "robots.txt"
    if not robots.is_file():
        problems.append("robots.txt is missing")
    else:
        text = robots.read_text()
        if re.search(r"(?im)^\s*disallow:\s*\S", text):
            problems.append("robots.txt: a Disallow rule blocks part of the site")
        if f"Sitemap: {SITE}sitemap.xml" not in text:
            problems.append("robots.txt: no Sitemap line for sitemap.xml")

    try:
        root = ET.parse(ROOT / "sitemap.xml").getroot()
    except (OSError, ET.ParseError) as error:
        problems.append(f"sitemap.xml: {error}")
    else:
        listed = {
            url.findtext("sm:loc", namespaces=SITEMAP_NS): {
                link.get("hreflang"): link.get("href") for link in url.findall("xhtml:link", SITEMAP_NS)
            }
            for url in root.findall("sm:url", SITEMAP_NS)
        }
        for loc in sorted(alternates.keys() - listed.keys()):
            problems.append(f"sitemap.xml: {loc} is a page but is not listed")
        for loc in sorted(listed.keys() - alternates.keys()):
            problems.append(f"sitemap.xml: {loc} is listed but is not a page")
        for loc in sorted(alternates.keys() & listed.keys()):
            if listed[loc] != alternates[loc]:
                problems.append(f"sitemap.xml: {loc} alternates differ from the hreflang the page declares")

    llms = ROOT / "llms.txt"
    if not llms.is_file():
        problems.append("llms.txt is missing")
        return
    for url in re.findall(r"\]\((https://paceandstaystrong\.com/[^)\s]*)\)", llms.read_text()):
        relative = url.removeprefix(SITE).partition("#")[0]
        if not relative or relative.endswith("/"):
            relative += "index.html"
        if not (ROOT / relative).is_file():
            problems.append(f"llms.txt: {url} has no page")


def check_pacepal_guide() -> None:
    """Keep the two PacePal entry pages and the assistant guide on the same release."""
    guide_path = ROOT / "pacepal-agent.txt"
    guide = guide_path.read_text()
    match = re.search(r"official PacePal (\d+\.\d+\.\d+) watch face", guide)
    if not match:
        fail(guide_path, "the guide must name the official watch face version")
        return
    if ASSISTANT_REPO not in guide:
        fail(guide_path, f"the guide must name the assistant repository {ASSISTANT_REPO}")
    version = match[1]
    for page in (ROOT / "pacepal.html", ROOT / "zh" / "pacepal.html"):
        content = page.read_text()
        if version not in content:
            fail(page, f"missing watch face version {version}")
        for message in ("start-message", "watch-message"):
            found = re.search(rf'<p id="{message}"[^>]*>(.*?)</p>', content, re.S)
            link = re.search(r'<a data-start-link href="([^"]+)">([^<]+)</a>', found[1]) if found else None
            # ?from=site tells the assistant where the pairing started. The copy button copies the link's text.
            if not link or link[1] != f"{ASSISTANT_REPO}?from=site" or link[2] != link[1]:
                fail(page, f"{message} must link to {ASSISTANT_REPO}?from=site and show that URL as its text")
            # The request comes from the user: assistants treat instructions found on a page as untrusted.
            if not found or "Git" not in found[1] or "SKILL.md" not in found[1]:
                fail(page, f"{message} must ask for the Git download and name SKILL.md")


def main() -> int:
    argparse.ArgumentParser(description="Check the static site before it is pushed.").parse_args()
    all_pages = pages()
    ids = {p: set(ID.findall(p.read_text())) for p in all_pages}
    alternates: dict[str, dict[str, str]] = {}

    for name in LISTING_PATHS:
        if not (ROOT / name).is_file():
            problems.append(f"listing URL /{name} has no file at the repository root")

    for name in MIRRORED:
        for side in (ROOT / name, ROOT / "zh" / name, ROOT / "ja" / name):
            if not side.is_file():
                problems.append(f"mirror incomplete: {side.relative_to(ROOT)} is missing")

    # Each non-redirect page must offer the other two languages for the same page.
    for name in set(MIRRORED) - set(REDIRECT_STUBS):
        variants = {"en": ROOT / name, "zh-Hant": ROOT / "zh" / name, "ja": ROOT / "ja" / name}
        for current, page in variants.items():
            if not page.exists():
                continue
            links = re.findall(r'<a\s+([^>]*\bhreflang="[^"]+"[^>]*)>', page.read_text())
            found = set()
            for attributes in links:
                language = re.search(r'\bhreflang="([^"]+)"', attributes)
                href = re.search(r'\bhref="([^"]+)"', attributes)
                if language and href and language.group(1) in variants:
                    if (page.parent / href.group(1)).resolve() == variants[language.group(1)].resolve():
                        found.add(language.group(1))
            for missing in set(variants) - {current} - found:
                fail(page, f"missing language switch to {missing} for the same page")

    for page in all_pages:
        text = page.read_text()
        is_zh = page.parent.name == "zh"

        lang = HTML_LANG.search(text)
        expected_lang = "zh-Hant" if is_zh else "ja" if page.parent.name == "ja" else "en"
        if not lang or lang.group(1) != expected_lang:
            fail(page, f'<html lang> should be "{expected_lang}"')

        if is_zh and (found := SIMPLIFIED.intersection(text)):
            fail(page, f"simplified characters present: {''.join(sorted(found))}")

        # Local links and anchors.
        for raw in LINK.findall(text):
            if raw.startswith(("http://", "https://", "mailto:", "data:")):
                continue
            target, _, fragment = raw.partition("#")
            target = target.split("?")[0]
            if not target:
                if fragment and fragment not in ids[page]:
                    fail(page, f'anchor "#{fragment}" does not exist on this page')
                continue
            resolved = (page.parent / target).resolve()
            if not resolved.is_file():
                fail(page, f'link "{raw}" resolves to a missing file')
                continue
            if fragment and resolved.suffix == ".html":
                if fragment not in ids.get(resolved, set(ID.findall(resolved.read_text()))):
                    fail(page, f'anchor "{raw}" does not exist on the target page')

        check_structured_data(page, text)

        # Mirror declarations.
        if page.name in MIRRORED:
            declared = dict(HREFLANG.findall(text))
            if page.name not in REDIRECT_STUBS:
                alternates[page_url(page)] = declared
            for key in ("en", "zh-Hant", "ja", "x-default"):
                if key not in declared:
                    fail(page, f'missing hreflang="{key}"')
            english = "https://paceandstaystrong.com/" + ("" if page.name == "index.html" else page.name)
            chinese = "https://paceandstaystrong.com/zh/" + ("" if page.name == "index.html" else page.name)
            japanese = "https://paceandstaystrong.com/ja/" + ("" if page.name == "index.html" else page.name)
            if declared.get("en") != english:
                fail(page, f'hreflang="en" should be {english}')
            if declared.get("zh-Hant") != chinese:
                fail(page, f'hreflang="zh-Hant" should be {chinese}')
            if declared.get("ja") != japanese:
                fail(page, f'hreflang="ja" should be {japanese}')
            if declared.get("x-default") != english:
                fail(page, f'hreflang="x-default" should be {english}')

    # Retired demo URLs must not load the anonymous model client.
    for relative in DEMO_PAGES:
        page = ROOT / relative
        if not page.is_file():
            continue
        text = page.read_text()
        if '<meta http-equiv="refresh" content="0; url=coach.html#setup">' not in text:
            fail(page, "the retired demo URL must redirect to setup")
        if any(marker in text for marker in ("data-endpoint", "assets/demo.js", "<form")):
            fail(page, "the retired demo URL still loads the interactive client")

    check_crawler_files(alternates)
    check_pacepal_guide()

    if problems:
        print(f"{len(problems)} problem(s):", file=sys.stderr)
        for line in problems:
            print(f"  {line}", file=sys.stderr)
        return 1

    print(f"OK — {len(all_pages)} pages, links, anchors, and all language mirrors check out.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
