import { AudioLines, Banknote, Radio, ShieldCheck } from "lucide-react";

export const groups = [
  {
    title: "Protect the record",
    icon: ShieldCheck,
    jobs: [
      ["takedown", "Is this upload mine?", "Compare your recording with a clip and find where it starts."],
      ["sync", "Which song fits this spot?", "Shortlist tracks using the brief and track features you enter."],
      ["samples", "Is my sample in this beat?", "Check whether the sample’s audio pattern appears in the beat."],
      ["lawsuit", "How close are these two songs?", "Get a similarity score from the song features you enter."],
      ["ai-training", "Is my music in their model?", "Look for your recording IDs in a supplied training list."],
      ["bootleg-merch", "Is this shirt a bootleg?", "Compare a photo with the official tour design."],
      ["permission-check", "Can they use this?", "Check whether the request and license use the same ID."],
    ],
  },
  {
    title: "Money",
    icon: Banknote,
    jobs: [
      ["royalties", "What is everyone owed?", "Calculate each person’s payment from plays, shares, and rates."],
      ["royalty-audit", "Did they underpay us?", "Check a payment against your play counts and rates."],
      ["split-check", "Do the splits add up?", "Check whether the proposed shares add up to 100%."],
      ["sealed-offer", "Can we make this deal?", "Check whether the offer meets the artist’s asking price."],
      ["unclaimed-money", "What money has no name on it?", "Total the unassigned payments that match this writer’s work IDs."],
      ["catalog-loan", "What will the bank offer?", "Estimate a loan amount from monthly play counts."],
      ["societies", "Which works are registered twice?", "Duplicates across two collection societies."],
    ],
  },
  {
    title: "In the studio",
    icon: AudioLines,
    jobs: [
      ["mastering", "Which master should we use?", "Use measured bass, mids, and highs to choose a preset to audition."],
      ["vault", "What can leave the vault?", "Unreleased titles that have enough heir approvals."],
      ["voice-clone", "Is this vocal a clone?", "Compare measured voice features to flag a possible match."],
      ["stream-fraud", "Are these streams real?", "Flag unusual play counts or timing for review."],
      ["session-proof", "Is this player on the record?", "Look for the player’s part fingerprints in the final recording’s list."],
      ["sealed-ghost", "Who is the hidden writer?", "Sample only. See how a name appears in a mock dispute."],
      ["ar-pass", "Do we keep this demo?", "Compare a demo’s score with the cutoff you enter."],
    ],
  },
  {
    title: "On the road",
    icon: Radio,
    jobs: [
      ["live-debut", "What did we play?", "Compare the planned setlist with the venue’s song list."],
      ["what-aired", "What actually aired?", "See which cues match and which appear on only one list."],
      ["tour-settlement", "What do we get for the show?", "Work out the artist’s pay and what is left after the advance."],
      ["radius-clause", "Does this date break the clause?", "Check a proposed city and date against the agreed restrictions."],
      ["secret-lineup", "Can we hold these dates?", "Find the proposed dates that overlap an existing booking or hold."],
    ],
  },
] as const;

export const jobDetails = new Map<string, { name: string; description: string; group: string }>(
  groups.flatMap((group) => group.jobs.map(([id, name, description]) => [id, { name, description, group: group.title }] as const)),
);
