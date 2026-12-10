import { useState } from "react";
import { runJob, type Job, type Payload } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { CheckSwitch } from "../ui/CheckControls";

export const featureId = "samples";

const alternateBassPart = [5, -5, 5];

export function FeatureScreen({ job }: { job: Job }) {
  const [alternateBass, setAlternateBass] = useState(false);
  const { load, run, reset } = useRequest<"contains" | "absent">();
  const result = load.status === "ready" ? load.value : undefined;
  const found = result === "contains";
  const bassLabel = alternateBass ? "Alternate bass part" : "Original bass part";
  const answer = result && verdict(job.id, result).headline.replace("Your stem", "Your bass part");

  function checkBeat() {
    const payload: Payload = {
      ...job.example,
      stem: alternateBass ? alternateBassPart : job.example.stem,
    };
    void run(async (signal) => {
      const checked = await runJob(job.id, payload, signal);
      if (!checked.match || (checked.sealed !== "contains" && checked.sealed !== "absent")) {
        throw new Error("The checks could not confirm an answer.");
      }
      return checked.sealed;
    });
  }

  return (
    <CheckLayout
      question="Is my sample in this beat?"
      description="You think a producer sampled your bass part. Check the beat before it comes out."
      action="Check beat"
      onSubmit={(event) => { event.preventDefault(); checkBeat(); }}
      load={load}
      answer={answer}
      chart={
        <svg
          viewBox="0 0 290 100"
          width="100%"
          style={{ maxWidth: "24rem" }}
          role="img"
          aria-label={`${bassLabel}. ${found ? "Found in the beat" : "No match in the beat"}.`}
        >
          <rect x="1" y="1" width="288" height="98" rx="8" fill="var(--inset)" stroke="var(--rule)" />
          <rect x="13" y="14" width="264" height="28" rx="4" fill="var(--panel)" stroke="var(--input-rule)" />
          <rect x="13" y="58" width="264" height="28" rx="4" fill="var(--panel)" stroke="var(--input-rule)" />
          <g fill="var(--ink)" fontSize="12">
            <text x="24" y="32">Beat</text>
            <text x="24" y="76">{bassLabel}</text>
          </g>
          <line x1="196" y1="32" x2="196" y2="68" stroke={found ? "var(--accent)" : "var(--input-rule)"} strokeWidth="2" strokeDasharray={found ? undefined : "3 4"} />
          <circle cx="196" cy="28" r="4" fill="var(--accent)" />
          <circle cx="196" cy="72" r="4" fill={found ? "var(--accent)" : "var(--input-rule)"} />
          <text x="209" y="76" fontSize="12" fill="var(--muted)">{found ? "Found" : "No match"}</text>
        </svg>
      }
    >
      <CheckSwitch
        label="Check a different bass part"
        isSelected={alternateBass}
        onChange={(checked) => {
          setAlternateBass(checked);
          reset();
        }}
      />
    </CheckLayout>
  );
}
