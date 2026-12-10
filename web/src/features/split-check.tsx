import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { actions, verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "split-check";

type SplitResult = { outcome: "balanced" | "unbalanced"; total: number };

export function FeatureScreen({ job }: { job: Job }) {
  const [sheet, setSheet] = useState("complete");
  const { load, run, reset } = useRequest<SplitResult>();
  const result = load.status === "ready" ? load.value : undefined;
  const answer = result && verdict(featureId, result.outcome);
  const loading = load.status === "loading";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    void run(async (signal) => {
      const original = job.example.percents;
      if (!Array.isArray(original) || !original.length || !original.every((share) => typeof share === "number")) {
        throw new Error("The example split sheet is unavailable.");
      }
      const percents = sheet === "missing" ? [...original.slice(0, -1), 0] : original;
      const check = await runJob(job.id, { percents }, signal);
      const outcome = check.sealed;
      if (!check.match || (outcome !== "balanced" && outcome !== "unbalanced")) {
        throw new Error("The split could not be confirmed.");
      }
      const total = percents.reduce((sum, share) => sum + Math.round(share * 100), 0) / 100;
      return { outcome, total };
    });
  }

  return (
    <CheckLayout
      question="Do the splits add up?"
      description="Check whether the writers’ shares add up to a full song."
      action={actions[featureId]}
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <figure style={{ display: "grid", gap: "0.4rem", margin: 0 }}>
          <svg aria-hidden="true" viewBox="0 0 300 24" width="100%" style={{ display: "block" }}>
            <rect width="300" height="24" rx="6" fill="var(--rule)" />
            {result && <rect width={Math.min(result.total, 100) * 3} height="24" rx="6" fill="var(--accent)" />}
            <path d="M75 3v18m75-18v18m75-18v18" fill="none" stroke="var(--panel)" strokeWidth="2" />
          </svg>
          <figcaption style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", color: "var(--muted)" }}>
            <span>{result ? `${result.total}% entered` : "0%"}</span>
            <span>100% target</span>
          </figcaption>
        </figure>
      }
    >
      <SampleSelect
        label="Example split sheet"
        value={sheet}
        onChange={(value) => {
          setSheet(value);
          reset();
        }}
        options={[
          { id: "complete", label: "All shares entered" },
          { id: "missing", label: "One share missing" },
        ]}
      />
    </CheckLayout>
  );
}
