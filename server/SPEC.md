# Signet API

Run `npm start` with Node 22.18 or newer from the project directory. The API binds to `http://[::1]:8787`, the IPv6 loopback address. Use `SIGNET_HOST=127.0.0.1 npm start` to bind to IPv4 loopback if its port is free. Local browser origins on `localhost`, `127.0.0.1`, and `[::1]` can make cross-origin requests. The routes accept CORS preflight requests and return HTTP 204 with an empty body.

Send POST bodies as `application/json`. The body limit is 128 KiB. Unless specified, lists accept up to 128 rows. Feature vectors take 1 to 64 values, each between −1000 and 1000 with up to two decimal places. Percentages take two decimal places, per-unit dollar rates take six, and input dollar totals take two. Counts take whole numbers from 0 to 10 million. Dollar inputs are capped at $1 billion and per-unit rates at $100. IDs are case-sensitive unless a route says otherwise.

Each job returns HTTP 200. `plaintext` is the direct result and `sealed` is reconstructed from local integer arithmetic or, in Fog mode, from the values returned by the encrypted worker. `match` is true when the results are deeply equal. `keptSecret` lists categories left out of the response. The local API receives the inputs in plaintext. In Fog mode it encrypts arithmetic operands, delegates those operations to a remote worker, and decrypts them on the trusted local host. Successful remote executions include `execution.backend`, `execution.jobIds`, and `execution.elapsedMs`. [Fog runbook](../fog/README.md)

Errors return an HTTP error status and JSON. For example, an unknown job returns HTTP 404.

```json
{
  "error": "Unknown job"
}
```

## `GET /api/jobs`

No request body. HTTP 200 returns all 26 jobs with editable example bodies. This excerpt shows one array entry.

```json
[
  {
    "id": "takedown",
    "title": "Takedown",
    "example": {
      "master": {
        "id": "original",
        "fingerprint": [
          [
            0,
            60
          ],
          [
            1,
            63
          ],
          [
            3,
            67
          ],
          [
            4,
            66
          ]
        ]
      },
      "bounces": [
        {
          "id": "bounce-v2",
          "fingerprint": [
            [
              0,
              61
            ],
            [
              1,
              66
            ],
            [
              3,
              68
            ],
            [
              4,
              65
            ]
          ]
        }
      ],
      "upload": [
        [
          10,
          64
        ],
        [
          10.8,
          69
        ],
        [
          12.4,
          71
        ],
        [
          13.2,
          68
        ]
      ]
    }
  }
]
```

## `POST /api/jobs/takedown`

The browser's file comparison sends `referenceFrames` and `clipFrames`, each a list of numeric fingerprints at 32 ms intervals. The audio files stay in the browser. A match reports `alignmentSeconds`, `matchingFrames`, and `comparedFrames`. The matcher identifies a candidate alignment and compares fingerprint pairs. Use the result for review of a copy or excerpt, with the recording version and rights checked separately.

### Sample landmark format


Supply fingerprints as pairs of seconds and semitones, with 3 to 128 landmarks in increasing time order. Signet checks the upload against contiguous reference windows. It compares relative time after a uniform speed change and relative pitch after a uniform pitch shift. The tolerances are 2% of normalized duration and a quarter semitone. The first matching named bounce wins, with the original as the fallback. The sample uses 1.25× speed and a three-semitone shift. A miss returns {status: "no-match", bounceId: null}.

**Request**

```json
{
  "master": {
    "id": "original",
    "fingerprint": [
      [
        0,
        60
      ],
      [
        1,
        63
      ],
      [
        3,
        67
      ],
      [
        4,
        66
      ]
    ]
  },
  "bounces": [
    {
      "id": "bounce-v2",
      "fingerprint": [
        [
          0,
          61
        ],
        [
          1,
          66
        ],
        [
          3,
          68
        ],
        [
          4,
          65
        ]
      ]
    }
  ],
  "upload": [
    [
      10,
      64
    ],
    [
      10.8,
      69
    ],
    [
      12.4,
      71
    ],
    [
      13.2,
      68
    ]
  ]
}
```

**Response**

```json
{
  "id": "takedown",
  "title": "Takedown",
  "plaintext": {
    "status": "match",
    "bounceId": "bounce-v2"
  },
  "sealed": {
    "status": "match",
    "bounceId": "bounce-v2"
  },
  "match": true,
  "keptSecret": [
    "Master landmarks",
    "Upload landmarks"
  ]
}
```

## `POST /api/jobs/sync`

Signet returns track IDs whose feature vectors fit the brief, in catalog order. The minimum cosine similarity defaults to 80%. Set minSimilarity to override it. Include brandBanList for a clearance value. A fitting track with any banned brand blocks the selection. Brand comparisons ignore case and surrounding spaces.

**Request**

```json
{
  "brief": [
    5,
    0
  ],
  "catalog": [
    {
      "id": "track-a",
      "vector": [
        4,
        1
      ],
      "brands": [
        "rival"
      ]
    },
    {
      "id": "track-b",
      "vector": [
        0,
        5
      ],
      "brands": []
    }
  ],
  "brandBanList": [
    "rival"
  ]
}
```

**Response**

```json
{
  "id": "sync",
  "title": "Sync",
  "plaintext": {
    "trackIds": [
      "track-a"
    ],
    "clearance": "blocked"
  },
  "sealed": {
    "trackIds": [
      "track-a"
    ],
    "clearance": "blocked"
  },
  "match": true,
  "keptSecret": [
    "Brief and track vectors",
    "Brand ban list"
  ]
}
```

## `POST /api/jobs/samples`

Signet compares the stem with contiguous, equal-length windows in the beat. A window with at least 98% cosine similarity returns contains. Otherwise the result is absent. Set minSimilarity to override 98%. Beat and stem take up to 256 values each.

**Request**

```json
{
  "beat": [
    8,
    1,
    5,
    2,
    7
  ],
  "stem": [
    2,
    10,
    4
  ]
}
```

**Response**

```json
{
  "id": "samples",
  "title": "Samples",
  "plaintext": "contains",
  "sealed": "contains",
  "match": true,
  "keptSecret": [
    "Beat and stem features"
  ]
}
```

## `POST /api/jobs/mastering`

Supply exactly three presets with one gain per band. Signet adds each preset’s gains to the clip’s bands and chooses the most even adjusted levels. The first preset wins a tie.

**Request**

```json
{
  "clip": [
    8,
    5,
    3
  ],
  "presets": [
    {
      "id": "flat",
      "gains": [
        0,
        0,
        0
      ]
    },
    {
      "id": "warm",
      "gains": [
        -3,
        0,
        2
      ]
    },
    {
      "id": "bright",
      "gains": [
        0,
        -2,
        -3
      ]
    }
  ]
}
```

**Response**

```json
{
  "id": "mastering",
  "title": "Mastering",
  "plaintext": "warm",
  "sealed": "warm",
  "match": true,
  "keptSecret": [
    "Clip band energies",
    "Preset gains"
  ]
}
```

## `POST /api/jobs/royalties`

Signet multiplies units by each person’s unit rate and percentage share. It rounds each payout to the nearest cent and returns one ID and dollar amount per person, in input order.

**Request**

```json
{
  "units": 1000,
  "people": [
    {
      "id": "artist",
      "percent": 75,
      "rate": 0.008
    },
    {
      "id": "writer",
      "percent": 25,
      "rate": 0.008
    }
  ]
}
```

**Response**

```json
{
  "id": "royalties",
  "title": "Royalties",
  "plaintext": [
    {
      "id": "artist",
      "dollars": 6
    },
    {
      "id": "writer",
      "dollars": 2
    }
  ],
  "sealed": [
    {
      "id": "artist",
      "dollars": 6
    },
    {
      "id": "writer",
      "dollars": 2
    }
  ],
  "match": true,
  "keptSecret": [
    "Shares and per-unit rates"
  ]
}
```

## `POST /api/jobs/vault`

A title must match every query term against its tags. Comparisons ignore case and surrounding spaces. With heirMode enabled, a title also needs at least two true votes in its three-item heirApprovals array. A missing vote array leaves the title unreleasable in that mode.

**Request**

```json
{
  "query": [
    "synth"
  ],
  "heirMode": true,
  "catalog": [
    {
      "title": "Night Ride",
      "tags": [
        "Synth"
      ],
      "heirApprovals": [
        true,
        false,
        true
      ]
    },
    {
      "title": "After Hours",
      "tags": [
        "synth"
      ],
      "heirApprovals": [
        false,
        true,
        false
      ]
    }
  ]
}
```

**Response**

```json
{
  "id": "vault",
  "title": "Vault",
  "plaintext": [
    "Night Ride"
  ],
  "sealed": [
    "Night Ride"
  ],
  "match": true,
  "keptSecret": [
    "Unreleased titles",
    "Catalog tags",
    "Heir votes"
  ]
}
```

## `POST /api/jobs/sealed-offer`

A deal exists when the label’s maximum equals or exceeds the artist’s minimum. Both response paths return deal or no-deal and omit both amounts.

**Request**

```json
{
  "artistMinimum": 1275.33,
  "labelMaximum": 1450.61
}
```

**Response**

```json
{
  "id": "sealed-offer",
  "title": "Sealed Offer",
  "plaintext": "deal",
  "sealed": "deal",
  "match": true,
  "keptSecret": [
    "Artist minimum",
    "Label maximum"
  ]
}
```

## `POST /api/jobs/royalty-audit`

Signet rounds the expected payout for each stream-count line to cents and adds those amounts. A statement below that sum returns underpaid. A statement that meets or exceeds it returns correct.

**Request**

```json
{
  "statementTotal": 2.99,
  "streamCounts": [
    {
      "streams": 1000,
      "rate": 0.001
    },
    {
      "streams": 500,
      "rate": 0.004
    }
  ]
}
```

**Response**

```json
{
  "id": "royalty-audit",
  "title": "Royalty Audit",
  "plaintext": "underpaid",
  "sealed": "underpaid",
  "match": true,
  "keptSecret": [
    "Statement total",
    "Stream counts and rates"
  ]
}
```

## `POST /api/jobs/split-check`

Signet adds the claimed percentages to two decimal places. Only a total of exactly 100% returns balanced.

**Request**

```json
{
  "percents": [
    33.33,
    33.33,
    33.34
  ]
}
```

**Response**

```json
{
  "id": "split-check",
  "title": "Split Check",
  "plaintext": "balanced",
  "sealed": "balanced",
  "match": true,
  "keptSecret": [
    "Individual claimed percentages"
  ]
}
```

## `POST /api/jobs/lawsuit`

Signet compares nonzero, equal-length feature vectors using cosine similarity, rounds to a whole number, and clamps the score to 0–100. The score describes vector similarity.

**Request**

```json
{
  "first": [
    3,
    4
  ],
  "second": [
    0,
    5
  ]
}
```

**Response**

```json
{
  "id": "lawsuit",
  "title": "Lawsuit",
  "plaintext": 80,
  "sealed": 80,
  "match": true,
  "keptSecret": [
    "Original feature vectors"
  ]
}
```

## `POST /api/jobs/voice-clone`

Signet returns clone when the two nonzero voiceprint vectors meet 95% cosine similarity. Otherwise it returns human. Set minSimilarity to change the cutoff. The labels describe this feature comparison.

**Request**

```json
{
  "voiceprint": [
    5,
    1
  ],
  "upload": [
    10,
    2
  ]
}
```

**Response**

```json
{
  "id": "voice-clone",
  "title": "Voice Clone",
  "plaintext": "clone",
  "sealed": "clone",
  "match": true,
  "keptSecret": [
    "Voiceprint and upload vector"
  ]
}
```

## `POST /api/jobs/ai-training`

Signet returns master IDs found in the supplied training-set IDs. Each match appears once, in the first list’s order.

**Request**

```json
{
  "masterIds": [
    "m2",
    "m1",
    "m2"
  ],
  "trainingSetIds": [
    "m1",
    "m2",
    "m3"
  ]
}
```

**Response**

```json
{
  "id": "ai-training",
  "title": "AI Training",
  "plaintext": [
    "m2",
    "m1"
  ],
  "sealed": [
    "m2",
    "m1"
  ],
  "match": true,
  "keptSecret": [
    "Master and training IDs outside the intersection"
  ]
}
```

## `POST /api/jobs/unclaimed-money`

Signet sums the dollar amounts for matching song IDs. Repeated writer IDs do not multiply the sum. Each pool row is a separate amount, including multiple rows for one song.

**Request**

```json
{
  "writerSongIds": [
    "s1",
    "s1"
  ],
  "pool": [
    {
      "id": "s1",
      "dollars": 25.03
    },
    {
      "id": "s2",
      "dollars": 12
    },
    {
      "id": "s1",
      "dollars": 2.07
    }
  ]
}
```

**Response**

```json
{
  "id": "unclaimed-money",
  "title": "Unclaimed Money",
  "plaintext": 27.1,
  "sealed": 27.1,
  "match": true,
  "keptSecret": [
    "Other pool records",
    "Writer song list"
  ]
}
```

## `POST /api/jobs/live-debut`

Signet returns the setlist IDs also present in the board-recording ID list. Each song appears once, in setlist order.

**Request**

```json
{
  "setlistIds": [
    "s2",
    "s1"
  ],
  "recordingIds": [
    "s1",
    "s3"
  ]
}
```

**Response**

```json
{
  "id": "live-debut",
  "title": "Live Debut",
  "plaintext": [
    "s1"
  ],
  "sealed": [
    "s1"
  ],
  "match": true,
  "keptSecret": [
    "Setlist and recording IDs outside the intersection"
  ]
}
```

## `POST /api/jobs/catalog-loan`

Signet applies the server-side demo valuation table to monthly streams. Both paths return a dollar amount. The response omits the table.

**Request**

```json
{
  "monthlyStreams": 80000
}
```

**Response**

```json
{
  "id": "catalog-loan",
  "title": "Catalog Loan",
  "plaintext": 3200,
  "sealed": 3200,
  "match": true,
  "keptSecret": [
    "Monthly streams",
    "Valuation table"
  ]
}
```

## `POST /api/jobs/stream-fraud`

This demo rule labels a batch bot if it has at least 20 plays and either at most one unique listener per 10 plays or a mean gap below five seconds. Other batches return human.

**Request**

```json
{
  "plays": 100,
  "uniqueListeners": 5,
  "meanGapSeconds": 3
}
```

**Response**

```json
{
  "id": "stream-fraud",
  "title": "Stream Fraud",
  "plaintext": "bot",
  "sealed": "bot",
  "match": true,
  "keptSecret": [
    "Play features"
  ]
}
```

## `POST /api/jobs/what-aired`

Signet returns licensed cue IDs present in the episode cues. Each ID appears once, in license-list order.

**Request**

```json
{
  "licensedCueIds": [
    "a",
    "b"
  ],
  "episodeCueIds": [
    "b",
    "x"
  ]
}
```

**Response**

```json
{
  "id": "what-aired",
  "title": "What Aired",
  "plaintext": [
    "b"
  ],
  "sealed": [
    "b"
  ],
  "match": true,
  "keptSecret": [
    "Episode and license IDs outside the intersection"
  ]
}
```

## `POST /api/jobs/tour-settlement`

The artist cut is the larger of the guarantee and gross times versusPercent. Signet rounds the percentage cut to the nearest cent.

**Request**

```json
{
  "gross": 30000,
  "guarantee": 5000,
  "versusPercent": 20
}
```

**Response**

```json
{
  "id": "tour-settlement",
  "title": "Tour Settlement",
  "plaintext": 6000,
  "sealed": 6000,
  "match": true,
  "keptSecret": [
    "Gross and negotiated terms"
  ]
}
```

## `POST /api/jobs/radius-clause`

Signet returns blocked for an included city within the date window, including both endpoints. City comparisons ignore case and surrounding spaces. Supply all cities covered by the deal in window.cities.

**Request**

```json
{
  "city": "Oakland",
  "date": "2026-05-01",
  "window": {
    "cities": [
      "oakland",
      "Berkeley"
    ],
    "start": "2026-05-01",
    "end": "2026-05-31"
  }
}
```

**Response**

```json
{
  "id": "radius-clause",
  "title": "Radius Clause",
  "plaintext": "blocked",
  "sealed": "blocked",
  "match": true,
  "keptSecret": [
    "Exclusivity dates and city list"
  ]
}
```

## `POST /api/jobs/societies`

Signet returns work IDs present in both lists, once per ID and in the first list’s order.

**Request**

```json
{
  "firstWorkIds": [
    "w1",
    "w2",
    "w2"
  ],
  "secondWorkIds": [
    "w2",
    "w3"
  ]
}
```

**Response**

```json
{
  "id": "societies",
  "title": "Societies",
  "plaintext": [
    "w2"
  ],
  "sealed": [
    "w2"
  ],
  "match": true,
  "keptSecret": [
    "Work IDs outside the intersection"
  ]
}
```

## `POST /api/jobs/ar-pass`

A score below threshold returns pass and retained: false. A score at or above threshold returns keep and retained: true. The API accepts a numeric score and retains no demo file.

**Request**

```json
{
  "demoScore": 72,
  "threshold": 80
}
```

**Response**

```json
{
  "id": "ar-pass",
  "title": "A&R Pass",
  "plaintext": {
    "decision": "pass",
    "retained": false
  },
  "sealed": {
    "decision": "pass",
    "retained": false
  },
  "match": true,
  "keptSecret": [
    "Demo score",
    "Private threshold"
  ]
}
```

## `POST /api/jobs/secret-lineup`

Any overlap between hold dates and busy dates returns busy. An empty intersection returns free. Supply real calendar dates in YYYY-MM-DD.

**Request**

```json
{
  "holdDates": [
    "2026-07-10",
    "2026-07-11"
  ],
  "busyDates": [
    "2026-07-11"
  ]
}
```

**Response**

```json
{
  "id": "secret-lineup",
  "title": "Secret Lineup",
  "plaintext": "busy",
  "sealed": "busy",
  "match": true,
  "keptSecret": [
    "Festival hold dates",
    "Artist calendar"
  ]
}
```

## `POST /api/jobs/session-proof`

Signet checks that every submitted stem hash occurs in the master-part hashes. Full coverage returns in-master. A missing hash returns absent.

**Request**

```json
{
  "stemHashes": [
    "stem-a",
    "stem-b"
  ],
  "masterPartHashes": [
    "stem-b",
    "stem-a"
  ]
}
```

**Response**

```json
{
  "id": "session-proof",
  "title": "Session Proof",
  "plaintext": "in-master",
  "sealed": "in-master",
  "match": true,
  "keptSecret": [
    "Stem and master-part hashes"
  ]
}
```

## `POST /api/jobs/sealed-ghost`

With dispute false, Signet returns sealed and omits the writer. With dispute true, both paths return the submitted writer name and keptSecret is empty. This local demo accepts the caller’s dispute flag.

**Request**

```json
{
  "writerName": "Ada Doe",
  "dispute": false
}
```

**Response**

```json
{
  "id": "sealed-ghost",
  "title": "Sealed Ghost",
  "plaintext": "sealed",
  "sealed": "sealed",
  "match": true,
  "keptSecret": [
    "Writer name"
  ]
}
```

## `POST /api/jobs/bootleg-merch`

Supply equal-length hexadecimal perceptual hashes. Signet counts differing bits and returns bootleg if the count is at most 10% of the bits rounded down. Set maxBitErrors for a different limit. Higher counts return official.

**Request**

```json
{
  "designHash": "a55a",
  "photoHash": "a55b"
}
```

**Response**

```json
{
  "id": "bootleg-merch",
  "title": "Bootleg Merch",
  "plaintext": "bootleg",
  "sealed": "bootleg",
  "match": true,
  "keptSecret": [
    "Design and photo hashes"
  ]
}
```

## `POST /api/jobs/permission-check`

Identical creator-use and license IDs return allowed. Different IDs return denied. Both responses omit the IDs and master recording.

**Request**

```json
{
  "creatorUseId": "lic-41",
  "licenseId": "lic-41"
}
```

**Response**

```json
{
  "id": "permission-check",
  "title": "Permission Check",
  "plaintext": "allowed",
  "sealed": "allowed",
  "match": true,
  "keptSecret": [
    "Use and license IDs",
    "Master recording"
  ]
}
```

## `POST /api/marks`

Choose `listener`, `dsp`, or `plant`. Each successful call issues a fresh copy identifier and returns HTTP 201. The identifier can be associated with a copy by the caller. This API assigns IDs only.

**Request**

```json
{
  "target": "listener"
}
```

**Response**

```json
{
  "id": "marks",
  "title": "Marks",
  "plaintext": {
    "markId": "5dac2d35-89cb-449c-a277-c73e2c26bf80",
    "target": "listener"
  },
  "sealed": {
    "markId": "5dac2d35-89cb-449c-a277-c73e2c26bf80",
    "target": "listener"
  },
  "match": true,
  "keptSecret": [],
  "markId": "5dac2d35-89cb-449c-a277-c73e2c26bf80",
  "target": "listener"
}
```
