<h1 align="center">
  <img src="docs/brand/signet-banner.png" alt="Signet. Recording and royalty checks." width="100%">
</h1>

Signet runs music rights checks on your computer. Choose a master and a clip to see whether they match and where the clip starts. Compare a royalty payment with your own play counts and rates to check for a shortfall.

![Signet’s Rights desk with search, category filters, and available checks](docs/screenshots/rights-desk.png)

## Run Signet

Use Node.js 22.18 or later.

```sh
git clone https://github.com/thedhruvgupta/signet.git
cd signet
npm --prefix web ci
npm --prefix web run build
SIGNET_SERVE_WEB=1 npm start
```

Open `http://[::1]:8787/` in your browser. Choose **Your data** for a blank form or **Try a sample** for a worked example. [Local setup guide](docs/local-workspace.md)

## Match a recording

Pick a WAV or MP3 for each file. Your browser reads the audio and sends fingerprints to Signet on your machine.

We cut a nine-second MP3 from a cello performance and ran it through Signet. Signet found the clip 17.184 seconds into the recording. [Source recording](https://commons.wikimedia.org/wiki/File:Bach_Cello_Suite_1_Prelude_(BWV_1007)_Played_by_Chris.ogg)

![Signet’s recording comparison screen with evidence from matching audio frames](docs/screenshots/recording-match.png)

## Work out a payout

Enter the number of sales or plays, then add each payee’s share and rate by hand or import them from a CSV. At 1,000 sales, the artist gets $6 and the producer gets $2.

```csv
id,percent,rate
artist-01,75,0.008
producer-02,25,0.008
```

Use **Download result** to save the answer as JSON.

![Signet’s royalty calculation with supplied payee data and payout results](docs/screenshots/royalties.png)

<details>
<summary>In-app guide</summary>

![Signet Docs in dark mode with instructions and example outcomes](docs/screenshots/docs-dark.png)

</details>

## Run a check on Fog

Build the native helpers and sign in to Niobium. [Fog setup guide](fog/README.md)

```sh
SIGNET_SERVE_WEB=1 SIGNET_COMPUTE=fog npm start
```

Your computer encrypts the numbers it sends to Fog. It keeps the key, decrypts Fog’s reply, and checks the answer against a local calculation. You can find the Fog job ID and elapsed time in the answer panel.

The local Signet service can read your inputs and decrypted results. Run it on a machine you trust. [Threat model](docs/threat-model.md)

## Tests

Run `npm test` for the local API tests. With a Fog workspace running, `node scripts/check-fog-live.mjs` submits the 26 sample checks to your Fog account and compares their answers with the local results. [API reference](docs/jobs.md) · [Troubleshooting](docs/run.md)
