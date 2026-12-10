# How to use Signet

1. Choose a question in **All checks**.
2. Open **Your data** to enter your own values, or **Try a sample** to see the worked example.
3. Run the check and read **Answer**. With Fog mode on, look for a worker job ID and duration.
4. Use **Download result** to keep the answer and execution details.

Use your own data on a trusted workstation. [Workspace setup](local-workspace.md) · [Privacy boundary](threat-model.md)

## Send a private album preview

Open **Album previews**, create an album, and upload the tracks in order. Give each recipient a link with a listen limit and an expiration date. A reviewer uses one listen when they start a session. They can play the album in that browser for up to two hours, or until the link expires. You can revoke a link from the album page. Listeners can still record playback. [Set up local or remote listening](album-previews.md)

## Save an upload comparison

In **Is this upload mine?**, choose your original and a clean local clip you have permission to use. To keep a record of where you found it, add a public HTTPS link under **Source link (optional)**. Use **Look up YouTube details** or **Look up SoundCloud details** for a supported page, or enter the title and creator yourself. Run **Compare recordings**, then select **Download result** to save the source details with the result.

Run a lookup for each link you want to check. Handle account sync, ongoing monitoring, and takedown submissions through your own platform tools.

## The checks

### Protect the record

- **Is this upload mine?** Compare a reference recording with an excerpt of a suspected copy. The browser sends fingerprints to your local workspace. A match gives the likely clip start in the reference.
- **Which song fits this spot?** Find tracks that fit a music brief. Add a brand restriction to see whether a fitting track triggers it.
- **Is my sample in this beat?** Compare a beat with an isolated part, such as a bass line, to see whether the part shows up in the beat.
- **How close are these two songs?** Compare two songs and get a similarity score from 0 to 100 based on the musical details you supply.
- **Is my music in their model?** Check which of your master recording IDs appear on a supplied list of recordings used for training.
- **Is this shirt a bootleg?** Choose the official artwork and a listing photo cropped to the same part of the print. Use **Compare images** to check visual similarity, then review the seller and rights before reporting a listing. Both images stay in your browser.
- **Can they use this?** Compare the submitted license IDs. Check the signed agreement for the scope of any permission.

### Money

- **What is everyone owed?** Calculate each participant’s royalty payout from the units, shares, and rates you enter.
- **Did they underpay us?** Compare a reported payment with the amount due under the play count and rate you enter.
- **Do the splits add up?** Check whether the claimed shares of a song add up to 100%.
- **Can we make this deal?** Find out whether the label’s maximum advance meets the artist’s minimum. The answer is deal or no deal.
- **What money has no name on it?** Find the total unclaimed royalties tied to the song IDs a writer submits.
- **What will the bank offer?** Estimate a loan amount from the catalog’s monthly streams. A lender makes the actual credit decision.
- **Which works are registered twice?** Find work IDs that appear in both collection societies’ registration lists.

### In the studio

- **Which master should we use?** Find which of the supplied EQ settings best suits the clip. EQ adjusts the balance of lows, mids, and highs.
- **What can leave the vault?** Find titles that meet the release rules. With heir approval on, a track needs two of three heirs to approve it.
- **Is this vocal a clone?** Compare the supplied vocal features. A feature match does not identify the speaker or establish whether someone used a model.
- **Are these streams real?** Check whether a play pattern looks automated or human, using the play count, listener count, and time between plays.
- **Is this player on the record?** Check whether all the player’s submitted part fingerprints appear in the master recording’s part list.
- **Who is the hidden writer?** Check whether an uncredited writer’s name is sealed. The demo reveals the name when you mark the case as disputed.
- **Do we keep this demo?** Compare a demo’s score with the label’s cutoff to get a pass or keep decision.

### On the road

- **What did we play?** Compare the planned setlist with the songs you performed. Review matches, missing songs, and additions.
- **What actually aired?** Compare your license with the broadcaster’s cue sheet, the list of songs used in the episode. Signet lists the matches and the cues that appear on only one list.
- **What do we get for the show?** Enter the gross receipts, guarantee, and artist’s percentage. Choose gross receipts or net after agreed expenses for the percentage calculation. Signet takes the larger of the guarantee and the percentage amount, then subtracts any advance you already paid.
- **Does this date break the clause?** Check whether a prior booking’s exclusivity terms block a proposed city and date.
- **Can we hold these dates?** Enter the proposed dates and the artist’s existing holds or bookings. You can paste dates in `YYYY-MM-DD` format or import a CSV with a `date` column. Signet shows which dates overlap.

For a setlist or cue-sheet check, paste one title or ID per line, or import a CSV with an `id` or `title` column. Use the same identifiers in both lists.

Say the show took in $30,000, the signed deal allows $5,000 in expenses, and the artist gets a $5,000 guarantee or 25% of net, whichever is higher. The percentage comes to $6,250. After a $2,000 advance, the promoter owes $4,250.

## Copy marks

Give each listener, streaming service, or pressing plant a different mark. If a copy leaks, its mark points back to who received it.

Open **Copy marks**, pick a recipient type, and press **Generate copy ID**. Record who gets each mark ID. This demo issues the ID. To trace a leak, you need to put the mark in the copy and be able to read it back.
