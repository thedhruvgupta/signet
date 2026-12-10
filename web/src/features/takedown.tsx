import { useState } from "react";
import { runJob, type Job, type Payload } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { CheckSwitch } from "../ui/CheckControls";

export const featureId = "takedown";

type RecordingMatch = { status: "match"; bounceId: string } | { status: "no-match"; bounceId: null };

export function FeatureScreen({ job }: { job: Job }) {
  const [spedUp, setSpedUp] = useState(true);
  const { load, run, reset } = useRequest<RecordingMatch>();
  const result = load.status === "ready" ? load.value : undefined;
  const version = result?.bounceId === "original" ? "Original master"
    : result?.bounceId === "bounce-v2" ? "Version 2 mix" : result?.bounceId && "Another mix";
  const answer = result && verdict(job.id, {
    ...result,
    bounceId: result.bounceId === "bounce-v2" ? "your version 2 mix" : result.bounceId,
  }).headline.replace("This upload", spedUp ? "This sped-up clip" : "This normal-speed clip");

  function checkUpload() {
    void run(async (signal) => {
      const payload: Payload = { ...job.example };
      if (!spedUp) {
        const clip = job.example.upload as [number, number][];
        const start = clip[0][0];
        // The example runs at 80% of its original duration.
        payload.upload = clip.map(([time, pitch]) => [
          Math.round((start + (time - start) / 0.8) * 100) / 100,
          pitch,
        ]);
      }
      const checked = await runJob(job.id, payload, signal);
      const match = checked.sealed as RecordingMatch | null;
      if (!checked.match || !match || !(
        (match.status === "match" && typeof match.bounceId === "string") ||
        (match.status === "no-match" && match.bounceId === null)
      )) throw new Error("The checks could not confirm an answer.");
      return match;
    });
  }

  return (
    <CheckLayout
      question="Is this upload mine?"
      description="Compare the YouTube clip with your master and second mix."
      action="Check upload"
      onSubmit={(event) => { event.preventDefault(); checkUpload(); }}
      load={load}
      answer={answer}
      chart={
        <svg
          viewBox="0 0 290 98"
          width="100%"
          style={{ maxWidth: "24rem" }}
          role="img"
          aria-label={`${spedUp ? "Sped-up clip" : "Normal-speed clip"}. ${version ?? "No recording matched"}.`}
        >
          <rect x="1" y="1" width="288" height="96" rx="8" fill="var(--inset)" stroke="var(--rule)" />
          <g fill="var(--ink)" fontSize="13">
            <text x="16" y="25">YouTube clip</text>
            <text x="166" y="25">{version ?? "No match"}</text>
          </g>
          <g fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d={spedUp ? "M16 54h10l6 -12 8 22 7 -10h12" : "M16 54h15l9 -12 13 22 11 -10h15"} />
            {version && <path d="M92 54h58m-6 -6 6 6 -6 6M166 54h15l9 -12 13 22 11 -10h15" />}
          </g>
          <text x="16" y="82" fill="var(--muted)" fontSize="12">{spedUp ? "Sped up" : "Normal speed"}</text>
        </svg>
      }
    >
      <CheckSwitch
        label="The clip is sped up"
        isSelected={spedUp}
        onChange={(checked) => {
          setSpedUp(checked);
          reset();
        }}
      />
    </CheckLayout>
  );
}
