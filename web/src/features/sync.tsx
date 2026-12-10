import { useState } from "react";
import { runJob, type Job, type Payload } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { CheckSwitch } from "../ui/CheckControls";

export const featureId = "sync";

const songTitles: Record<string, string> = {
  "track-a": "Night Drive",
  "track-b": "Slow Fade",
};

type SongChoice = { trackIds: string[]; clearance?: "blocked" | "cleared" };

export function FeatureScreen({ job }: { job: Job }) {
  const banList = job.example.brandBanList ?? [];
  const [brandBanned, setBrandBanned] = useState(Array.isArray(banList) && banList.length > 0);
  const { load, run, reset } = useRequest<SongChoice>();
  const result = load.status === "ready" ? load.value : undefined;
  const blocked = result?.clearance === "blocked";
  const songs = blocked ? [] : result?.trackIds.map((id) => songTitles[id] ?? id) ?? [];
  const answer = result && verdict(job.id, { ...result, trackIds: songs }).headline;

  function findSong() {
    const payload: Payload = { ...job.example, brandBanList: brandBanned ? banList : [] };
    void run(async (signal) => {
      const checked = await runJob(job.id, payload, signal);
      const choice = checked.sealed as SongChoice | null;
      if (!checked.match || !Array.isArray(choice?.trackIds) ||
        !choice.trackIds.every((id) => typeof id === "string") ||
        (choice.clearance !== "cleared" && choice.clearance !== "blocked")) {
        throw new Error("The checks could not confirm an answer.");
      }
      return choice;
    });
  }

  return (
    <CheckLayout
      question="Which song fits this spot?"
      description="Find a steady, upbeat song for a 30-second night-driving ad."
      action="Find a song"
      onSubmit={(event) => { event.preventDefault(); findSong(); }}
      load={load}
      answer={answer}
      detail={blocked && "A rival brand is attached to the song that fits."}
      chart={
        <svg
          viewBox="0 0 290 75"
          width="100%"
          style={{ maxWidth: "24rem" }}
          role="img"
          aria-label={blocked ? "Brand restriction blocks the song" : songs.length ? "A song fits the brief" : "No song fits the brief"}
        >
          <rect x="1" y="1" width="288" height="73" rx="8" fill="var(--inset)" stroke="var(--rule)" />
          <line x1="51" y1="29" x2="239" y2="29" stroke="var(--input-rule)" strokeWidth="2" />
          <line x1="51" y1="29" x2={songs.length ? 239 : 145} y2="29" stroke="var(--accent)" strokeWidth="2" />
          <circle cx="51" cy="29" r="4" fill="var(--accent)" />
          <circle cx="239" cy="29" r="4" fill={songs.length ? "var(--accent)" : "var(--input-rule)"} />
          {blocked && <path d="M141 23v12m8 -12v12" stroke="var(--accent)" strokeWidth="2" />}
          <g fill="var(--ink)" fontSize="12" textAnchor="middle">
            <text x="51" y="54">Spot brief</text>
            {blocked && <text x="145" y="54">Brand ban</text>}
            <text x="239" y="54">{songs.length ? "Song fits" : "No song"}</text>
          </g>
        </svg>
      }
    >
      <CheckSwitch
        label="The spot bans a rival brand"
        isSelected={brandBanned}
        onChange={(checked) => {
          setBrandBanned(checked);
          reset();
        }}
      />
    </CheckLayout>
  );
}
