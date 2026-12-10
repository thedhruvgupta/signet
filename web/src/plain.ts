export type Spoken = { headline: string; detail: string };

function money(value: unknown) {
  const amount = typeof value === "number" ? value : Number(value);
  return amount.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function names(value: unknown) {
  if (!Array.isArray(value) || value.length === 0) return "nothing";
  return value.map(String).join(", ");
}

function row(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export const actions: Record<string, string> = {
  takedown: "Check this upload",
  sync: "Find a song for the spot",
  samples: "Check the beat",
  mastering: "Pick the master",
  royalties: "Work out the payments",
  vault: "See what can come out",
  "sealed-offer": "See if the deal works",
  "royalty-audit": "Check the statement",
  "split-check": "Check the splits",
  lawsuit: "Compare the two songs",
  "voice-clone": "Check the vocal",
  "ai-training": "Check their training set",
  "unclaimed-money": "Find the unclaimed money",
  "live-debut": "See what was performed",
  "catalog-loan": "Price the loan",
  "stream-fraud": "Check these streams",
  "what-aired": "See what aired",
  "tour-settlement": "Settle the show",
  "radius-clause": "Check this date",
  societies: "Compare the two societies",
  "ar-pass": "Decide on the demo",
  "secret-lineup": "Check the hold",
  "session-proof": "Check the session",
  "sealed-ghost": "Check the credit",
  "bootleg-merch": "Check the shirt",
  "permission-check": "Check the use",
};

export const situations: Record<string, string> = {
  takedown: "A clip of your unreleased song is on YouTube. You keep the master and the Tuesday bounce. YouTube only learns whether the clip is yours.",
  sync: "A supervisor needs a song for a spot. They never get the catalog. You never see the brief they typed.",
  samples: "A beat might contain a stem you own. You learn yes or no. The beat and the stem stay where they are.",
  mastering: "Three EQ presets are scored against your mix. You get the winner. The mastering house never keeps a file they can play.",
  royalties: "One thousand units are in. Each person gets their own amount. Nobody sees anyone else’s rate.",
  vault: "Two unreleased titles are in the vault. A title comes out only when two of three heirs say yes and it matches the search.",
  "sealed-offer": "The artist has a lowest number. The label has a highest number. You only learn whether those numbers meet.",
  "royalty-audit": "A statement says one total. The stream report says another. You learn whether the statement is short.",
  "split-check": "Three writers claimed shares. You learn whether those shares add to 100. You do not see who claimed what.",
  lawsuit: "Two songs are in a dispute. You get a closeness score from 0 to 100. Neither song is attached to the email.",
  "voice-clone": "Someone posted a vocal that might be your artist. You learn whether it matches their voice. They never get the voice model.",
  "ai-training": "A model company has a training set. You learn which of your masters are in it. Neither library is exchanged.",
  "unclaimed-money": "A society is holding money with no name on it. You learn the dollars that belong to this writer.",
  "live-debut": "The venue has the board tape. You have the setlist. You learn which songs were actually played.",
  "catalog-loan": "A bank prices a loan from monthly streams. You get the offer. The bank never gets the masters.",
  "stream-fraud": "A thousand plays came from five listeners, seconds apart. You learn whether that pattern is a bot.",
  "what-aired": "The cue sheet and the episode do not always match. You learn which licensed songs were actually in the show.",
  "tour-settlement": "The promoter has the gross. The artist has the deal. You get the artist’s cut, not the whole settlement sheet.",
  "radius-clause": "Oakland on May 1 is inside an exclusivity window that already covers Oakland and Berkeley.",
  societies: "ASCAP’s list and GEMA’s list both claim some of the same works. You see only the duplicates.",
  "ar-pass": "A demo scored 72. The label’s private bar is 80. On a pass, the label does not keep the file.",
  "secret-lineup": "A festival is holding July 10 and 11. The artist is already busy on July 11. The lineup stays off the rider.",
  "session-proof": "A player says their part is on the master. You learn yes or no without sending them the multitrack.",
  "sealed-ghost": "A writer’s name stays shut unless there is a dispute. Turn the dispute on to open the credit.",
  "bootleg-merch": "A photo of a shirt is one step off the official tour design. You learn whether it is a bootleg.",
  "permission-check": "A creator wants to use a record under license 41. You learn allowed or denied. They never get the master.",
};

export function verdict(id: string, value: unknown): Spoken {
  const data = row(value);
  switch (id) {
    case "takedown":
      return data.status === "match"
        ? { headline: `Yes. This upload is ${data.bounceId === "original" ? "your master" : String(data.bounceId).replace("bounce-", "bounce ")}.`, detail: "Send the takedown. The platform never received the song." }
        : { headline: "No. This upload is not your record.", detail: "Leave it up. The platform still does not have your master." };
    case "sync": {
      const tracks = names(data.trackIds);
      const blocked = data.clearance === "blocked";
      return {
        headline: tracks === "nothing" ? "Nothing in the catalog fits." : `Use ${tracks}.`,
        detail: blocked ? "A brand on the ban list is attached. Do not send it." : "The supervisor still does not have the catalog.",
      };
    }
    case "samples":
      return value === "contains"
        ? { headline: "Yes. Your stem is in that beat.", detail: "Clear it before release. The files were not swapped." }
        : { headline: "No. Your stem is not in that beat.", detail: "Nothing to clear." };
    case "mastering":
      return { headline: `Use the ${String(value)} master.`, detail: "The mastering house does not have a file they can play." };
    case "royalties":
      return {
        headline: "Here is what each person is owed.",
        detail: Array.isArray(value) ? value.map(person => `${row(person).id}: ${money(row(person).dollars)}`).join(" · ") : "",
      };
    case "vault":
      return { headline: names(value) === "nothing" ? "Nothing can leave the vault." : `Ready to leave: ${names(value)}.`, detail: "The other titles stay in the vault." };
    case "sealed-offer":
      return value === "deal"
        ? { headline: "Yes. You can make the deal.", detail: "Neither side’s number was shown." }
        : { headline: "No. The numbers do not meet.", detail: "Neither side’s number was shown." };
    case "royalty-audit":
      return value === "underpaid"
        ? { headline: "The statement is short.", detail: "Ask for the difference. The line items stayed put." }
        : { headline: "The statement matches.", detail: "Nothing is owed on these inputs." };
    case "split-check":
      return value === "balanced"
        ? { headline: "The splits add to 100.", detail: "You can lock the sheet." }
        : { headline: "The splits do not add to 100.", detail: "Send it back. The individual claims stayed hidden." };
    case "lawsuit":
      return { headline: `These songs score ${value} out of 100.`, detail: "That is the whole filing. The songs were not attached." };
    case "voice-clone":
      return value === "clone"
        ? { headline: "This vocal matches the artist.", detail: "Treat it as a clone. The voice model never left you." }
        : { headline: "This vocal does not match the artist.", detail: "It does not meet the clone bar." };
    case "ai-training":
      return { headline: names(value) === "nothing" ? "None of your masters are in that set." : `In the training set: ${names(value)}.`, detail: "Neither library was exchanged." };
    case "unclaimed-money":
      return { headline: `${money(value)} is this writer’s.`, detail: "The rest of the pool stayed at the society." };
    case "live-debut":
      return { headline: names(value) === "nothing" ? "The supplied song lists have no matches." : `On both song lists: ${names(value)}.`, detail: "Check the venue’s report before filing the setlist." };
    case "catalog-loan":
      return { headline: `The loan offer is ${money(value)}.`, detail: "The bank did not receive the masters." };
    case "stream-fraud":
      return value === "bot"
        ? { headline: "These plays look like a bot.", detail: "Hold the payout until the distributor explains them." }
        : { headline: "These plays look human.", detail: "Nothing in this pattern trips the fraud bar." };
    case "what-aired":
      return { headline: names(value) === "nothing" ? "The supplied cue lists have no matches." : `On both cue lists: ${names(value)}.`, detail: "Review the matches against the broadcaster’s records." };
    case "tour-settlement":
      return { headline: `The calculated artist payment is ${money(value)}.`, detail: "This uses the gross, guarantee, and percentage you entered." };
    case "radius-clause":
      return value === "blocked"
        ? { headline: "This date is inside the radius.", detail: "Do not book it." }
        : { headline: "This date is clear.", detail: "The old contract was not shown." };
    case "societies":
      return { headline: names(value) === "nothing" ? "No shared works." : `Both societies have ${names(value)}.`, detail: "The rest of each list stayed private." };
    case "ar-pass":
      return data.decision === "keep"
        ? { headline: "Keep the demo.", detail: "It clears the label’s private bar." }
        : { headline: "Pass.", detail: "The label does not keep the file." };
    case "secret-lineup":
      return value === "busy"
        ? { headline: "The artist is not free.", detail: "The calendar and the lineup were not exchanged." }
        : { headline: "The artist is free.", detail: "The calendar and the lineup were not exchanged." };
    case "session-proof":
      return value === "in-master"
        ? { headline: "Yes. That part is on the master.", detail: "Credit them. They did not get the multitrack." }
        : { headline: "No. That part is not on the master.", detail: "They did not get the multitrack." };
    case "sealed-ghost":
      return value === "sealed"
        ? { headline: "The credit stays sealed.", detail: "The writer’s name opens only if there is a dispute." }
        : { headline: `The writer is ${value}.`, detail: "A dispute opened the credit." };
    case "bootleg-merch":
      return value === "bootleg"
        ? { headline: "This shirt is a bootleg.", detail: "The marketplace never received the official design." }
        : { headline: "This shirt matches the official design.", detail: "Nothing to pull." };
    case "permission-check":
      return value === "allowed"
        ? { headline: "Yes. This use is allowed.", detail: "They still do not get the master." }
        : { headline: "No. This use is not allowed.", detail: "They still do not get the master." };
    case "marks": {
      const who = data.target === "dsp" ? "streaming service" : data.target === "plant" ? "pressing plant" : "listener";
      return { headline: "This copy has its own mark.", detail: `If it leaks, it points to this ${who}.` };
    }
    default:
      return { headline: "Here is the answer.", detail: typeof value === "string" ? value : "" };
  }
}
