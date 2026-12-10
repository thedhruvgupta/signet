<h1 align="center">
  <img src="docs/brand/signet-banner.png" alt="Signet. Recording and royalty checks." width="100%">
</h1>

<p align="center">
  <a href="#run-locally">Run locally</a> ·
  <a href="#work-with-your-data">Use your data</a> ·
  <a href="#run-with-niobium-fog">Run with Fog</a>
</p>

![Signet’s Rights desk with search, category filters, and available checks](docs/screenshots/rights-desk.png)

Signet is a local workspace for comparing recordings, calculating royalty payouts, and checking rights records. Browse 26 checks across recordings, money, studio work, and touring. Open **Your data** to enter values, or **Try a sample** to see a documented result first. The hidden writer check is sample-only.

## Work with your data

| Task | What you supply | What you get |
| --- | --- | --- |
| Compare recordings | A reference recording and a clip | A match decision, the estimated start time for a match, and a count of matching audio frames. The browser reads both files and sends fingerprints to your local service. |
| Calculate royalties | A unit count plus payee IDs, shares, and rates entered by hand or imported from CSV | A payout for each payee. In the royalty audit, compare a statement total against line items to see the calculated amount and shortfall. |
| Check a deal or split | An artist’s minimum and a label’s offer, or a list of claimed shares | An offer comparison or a check that the shares add up to 100%. In **Your data**, the split result also shows the total. |

Import royalty payees with the columns `id,percent,rate`. For example, enter **1,000** units with this CSV to calculate payouts of **$6.00** and **$2.00**.

```csv
id,percent,rate
artist-01,75,0.008
producer-02,25,0.008
```

Use **Download result** on a completed **Your data** check to save its answer and execution details as JSON. [Check reference and API inputs](docs/jobs.md)

<details>
<summary>Recording comparison, royalties, and the dark-mode guide</summary>

The recording screenshot uses a public-domain cello performance. The royalty screenshot uses fictional payees. Fog job IDs are redacted.

**Recording match**

![Signet’s recording comparison screen with evidence from matching audio frames](docs/screenshots/recording-match.png)

**Royalties**

![Signet’s royalty calculation with supplied payee data and payout results](docs/screenshots/royalties.png)

**Dark-mode guide**

![Signet Docs in dark mode with instructions and example outcomes](docs/screenshots/docs-dark.png)

</details>

## Run locally

Build and start the workspace from the repository root with Node.js 22.18 or later.

```sh
npm --prefix web ci
npm --prefix web run build
SIGNET_SERVE_WEB=1 npm start
```

Open [http://[::1]:8787/](http://[::1]:8787/) and choose a check. The local mode runs both calculation paths on your computer and compares their answers. Set `SIGNET_HOST=127.0.0.1` to use IPv4 or `SIGNET_PORT` to change the port. [Workspace setup](docs/local-workspace.md)

## Run with Niobium Fog

Use the [Fog runbook](fog/README.md) to install the Niobium SDK beside Signet, build the two native helpers, and sign in. Start the workspace in Fog mode.

```sh
SIGNET_SERVE_WEB=1 SIGNET_COMPUTE=fog npm start
```

Your local service encrypts arithmetic inputs for a remote worker, decrypts the returned values on your machine, and compares the answer with a local reference. When a check uses Fog, the **Answer** panel shows the worker job IDs and the duration of that execution. The receipt records what Signet observed during the run. [Receipt fields](fog/README.md#read-the-receipt)

## Privacy boundary

Run Signet on a trusted workstation for yourself or one trusted team. The local service can read submitted values, recording fingerprints, and decrypted intermediate results. Fog receives encrypted operands and information about the batch and its operations. The decryption key stays on the workstation.

The workspace binds to loopback, so keep it on the computer that runs it. Copy marks generates an ID for a selected recipient type. A file-marking workflow would embed that ID, associate it with the recipient, and read it back. [Threat model](docs/threat-model.md)

## Verify

```sh
npm test
npm --prefix web run build
```

With a Fog workspace running, `node scripts/check-fog-live.mjs` checks the 26 sample results and requires Fog receipts. Pass `--base-url` if your workspace uses a different address. The command submits live jobs using the configured account. [Verification and troubleshooting](docs/run.md)
