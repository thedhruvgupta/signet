import { Card, Link } from "@heroui/react";
import { ChevronDown } from "lucide-react";
import { groups } from "./catalog";

type CheckId = (typeof groups)[number]["jobs"][number][0];

const useCases: Record<CheckId, string> = {
  takedown: "A clip of an unreleased track turns up online. Compare it with the versions your label sent out, then use the matching mix to narrow the investigation.",
  sync: "Say an ad needs an upbeat track and the advertiser excludes a competitor. Use the brief and catalog tags to shortlist recordings the supervisor can actually consider.",
  samples: "A publisher hears a familiar drum break in a new beat. Compare the isolated part with the beat to decide whether to contact the producer about clearance.",
  lawsuit: "Two tracks are in dispute. A musicologist can use the score to decide which comparisons warrant a listening review.",
  "ai-training": "If a model provider supplies a training inventory, check it against your master list. Use overlapping IDs to ask about specific recordings.",
  "bootleg-merch": "Tour merch appears on an unfamiliar storefront. In Your data, choose the official artwork and a listing photo cropped to the same part of the print, then press Compare images. A close match gives the merch team a listing to investigate.",
  "permission-check": "Before sending an edit to production, a coordinator can check whether the proposed use appears under the recorded license.",
  royalties: "At the end of a reporting period, apply the agreed shares and rates to the reported sales or plays. Use the breakdown to draft the payment statement.",
  "royalty-audit": "Use this when a distributor payment looks low. Compare the statement against usage and rates on file, then use any shortfall to frame a question for the distributor.",
  "split-check": "Before filing a split sheet, check whether all the co-writers’ proposed percentages add to 100%. If they don’t, review the proposed shares together.",
  "sealed-offer": "A manager and a label need to know whether an advance is worth discussing. If the label’s ceiling meets the artist’s floor, they can move to the rest of the deal.",
  "unclaimed-money": "When a collection society publishes unmatched payments, a publisher can check the associated work IDs against a writer’s catalog before filing a claim.",
  "catalog-loan": "A catalog owner can test how monthly streaming counts affect an indicative loan amount before requesting a quote from a lender.",
  societies: "A publishing administrator can use a registration overlap to identify work records that need reconciliation before the next reporting cycle.",
  mastering: "When several EQ presets are available, use the clip’s band levels to pick one to audition first. Confirm the choice by listening to the full mix.",
  vault: "An estate manager can use the approved titles as a release-review shortlist. Listen to the tracks and confirm the approvals before authorizing a release.",
  "voice-clone": "A vocal attributed to your artist appears online. A strong profile match gives the artist’s team a recording to review with the source and session evidence.",
  "stream-fraud": "A distributor sees an unusual spike. Use the listener counts and time between plays to decide which tracks need a closer look before touching payouts.",
  "session-proof": "A player wants to know whether their recorded part made the final edit. Compare its fingerprint with the parts included in that master.",
  "sealed-ghost": "Writers may agree to keep a contribution confidential except during a dispute. This example shows what a credits administrator would see at each stage.",
  "ar-pass": "An A&R team reviewing many demos can apply a consistent cutoff. The result helps route higher-scoring demos to a human reviewer.",
  "live-debut": "The band drops a song and adds an encore. In Your data, compare the planned and performed lists to see matches, missing songs, and additions. Paste one title or ID per line or import CSV files with an id or title column.",
  "what-aired": "A licensed cue may be cut from the final episode. In Your data, paste one title or ID per line or import CSV files with an id or title column. Signet shows what matched and which cues appear on only one list.",
  "tour-settlement": "In Your data, enter gross receipts, a guarantee, and the artist’s percentage. Choose gross or net and add any agreed expenses and advance. Signet takes the larger of the guarantee and percentage amount, then subtracts the advance.",
  "radius-clause": "An agent gets a second offer near an existing date. Check the city and date against the earlier booking’s exclusive window before confirming.",
  "secret-lineup": "A festival proposes two dates for the same act. Paste the proposed dates and current bookings or import CSV files with a date column. Signet shows the dates with conflicts before you promise an appearance.",
};

const checkGuide: Record<CheckId, readonly [tryIt: string, result: string]> = {
  takedown: [
    "Press Check upload. Turn off “The clip is sped up” and check again.",
    "Both versions match the second mix in the example. The check compares patterns from the recordings. Verify who posted the clip before acting on a match.",
  ],
  sync: [
    "Press Find a song with the rival-brand ban on. Turn the ban off and run it again.",
    "Night Drive fits the brief. With the ban on, the sample blocks the song because its catalog entry lists the rival brand. Confirm the rights before using it in an ad.",
  ],
  samples: [
    "Press Check beat, then turn on “Check a different bass part” and run it again.",
    "The original bass pattern matches. The alternate misses. You still need permission to use someone else’s recording.",
  ],
  lawsuit: [
    "Press Compare the songs with Recording in dispute selected. Then choose Your label’s recording again and compare.",
    "The disputed recording scores 80 out of 100. Comparing the same recording scores 100. Treat either score as a comparison of the supplied music data.",
  ],
  "ai-training": [
    "Check the Original training list, then choose Shorter training list and check again.",
    "Two of your sample master recording IDs appear in the original list. One appears in the shorter list. The answer depends on the list the model maker supplies.",
  ],
  "bootleg-merch": [
    "Press Check the shirt for Marketplace listing A, then try listing B.",
    "The demo flags listing A because its image fingerprint is close to the official design’s. Listing B clears the sample check. Review the actual listing and seller before acting.",
  ],
  "permission-check": [
    "Press Check permission with the sample license reference lic-41. Change it to lic-42 and check again.",
    "The sample allows the matching code and denies the different code. Read the actual license to confirm it covers the use you have in mind.",
  ],
  royalties: [
    "Press Calculate payments at 1,000 units. Change Royalty units to 1250 and run it again.",
    "At 1,000 units, the artist’s share is $6 and the writer’s is $2. At 1,250 units, the same sample shares and rates yield $7.50 and $2.50.",
  ],
  "royalty-audit": [
    "Press Check statement with the sample total of $2.99. Enter 3.00 and run it again.",
    "The first statement is short. The second covers the $3 due under the sample stream counts and rates. For your own statement, verify the counts and rates before contacting the payer.",
  ],
  "split-check": [
    "Run All shares entered. Switch to One share missing and run the check again.",
    "The sample split goes from 100% to 66.66%. Use the total to spot a missing share. The writers still need to agree on each percentage.",
  ],
  "sealed-offer": [
    "Run Opening offer. Choose Lower offer and run the check again.",
    "The opening offer meets the artist’s minimum. The lower offer falls short. The local API receives both sample amounts and the answer gives the decision.",
  ],
  "unclaimed-money": [
    "Run the check for Writer A, then choose Writer B and run it again.",
    "The example payment pool has $27.10 for Writer A’s song IDs and $12 for Writer B’s. Ask the collection society to verify who can claim any real payment.",
  ],
  "catalog-loan": [
    "Press Price the loan at 80,000 monthly streams. Enter 100000 and run it again.",
    "The sample estimates are $3,200 and $5,000. Both come from the example pricing rule. A lender sets the terms of an actual offer.",
  ],
  societies: [
    "Press Compare lists. Replace the GEMA work IDs with w1 on its own line and compare again.",
    "Work w2 appears in both original lists. After the edit, w1 appears in both. Review the registrations before treating an overlap as a duplicate claim or payment.",
  ],
  mastering: [
    "Press Find the best preset for Original example mix, then select Balanced mix and run it again.",
    "Warm wins for the original. Flat wins for the balanced mix. The demo scores the bass, mids, and treble levels in the samples. Audition the preset on your own mix before choosing it.",
  ],
  vault: [
    "Press Check the vault with heir approval on, then turn it off and check again.",
    "With approval on, Night Ride is the only title with the synth tag and two votes. With approval off, Night Ride and After Hours both appear. The result lists titles that meet the sample rule.",
  ],
  "voice-clone": [
    "Compare Posted clip with the reference voice. Then choose Alternate clip and compare again.",
    "The posted clip meets the sample match threshold. The alternate falls below it. Investigate the source before calling any vocal a clone.",
  ],
  "stream-fraud": [
    "Check Rapid burst of plays, then choose Plays spread out and run the check again.",
    "The burst trips the sample fraud rule. The spread-out report passes it. Review the source of the plays before making a payout decision.",
  ],
  "session-proof": [
    "Press Check the master. Turn on Use alternate edit and check again.",
    "All the player’s sample part fingerprints appear in the original master. One is missing from the alternate edit. Use the comparison to review the credits with the players.",
  ],
  "sealed-ghost": [
    "Press Check writer credit with the dispute off. Turn on There’s a dispute and run it again.",
    "The first answer hides the sample name. The second reveals it. Anyone using this demo can switch on the dispute.",
  ],
  "ar-pass": [
    "Press Check demo at 72. Set the Demo score to 80 and check again.",
    "At 72, the answer is Pass. At 80, the answer is Keep. You’re testing a score cutoff with sample numbers.",
  ],
  "live-debut": [
    "Press Check recording with Venue recording selected, then choose Full set captured and check again.",
    "Song 1 appears in both lists for the venue example. The full-set example also includes Song 2. You’re comparing song IDs from the sample lists.",
  ],
  "what-aired": [
    "Press See what aired. Replace the sample episode codes with a on its own line and run it again.",
    "The original episode list matches licensed cue b. The edited list matches cue a. Use the overlap to review the cue sheet, the record of music used in an episode.",
  ],
  "tour-settlement": [
    "Calculate the artist’s cut with the $30,000 show gross. Enter 10000 and run it again.",
    "At $30,000, the 20% share pays $6,000. At $10,000, the $5,000 guarantee pays more. The sample uses the larger amount.",
  ],
  "radius-clause": [
    "Press Check this show with Oakland selected. Change City to San Francisco and check the same date again.",
    "The sample blocks Oakland on May 1. San Francisco is outside the sample list of restricted cities. Check your signed agreement for the exact locations and dates.",
  ],
  "secret-lineup": [
    "Press Check availability for July 10 and 11. Change Festival date 2 to July 12, 2026, and check again.",
    "July 11 conflicts with the sample calendar. July 10 and 12 both come back free. Confirm the dates with the artist before putting a hold on them.",
  ],
};

export function DocsScreen() {
  return (
    <article className="docs-guide">
      <header className="page-heading">
        <h1 id="page-title" tabIndex={-1}>How to use Signet</h1>
        <p>Share a listening link, compare files, or check your numbers.</p>
      </header>

      <Card className="desk-card docs-steps">
        <ol>
          <li>
            <h2>Open a check</h2>
            <p>Pick a question from <Link href="#/">All checks</Link>. Choose <strong>Your data</strong> when you have files or figures to enter.</p>
          </li>
          <li>
            <h2>See an example first</h2>
            <p><strong>Try a sample</strong> fills in the form. In <Link href="#/jobs/takedown/sample">the recording example</Link>, press <strong>Check upload</strong> to see a match.</p>
          </li>
          <li>
            <h2>Read the answer</h2>
            <p>Run your check and read <strong>Answer</strong>. A recording match tells you where to listen in your reference. Use <strong>Download result</strong> to save reports from the checks you run with your own data.</p>
          </li>
        </ol>
      </Card>

      <div className="docs-support">
        <Card className="desk-card docs-note">
          <h2>Send an album preview</h2>
          <p>Install a current FFmpeg build. When you start the local workspace, set <code>SIGNET_PREVIEW_PORT=8790</code>. Upload your tracks and use <strong>Edit track list</strong> to set the titles and order. Signet gives listeners MP3 previews with source tags removed.</p>
          <p>Choose a session limit and an expiration date. One session covers the whole album for up to two hours. Copy the link when you create it. Anyone with the link can use it, so share it with the intended listener.</p>
          <p>Test the link on this computer. To send it to someone elsewhere, set <code>SIGNET_PREVIEW_ORIGIN</code> to your public HTTPS address and forward it to port <code>8790</code>. Keep the artist workspace local.</p>
          <Link href="#/previews">Open Album previews</Link>
        </Card>
        <Card className="desk-card docs-note">
          <h2>Compare an upload with your recording</h2>
          <p>Choose your mix and a clean local excerpt you have permission to use. Use the same playback speed and trim intros or commentary when possible.</p>
          <p>Use <strong>Source link (optional)</strong> to look up the public title and creator of a YouTube or SoundCloud page, or enter details for another HTTPS page. Select the local audio files in the form. <strong>Download result</strong> puts the link and your comparison in one report.</p>
          <p>A match gives you a point in the reference to inspect. Verify the rights and who posted the clip before filing a claim through the platform.</p>
          <Link href="#/jobs/takedown">Compare audio files</Link>
        </Card>
        <Card className="desk-card docs-note">
          <h2>Reconcile a royalty statement</h2>
          <p>Enter the amount reported on the statement. Add the play count and agreed rate for each line, or import a CSV with <code>streams</code> and <code>rate</code> columns.</p>
          <p>If the calculated amount is higher, look for missing usage, rate changes, or adjustments before disputing the statement. You can download the answer and its Fog receipt without including the raw inputs.</p>
          <Link href="#/jobs/royalty-audit">Check your statement</Link>
        </Card>
        <Card className="desk-card docs-note">
          <h2 id="docs-marks">Copy marks</h2>
          <p>Choose a listener, streaming service, or pressing plant, then press Generate copy ID. This demo only issues the ID. To trace a copy, you’d need to embed the ID in the audio, keep a record of who received it, and read it back from the copy. Anyone already allowed to hear a track can record it.</p>
          <Link className="button button--primary run-button" href="#/marks">Open Copy marks</Link>
        </Card>
        <Card className="desk-card docs-note">
          <h2>Local checks and Fog</h2>
          <p>Signet runs checks on your computer by default. Use a machine you trust. The local service can read the figures you enter, including both prices in the offer check.</p>
          <p>In the recording check, your browser reads the audio files and sends a numeric summary to the local service. When you start Signet in Fog mode, it sends encrypted numbers to Fog for part of the math. A Fog job ID in <strong>Answer</strong> confirms that step ran.</p>
        </Card>
      </div>

      <section aria-label="Instructions by check">
        {groups.map(({ title, icon: Icon, jobs }) => (
          <section className="desk-section" key={title}>
            <h2><Icon size={17} aria-hidden="true" />{title}</h2>
            <div className="docs-reference">
              {jobs.map(([id, name]) => {
                const [tryIt, result] = checkGuide[id];
                return (
                  <details key={id} open={id === "takedown" || undefined}>
                    <summary>{name}<ChevronDown size={17} aria-hidden="true" /></summary>
                    <div className="docs-example">
                      <p>{useCases[id]}</p>
                      <p><strong>Try it</strong> {tryIt}</p>
                      <p><strong>Read the result</strong> {result}</p>
                      <div className="docs-example-actions">
                        {id !== "sealed-ghost" && <Link href={`#/jobs/${encodeURIComponent(id)}`} aria-label={`Open check: ${name}`}>Use your data</Link>}
                        <Link href={`#/jobs/${encodeURIComponent(id)}/sample`} aria-label={`Try a sample: ${name}`}>Try a sample</Link>
                      </div>
                    </div>
                  </details>
                );
              })}
            </div>
          </section>
        ))}
      </section>
    </article>
  );
}
