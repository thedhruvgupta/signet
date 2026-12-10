<h1 align="center">
  <img src="docs/brand/signet-banner.png" alt="Signet. Recording and royalty checks." width="100%">
</h1>

Send an album to a reviewer, check whether an upload matches your recording, or work out what the promoter still owes the artist. Signet runs on your computer and works with the files and numbers you give it.

![Signet’s Rights desk with search, category filters, and available checks](docs/screenshots/rights-desk.png)

## Use your own data

In a check, choose **Your data** to enter your files or numbers. Choose **Try a sample** for an example you can change.

Paste a YouTube or SoundCloud link to look up the public title and creator. Choose the audio files you want to compare. To send an album link outside your computer, set up a public HTTPS address for the listener. [Listener setup](docs/album-previews.md#share-with-someone-off-your-computer)

Platform account sync, automatic monitoring, rights claim submission, and a pilot with a venue or label are still open.

## Send an album preview

An editor needs to hear your new album before release. Create the album in **Album previews**, upload the files, then choose **Edit track list** to set the titles and order. Give the editor three sessions and seven days to use them. One session covers the whole album for up to two hours. You can revoke the link from the album page.

Anyone with the link can use a session. Listeners hear 128 kbps MP3 previews with the original file tags removed, and they can record playback. [Set up album previews](docs/album-previews.md)

## Match a recording

Open **Is this upload mine?** and choose **Your data**. Pick your original recording and a clean excerpt of the clip you found. WAV and MP3 both work. Your browser turns each file into a fingerprint, a short description of what it sounds like. If the fingerprints match, Signet tells you where the clip starts in the original so you know where to listen.

We cut a nine-second MP3 from a cello performance and ran it through Signet. Signet found the clip 17.184 seconds into the recording. [Source recording](https://commons.wikimedia.org/wiki/File:Bach_Cello_Suite_1_Prelude_(BWV_1007)_Played_by_Chris.ogg)

Open **Source link (optional)** to attach the public page to your result. Look up the public title and creator for a supported YouTube or SoundCloud link, or enter those details yourself for another HTTPS page. Use a local clip you have permission to compare. **Download result** saves the match and source details together.

![Signet’s recording comparison screen with evidence from matching audio frames](docs/screenshots/recording-match.png)

## Work out a payout

Say you and your producer agreed to split the money from a release 75/25. Open **What is everyone owed?** and enter the number of sales or plays. Add each person’s share and rate by hand, or save your spreadsheet as a CSV file with these columns.

```csv
id,percent,rate
artist-01,75,0.008
producer-02,25,0.008
```

At 1,000 sales and $0.008 per sale, the artist gets $6 and the producer gets $2. Use **Download result** to save the breakdown as a JSON data file.

![Signet’s royalty calculation with supplied payee data and payout results](docs/screenshots/royalties.png)

If the payment looks low, open **Did they underpay us?** Enter what the distributor reported paying, your play counts, and the agreed rates. If the statement says $6 and the plays add up to $8, Signet shows a $2 shortfall. Check for fees or adjustments on the statement before asking the distributor to review it.

## What else can I check?

Open a group to find the question you’ll see in Signet and what you’ll need to answer it.

<details>
<summary>Recordings, licensing, and merch</summary>

| In Signet | When you’d use it |
| --- | --- |
| Which song fits this spot? | An ad needs an upbeat song. Compare the brief with descriptions of tracks you already have, and flag songs tagged with a brand the advertiser rules out. |
| Is my sample in this beat? | You hear a familiar bass line in a new beat. If you have measurements for the beat and the bass line, check whether the bass pattern appears in the beat before asking about permission. |
| How close are these two songs? | Two songs sound alike. Compare measurements you’ve collected from both and get a score out of 100. Use it to decide whether to ask someone to listen more closely. |
| Is my music in their model? | An AI company gives you a list of recordings it trained on. Compare its list with your recording IDs to see which ones appear in both. |
| Is this shirt a bootleg? | You spot a suspicious merch listing. Give Signet your official artwork and a photo cropped to the same part of the print. Review the listing and seller if the artwork looks similar. |
| Can they use this? | Someone wants to put your recording in a video. Check whether the license reference on the request matches yours, then read the signed terms to confirm the use is covered. |

</details>

<details>
<summary>Splits, deals, and missing payments</summary>

| In Signet | When you’d use it |
| --- | --- |
| Do the splits add up? | Before co-writers sign their split sheet, enter the shares each person agreed to. Signet checks whether they add up to 100%. |
| Can we make this deal? | Enter the label’s maximum offer and the artist’s minimum on a computer both sides trust. Get a yes or no on whether the numbers overlap. |
| What money has no name on it? | A royalty collection organization shares a list of payments it couldn’t assign. Compare the work IDs with your list and see how much matches your songs. |
| What will the bank offer? | Enter the monthly play counts for your catalog to see a rough loan estimate under Signet’s built-in rates. A lender sets the actual terms. |
| Which works are registered twice? | If two royalty collection organizations send you lists of registered works, find the IDs on both lists so you know which records to review. |

</details>

<details>
<summary>Studio work, credits, and release decisions</summary>

| In Signet | When you’d use it |
| --- | --- |
| Which master should we use? | You’ve measured the low, middle, and high tones in a mix and have a few settings you could try. Signet uses those numbers to suggest which setting to listen to first. |
| What can leave the vault? | You’re sorting unreleased recordings. Enter the titles, tags, and approvals you’ve collected to see which ones meet the release rule you’re checking. |
| Is this vocal a clone? | A vocal credited to your artist sounds suspicious. Compare prepared voice profiles to see if the match is close enough to follow up. |
| Are these streams real? | A song’s plays spike overnight. Enter the listener count, play count, and timing to see whether the pattern trips Signet’s rule for suspicious activity. |
| Is this player on the record? | A musician asks if their parts made the final cut. Signet checks whether all the parts they supply fingerprints for appear in the final recording’s part list. |
| Who is the hidden writer? | This sample shows a writer’s name hidden in an ordinary check and revealed when you turn on a mock dispute. |
| Do we keep this demo? | You’ve scored submissions and want to decide which ones get another listen. Enter a score and your cutoff to get a keep or pass decision. |

</details>

<details>
<summary>Shows and broadcasts</summary>

| In Signet | When you’d use it |
| --- | --- |
| What did we play? | The band swapped a song for a cover. Compare the planned and performed setlists to see what matched, what was skipped, and what was added. |
| What actually aired? | The editor changed the music in an episode. Compare the licensed list with the broadcaster’s cue sheet to see what matched and which entries to follow up on. |
| What do we get for the show? | Enter the guarantee, gross or net percentage terms, agreed expenses, and any advance already paid. Get the settlement and the remaining balance. |
| Does this date break the clause? | An earlier booking restricts where the artist can play nearby. Check the new city and date against the list and dates in the agreement. |
| Can we hold these dates? | A festival sends two options. Compare them with the artist’s existing holds to see which dates have a conflict before you reply. |

</details>

Use **Copy marks** to get an ID for a copy going to a listener, streaming service, or vinyl pressing plant. To trace a copy later, you’d need to put the ID into the audio, log who received it, and read the ID back.

<details>
<summary>In-app guide</summary>

![Signet Docs in dark mode with instructions and example outcomes](docs/screenshots/docs-dark.png)

</details>

## Run Signet

Use Node.js 22.18 or later. Install a current FFmpeg build to prepare album previews. [FFmpeg downloads](https://ffmpeg.org/download.html)

```sh
git clone https://github.com/thedhruvgupta/signet.git
cd signet
npm --prefix web ci
npm --prefix web run build
SIGNET_SERVE_WEB=1 SIGNET_PREVIEW_PORT=8790 npm start
```

Open `http://[::1]:8787/` in your browser. Keep that terminal running while you work. [Local setup guide](docs/local-workspace.md)

## Run a check on Fog

The command above runs checks on your computer. To have Fog handle part of a check, build the native helpers, sign in to Fog, and restart Signet with this command. [Fog setup guide](fog/README.md)

```sh
SIGNET_SERVE_WEB=1 SIGNET_PREVIEW_PORT=8790 SIGNET_COMPUTE=fog npm start
```

Run a check and look for a Fog job ID in **Answer**. Your computer encrypts the numbers it sends, decrypts Fog’s reply, and compares it with a local calculation. The listener service on port `8790` handles album playback.

The local Signet service can read your inputs and decrypted results. Run it on a machine you trust. [Threat model](docs/threat-model.md)

## Tests

Run `npm test` for the local API tests. With a Fog workspace running, `node scripts/check-fog-live.mjs` submits the 26 sample checks to your Fog account and compares their answers with the local results. [API reference](docs/jobs.md) · [Troubleshooting](docs/run.md)
