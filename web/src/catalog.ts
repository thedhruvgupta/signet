import { AudioLines, Banknote, Radio, ShieldCheck } from "lucide-react";

export const groups = [
  {
    title: "Protect the record",
    icon: ShieldCheck,
    jobs: [
      ["takedown", "Is this upload mine?", "A clip is online. Find out if it is your record."],
      ["sync", "Which song fits this spot?", "Match a brief to your catalog without sending the songs."],
      ["samples", "Is my sample in this beat?", "Yes or no, before anyone swaps files."],
      ["lawsuit", "How close are these two songs?", "A score for the dispute, without attaching the audio."],
      ["ai-training", "Is my music in their model?", "See which masters are in a training set."],
      ["bootleg-merch", "Is this shirt a bootleg?", "Compare a photo with the official tour design."],
      ["permission-check", "Can they use this?", "Allowed or denied, without sending the master."],
    ],
  },
  {
    title: "Money",
    icon: Banknote,
    jobs: [
      ["royalties", "What is everyone owed?", "Each person’s payment, without showing the other rates."],
      ["royalty-audit", "Did they underpay us?", "Statement versus streams."],
      ["split-check", "Do the splits add up?", "Yes or no, without showing each claim."],
      ["sealed-offer", "Can we make this deal?", "Check whether the offer meets the artist’s asking price."],
      ["unclaimed-money", "What money has no name on it?", "Dollars at a society that belong to this writer."],
      ["catalog-loan", "What will the bank offer?", "A loan number. The bank does not get the masters."],
      ["societies", "Which works are registered twice?", "Duplicates across two collection societies."],
    ],
  },
  {
    title: "In the studio",
    icon: AudioLines,
    jobs: [
      ["mastering", "Which master should we use?", "The winning EQ, without leaving a playable copy behind."],
      ["vault", "What can leave the vault?", "Unreleased titles that have enough heir approvals."],
      ["voice-clone", "Is this vocal a clone?", "Match a post against the artist’s voice."],
      ["stream-fraud", "Are these streams real?", "Bot or human, from the play pattern."],
      ["session-proof", "Is this player on the record?", "Yes or no, without sending the multitrack."],
      ["sealed-ghost", "Who is the hidden writer?", "The name stays shut until there is a dispute."],
      ["ar-pass", "Do we keep this demo?", "Pass means the label does not keep the file."],
    ],
  },
  {
    title: "On the road",
    icon: Radio,
    jobs: [
      ["live-debut", "What did we play?", "Compare the planned setlist with the venue’s song list."],
      ["what-aired", "What actually aired?", "Match your licensed tracks to the broadcaster’s cue sheet."],
      ["tour-settlement", "What do we get for the show?", "Work out the artist’s pay and what is left after the advance."],
      ["radius-clause", "Does this date break the clause?", "A city and a day against the exclusivity window."],
      ["secret-lineup", "Can we hold these dates?", "Festival holds versus the artist’s calendar."],
    ],
  },
] as const;

export const jobDetails = new Map<string, { name: string; description: string; group: string }>(
  groups.flatMap((group) => group.jobs.map(([id, name, description]) => [id, { name, description, group: group.title }] as const)),
);
