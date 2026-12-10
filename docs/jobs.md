# Signet jobs

The **Protected** lines name the parties that benefit from limited sharing. The **Private inputs** lines name the data held back from the other party’s answer. The local browser and API still receive the submitted JSON. The [threat model](threat-model.md) explains that boundary. Use the [run guide](run.md) to send the example bodies to the API.

## Takedown

**Protected.** The rightsholder keeps control of its master. The platform can check its upload without sharing a playable copy with the rightsholder.

**Private inputs.** The master audio, upload audio, and full bounce reference library. A bounce is an exported version of the same recording.

**Result.** The match decision and the matching bounce version, if there is one. The demo compares supplied fingerprint data, including variants such as a sped-up upload. The bounce version identifies the export that matched. A copy mark can identify an issued copy within that version.

**Example.** Send this body to `POST /api/jobs/takedown`.

```json
{
  "master": {"id": "original", "fingerprint": [[0, 60], [1, 63], [3, 67], [4, 66]]},
  "bounces": [{"id": "bounce-v2", "fingerprint": [[0, 61], [1, 66], [3, 68], [4, 65]]}],
  "upload": [[10, 64], [10.8, 69], [12.4, 71], [13.2, 68]]
}
```

The upload has shorter time gaps (1.25× playback speed) and pitches three semitones higher than the reference bounce. Both paths return `{"status":"match","bounceId":"bounce-v2"}`.

## Sync

**Protected.** The label keeps its unreleased catalog private. The music supervisor keeps the production brief private.

**Private inputs.** Unreleased audio, the full brief, and the lyric or brand terms used in the ban check.

**Result.** Track IDs that fit the brief. Add a brand ban list to get a clearance status. If any fitting track has a banned brand tag, the status is `blocked`.

**Example.** Send this body to `POST /api/jobs/sync`.

```json
{
  "brief": [5, 0],
  "catalog": [
    {"id": "track-a", "vector": [4, 1], "brands": ["rival"]},
    {"id": "track-b", "vector": [0, 5], "brands": []}
  ],
  "brandBanList": ["rival"]
}
```

The brief fits `track-a`. Its `rival` brand tag is on the ban list, so both paths return `{"trackIds":["track-a"],"clearance":"blocked"}`. The fit list and clearance are separate fields.

## Samples

**Protected.** The producer can submit a beat for comparison. The publisher keeps control of the isolated recording it owns.

**Private inputs.** The producer’s playable beat and the publisher’s playable stem, an isolated part such as a bass line.

**Result.** Whether the submitted beat features contain the submitted stem features.

**Example.** Send this body to `POST /api/jobs/samples`.

```json
{"beat": [8, 1, 5, 2, 7], "stem": [2, 10, 4]}
```

Both paths return `"contains"`.

## Mastering

**Protected.** The studio can ask a mastering vendor which setting fits. The vendor can keep its settings private.

**Private inputs.** The studio’s audio and the vendor’s full preset settings.

**Result.** The winning EQ preset ID. An EQ preset adjusts the level of different frequency bands.

**Example.** Send this body to `POST /api/jobs/mastering`.

```json
{
  "clip": [8, 5, 3],
  "presets": [
    {"id": "flat", "gains": [0, 0, 0]},
    {"id": "warm", "gains": [-3, 0, 2]},
    {"id": "bright", "gains": [0, -2, -3]}
  ]
}
```

Both paths return `"warm"`.

## Royalties

**Protected.** Writers and rightsholders can compute payouts without disclosing their full contracts.

**Private inputs.** Individual shares and rates.

**Result.** Each participant’s payout. This response contains the payouts together. A caller who can read the response can see them all.

**Example.** Send this body to `POST /api/jobs/royalties`.

```json
{
  "units": 1000,
  "people": [
    {"id": "artist", "percent": 75, "rate": 0.008},
    {"id": "writer", "percent": 25, "rate": 0.008}
  ]
}
```

Both paths return `[{"id":"artist","dollars":6},{"id":"writer","dollars":2}]`.

## Vault

**Protected.** An estate or catalog custodian can answer release questions. Heirs can keep the collection private.

**Private inputs.** Playable recordings, the full catalog, and the underlying approvals.

**Result.** Titles eligible for release under the submitted query and rules. With heir mode on, a track needs approval from at least two of three heirs.

**Example.** Send this body to `POST /api/jobs/vault`.

```json
{
  "query": ["synth"],
  "heirMode": true,
  "catalog": [
    {"title": "Night Ride", "tags": ["Synth"], "heirApprovals": [true, false, true]},
    {"title": "After Hours", "tags": ["synth"], "heirApprovals": [false, true, false]}
  ]
}
```

Both titles match the tags. Only Night Ride has two approvals, so both paths return `["Night Ride"]`. After Hours has one approval.

## Sealed offer

**Protected.** The artist and label keep their bargaining positions.

**Private inputs.** The artist’s minimum advance and the label’s maximum advance.

**Result.** Deal or no deal.

**Example.** Send this body to `POST /api/jobs/sealed-offer`.

```json
{"artistMinimum": 1275.33, "labelMaximum": 1450.61}
```

Both paths return `"deal"`.

## Royalty audit

**Protected.** A rightsholder can check a statement. The party supplying the statement or play counts can keep its detailed records.

**Private inputs.** Statement totals, stream counts, and the calculation inputs behind the check.

**Result.** Underpaid or correct under the supplied numbers.

**Example.** Send this body to `POST /api/jobs/royalty-audit`.

```json
{
  "statementTotal": 2.99,
  "streamCounts": [{"streams": 1000, "rate": 0.001}, {"streams": 500, "rate": 0.004}]
}
```

Both paths return `"underpaid"`.

## Split check

**Protected.** Co-writers can check whether their claimed shares fit together.

**Private inputs.** Each individual claim.

**Result.** Whether the claimed percentages add to 100%.

**Example.** Send this body to `POST /api/jobs/split-check`.

```json
{"percents": [33.33, 33.33, 33.34]}
```

Both paths return `"balanced"`.

## Lawsuit

**Protected.** Both rightsholders can submit features for an initial comparison without circulating either recording.

**Private inputs.** Both playable songs and their full submitted feature vectors.

**Result.** A similarity score from 0 to 100. The score measures the supplied features.

**Example.** Send this body to `POST /api/jobs/lawsuit`.

```json
{"first": [3, 4], "second": [0, 5]}
```

Both paths return `80`.

## Voice clone

**Protected.** The artist keeps control of their voice reference. The platform keeps its submitted upload data private.

**Private inputs.** The artist’s voiceprint and the upload’s voice features. A voiceprint is a numerical summary of a voice.

**Result.** The demo’s clone or human classification from those features.

**Example.** Send this body to `POST /api/jobs/voice-clone`.

```json
{"voiceprint": [5, 1], "upload": [10, 2]}
```

Both paths return `"clone"`.

## AI training

**Protected.** The rightsholder and the model company can check for overlap while holding back their full collections.

**Private inputs.** The rightsholder’s other recordings and the company’s full training-set list.

**Result.** The submitted master IDs found in the submitted training-set IDs.

**Example.** Send this body to `POST /api/jobs/ai-training`.

```json
{"masterIds": ["m2", "m1", "m2"], "trainingSetIds": ["m1", "m2", "m3"]}
```

Both paths return `["m2","m1"]`.

## Unclaimed money

**Protected.** A writer can look for their royalties while the collection body keeps the full pool private.

**Private inputs.** The unclaimed pool for other writers and the requesting writer’s full catalog.

**Result.** The total dollars matched to the requesting writer’s submitted song IDs.

**Example.** Send this body to `POST /api/jobs/unclaimed-money`.

```json
{
  "writerSongIds": ["s1", "s1"],
  "pool": [
    {"id": "s1", "dollars": 25.03},
    {"id": "s2", "dollars": 12},
    {"id": "s1", "dollars": 2.07}
  ]
}
```

Both paths return `27.1`.

## Live debut

**Protected.** The venue keeps its board recording private. The artist keeps other unreleased songs off the report.

**Private inputs.** The playable board tape and the full private setlist.

**Result.** Which submitted setlist IDs also appear among the board recording’s submitted IDs.

**Example.** Send this body to `POST /api/jobs/live-debut`.

```json
{"setlistIds": ["s2", "s1"], "recordingIds": ["s1", "s3"]}
```

Both paths return `["s1"]`.

## Catalog loan

**Protected.** The catalog owner keeps control of the music and detailed history. The lender keeps its valuation rule private.

**Private inputs.** The catalog’s masters, its monthly streaming history, and the valuation table.

**Result.** The computed loan amount. A production credit decision would require a separate underwriting process.

**Example.** Send this body to `POST /api/jobs/catalog-loan`.

```json
{"monthlyStreams": 80000}
```

Both paths return `3200`.

## Stream fraud

**Protected.** The distributor can check recorded activity. The vendor keeps its scoring rule private. Listener identities stay outside the answer.

**Private inputs.** Play logs, listener identities, and the vendor’s scoring inputs.

**Result.** The demo’s bot or human classification from the submitted play features.

**Example.** Send this body to `POST /api/jobs/stream-fraud`.

```json
{"plays": 100, "uniqueListeners": 5, "meanGapSeconds": 3}
```

Both paths return `"bot"`.

## What aired

**Protected.** The broadcaster keeps the episode private. The publisher can check its licensed cues.

**Private inputs.** Playable episode audio and the broadcaster’s full cue list.

**Result.** The licensed cue IDs that occur in the episode’s submitted IDs.

**Example.** Send this body to `POST /api/jobs/what-aired`.

```json
{"licensedCueIds": ["a", "b"], "episodeCueIds": ["b", "x"]}
```

Both paths return `["b"]`.

## Tour settlement

**Protected.** The promoter and the artist can settle a show without circulating the books or deal.

**Private inputs.** The show gross and the artist’s guarantee or percentage terms.

**Result.** The artist’s cut under the submitted terms.

**Example.** Send this body to `POST /api/jobs/tour-settlement`.

```json
{"gross": 30000, "guarantee": 5000, "versusPercent": 20}
```

Both paths return `6000`.

## Radius clause

**Protected.** The artist and the existing promoter can keep earlier booking terms private when a new promoter checks a date.

**Private inputs.** The earlier exclusivity terms and the new promoter’s other booking plans.

**Result.** Allowed or blocked for the proposed location and date under the submitted restriction.

**Example.** Send this body to `POST /api/jobs/radius-clause`.

```json
{
  "city": "Oakland",
  "date": "2026-05-01",
  "window": {"cities": ["oakland", "Berkeley"], "start": "2026-05-01", "end": "2026-05-31"}
}
```

Both paths return `"blocked"`.

## Societies

**Protected.** Two collection societies can check for duplicate registrations.

**Private inputs.** Each society’s full work list and nonmatching entries.

**Result.** The work IDs both societies submitted.

**Example.** Send this body to `POST /api/jobs/societies`.

```json
{"firstWorkIds": ["w1", "w2", "w2"], "secondWorkIds": ["w2", "w3"]}
```

Both paths return `["w2"]`.

## A&R pass

**Protected.** The artist keeps the playable demo. The label keeps its evaluation threshold private.

**Private inputs.** The demo audio, submitted score, and label threshold.

**Result.** Pass or keep. A pass reports `retained: false`. This flag describes the result. The job takes a score and threshold, so it has no uploaded audio file to delete.

**Example.** Send this body to `POST /api/jobs/ar-pass`.

```json
{"demoScore": 72, "threshold": 80}
```

Both paths return `{"decision":"pass","retained":false}`.

## Secret lineup

**Protected.** The festival keeps its lineup holds private. The artist keeps their calendar private.

**Private inputs.** The full festival hold list and the artist’s other commitments.

**Result.** Free or busy for the supplied hold dates.

**Example.** Send this body to `POST /api/jobs/secret-lineup`.

```json
{"holdDates": ["2026-07-10", "2026-07-11"], "busyDates": ["2026-07-11"]}
```

Both paths return `"busy"`.

## Session proof

**Protected.** The performer can support a credit claim. The label keeps the master and other recorded parts private.

**Private inputs.** The playable performance, the playable master, and the master’s complete part list.

**Result.** Whether every submitted stem fingerprint appears in the submitted master parts.

**Example.** Send this body to `POST /api/jobs/session-proof`.

```json
{"stemHashes": ["stem-a", "stem-b"], "masterPartHashes": ["stem-b", "stem-a"]}
```

Both paths return `"in-master"`.

## Sealed ghost

**Protected.** An uncredited writer can keep their identity private during the ordinary check.

**Private inputs.** The writer’s identity while the request has no dispute.

**Result.** A sealed status on the ordinary branch. The dispute branch returns the writer’s name. In the local demo, the request flag selects the branch.

**Example.** Send this body to `POST /api/jobs/sealed-ghost`.

```json
{"writerName": "Ada Doe", "dispute": false}
```

Both paths return `"sealed"`.

## Bootleg merch

**Protected.** The artist or merch designer keeps the production artwork private. The marketplace can screen a listing.

**Private inputs.** The source design and the full listing photo.

**Result.** The demo’s bootleg or official label based on the submitted fingerprints.

**Example.** Send this body to `POST /api/jobs/bootleg-merch`.

```json
{"designHash": "a55a", "photoHash": "a55b"}
```

Both paths return `"bootleg"`.

## Permission check

**Protected.** The rightsholder keeps control of the master. The creator can check a proposed use.

**Private inputs.** The playable master and other terms or uses outside the submitted license check.

**Result.** Allowed or denied for the submitted use and license.

**Example.** Send this body to `POST /api/jobs/permission-check`.

```json
{"creatorUseId": "lic-41", "licenseId": "lic-41"}
```

Both paths return `"allowed"`.

## Marks

**Protected.** The rightsholder can trace a leak back to an issued copy while the recipient roster stays private.

**Private inputs.** The playable copy and the private record linking issued copies to recipients.

**Result.** The marks endpoint assigns a distinct mark ID for the requested target. `listener` identifies a listener copy, `dsp` a digital service provider delivery, and `plant` a manufacturing copy. Assignment is separate from embedding and reading the mark.

**Example.** Send each body separately to `POST /api/marks`. The API returns HTTP `201` with a fresh `markId` and the requested `target` on each call, including when you repeat a target.

| Copy | Request body |
| --- | --- |
| Listener’s advance copy | `{"target":"listener"}` |
| Streaming service delivery | `{"target":"dsp"}` |
| Vinyl pressing plant delivery | `{"target":"plant"}` |
