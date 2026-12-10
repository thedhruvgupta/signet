"""Browser check: a YouTube link replaces the clip file and the comparison runs on Fog.

Usage: python3 scripts/verify-link-match.py <base_url> <reference_audio> <youtube_or_soundcloud_url> <shot.png> [expect]
expect is "match" (default) or "no-match". Prints LINK_MATCH_OK when the answer and Fog proof appear as expected.
"""
import sys
from playwright.sync_api import sync_playwright

base, reference, link, shot = sys.argv[1:5]
expect = sys.argv[5] if len(sys.argv) > 5 else "match"
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 1300})
    page.goto(f"{base}/#/jobs/takedown")
    page.set_input_files("#reference-audio", reference)
    page.fill("#recording-source", link)
    page.locator(".run-button").click()
    page.locator(".answer-panel .verdict").wait_for(timeout=180_000)
    page.wait_for_timeout(500)
    text = page.locator(".answer-panel").inner_text()
    page.screenshot(path=shot, full_page=True)
    browser.close()
want = "Recording match found" if expect == "match" else "No reliable match found"
proof = "how signet answered" in text.lower()
print(text[:900])
ok = want in text and proof
print("LINK_MATCH_OK" if ok else f"LINK_MATCH_FAILED want={want!r} proof={proof}")
sys.exit(0 if ok else 1)
