import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "lawsuit";

export function FeatureScreen({ job }: { job: Job }) {
  const [comparison, setComparison] = useState("disputed");
  const { load, run, reset } = useRequest<number>();
  const loading = load.status === "loading";
  const score = load.status === "ready" ? load.value : null;
  const answer = score === null ? null : verdict(featureId, score);

  function compare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const second = comparison === "same" ? job.example.first : job.example.second;
    void run(async (signal) => {
      const result = await runJob(job.id, { ...job.example, second }, signal);
      if (!result.match) throw new Error("The two checks disagreed. Try again.");
      const value = result.plaintext;
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) {
        throw new Error("Signet returned an unreadable score. Try again.");
      }
      return value;
    });
  }

  return (
    <CheckLayout
      question="How close are these two songs?"
      description="Compare another recording with your label’s on a scale from 0 to 100."
      action="Compare the songs"
      onSubmit={compare}
      load={load}
      answer={answer?.headline}
      detail={"The score measures how similar the supplied musical details are."}
      chart={
        score !== null && (
          <svg
            role="meter"
            aria-label="Song closeness"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score}
            viewBox="0 0 320 55"
            style={{ display: "block", width: "100%" }}
          >
            <rect x="10" y="8" width="300" height="12" rx="6" fill="var(--rule)" />
            <rect x="10" y="8" width={3 * score} height="12" rx="6" fill="var(--accent)" />
            <circle cx={10 + 3 * score} cy="14" r="7" fill="var(--panel)" stroke="var(--accent)" strokeWidth="2" />
            <g fill="var(--muted)" fontSize="13">
              <text x="10" y="44">0</text>
              <text x="160" y="44" textAnchor="middle">50</text>
              <text x="310" y="44" textAnchor="end">100</text>
            </g>
          </svg>
        )
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <SampleSelect
        label="Second song"
        value={comparison}
        isDisabled={loading}
        onChange={(value) => {
          setComparison(value);
          reset();
        }}
        options={[
          { id: "disputed", label: "Recording in dispute" },
          { id: "same", label: "Your label’s recording again" },
        ]}
      />
    </CheckLayout>
  );
}
