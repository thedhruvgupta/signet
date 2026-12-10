import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "voice-clone";

export function FeatureScreen({ job }: { job: Job }) {
  const [sample, setSample] = useState("posted");
  const { load, run, reset } = useRequest<"clone" | "human">();
  const outcome = load.status === "ready" ? load.value : null;
  const answer = outcome ? verdict(featureId, outcome) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = sample === "posted" ? job.example : { ...job.example, upload: [1, 5] };

    void run(async (signal) => {
      const result = await runJob(job.id, payload, signal);
      if (!result.match) throw new Error("The two checks disagreed. Run the check again.");
      if (result.plaintext !== "clone" && result.plaintext !== "human") {
        throw new Error("The comparison result could not be read. Run the check again.");
      }
      return result.plaintext;
    });
  }

  return (
    <CheckLayout
      question="Does this vocal sound like the artist?"
      description="Compare a sample vocal with the artist’s reference voice."
      action="Compare the vocal"
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={"The check measures voice similarity. Who sang it and how it was made are still unknown."}
      chart={
        <figure className="m-0 rounded-[var(--radius-control)] bg-[var(--inset)] px-3 py-2" aria-hidden="true">
          <svg width="100%" height="40" viewBox="0 0 240 40">
            <path
              d={outcome === "human" ? "M54 20H101M139 20H186" : "M54 20H186"}
              stroke={outcome === "clone" ? "var(--accent)" : "var(--muted)"}
              strokeDasharray={outcome ? undefined : "3 5"}
              strokeWidth="2"
            />
            <circle cx="44" cy="20" r="9" fill="var(--muted)" />
            <circle cx="196" cy="20" r="9" fill={outcome === "clone" ? "var(--accent)" : "var(--muted)"} />
          </svg>
          <figcaption className="quiet mx-auto flex max-w-64 justify-between gap-3">
            <span>Artist reference</span>
            <span className="text-right">Selected vocal</span>
          </figcaption>
        </figure>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <SampleSelect
        label="Sample vocal"
        value={sample}
        onChange={(value) => {
          setSample(value);
          reset();
        }}
        options={[
          { id: "posted", label: "Posted clip" },
          { id: "alternate", label: "Alternate clip" },
        ]}
      />
    </CheckLayout>
  );
}
