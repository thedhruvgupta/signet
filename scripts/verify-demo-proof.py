"""Run demo checks in sample mode in a real browser and prove the answer panel shows the Fog proof.

Usage: python3 scripts/verify-demo-proof.py [base_url] [shots_dir] [job ...]
Prints DEMO_PROOF_OK <n>/<n> only when every job shows all proof lines.
"""
import sys, pathlib
from playwright.sync_api import sync_playwright

base = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:5173"
shots = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else "/tmp/signet-shots")
jobs = sys.argv[3:] or ["takedown", "sealed-offer", "samples"]
shots.mkdir(parents=True, exist_ok=True)
required = ["How Signet answered", "Stayed locked", "Computed on Niobium Fog", "Same answer as plain math"]
passed = 0
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    for job in jobs:
        page.goto(f"{base}/#/jobs/{job}/sample")
        page.locator(".run-button").click()
        page.wait_for_timeout(1500)
        live = page.locator(".proof-live")
        saw_live = live.count() > 0 and "Compute" in live.inner_text()
        page.screenshot(path=str(shots / f"{job}-loading.png"), full_page=True)
        page.locator("#proof-title").wait_for(timeout=120_000)
        text = page.locator(".answer-panel").inner_text()
        missing = [r for r in required if r.lower() not in text.lower()]
        page.screenshot(path=str(shots / f"{job}-answer.png"), full_page=True)
        ok = not missing and saw_live
        passed += ok
        print(f"{job}: {'ok' if ok else 'FAIL'} live_steps={saw_live} missing={missing}")
    browser.close()
print(f"DEMO_PROOF_OK {passed}/{len(jobs)}" if passed == len(jobs) else f"DEMO_PROOF_FAILED {passed}/{len(jobs)}")
sys.exit(0 if passed == len(jobs) else 1)
