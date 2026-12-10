import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "ai-training";

const alternateSets: Record<string, string[]> = { short: ["m1"], other: ["m3"] };

export function FeatureScreen({ job }: { job: Job }) {
  const [trainingSet, setTrainingSet] = useState("full");
  const { load, run, reset } = useRequest<string[]>();
  const loading = load.status === "loading";
  const masterIds = Array.isArray(job.example.masterIds) ? job.example.masterIds : [];
  const total = new Set(masterIds).size;
  const found = load.status === "ready" ? load.value.length : 0;
  const answer = load.status === "ready"
    ? verdict(featureId, load.value.map((id) => id.replace(/^m(\d+)$/, "Master $1")))
    : null;

  function checkTrainingSet(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const trainingSetIds = alternateSets[trainingSet] ?? job.example.trainingSetIds;
    void run(async (signal) => {
      const result = await runJob(job.id, { ...job.example, trainingSetIds }, signal);
      if (!result.match) throw new Error("The two checks disagreed. Try again.");
      const matches = result.plaintext;
      if (!Array.isArray(matches) || !matches.every((id) => typeof id === "string" && masterIds.includes(id)) ||
        new Set(matches).size !== matches.length) {
        throw new Error("Signet returned an unreadable list. Try again.");
      }
      return matches;
    });
  }

  return (
    <CheckLayout
      question="Is my music in their training set?"
      description="Check which of your label’s master recordings appear on a model maker’s sample list."
      action="Check the training set"
      onSubmit={checkTrainingSet}
      load={load}
      answer={answer?.headline}
      detail={<>{found} of {total} masters found on the supplied list.</>}
      chart={
        <figure>
          <svg aria-hidden="true" viewBox="0 0 320 28" style={{ display: "block", width: "100%" }}>
            <rect x="0" y="4" width="320" height="20" rx="5" fill="var(--rule)" />
            <rect x="0" y="4" width={total ? 320 * found / total : 0} height="20" rx="5" fill="var(--accent)" />
          </svg>
          <figcaption className="quiet">The check compares recording IDs from both lists.</figcaption>
        </figure>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <SampleSelect
        label="Sample list supplied by the model maker"
        value={trainingSet}
        isDisabled={loading}
        onChange={(value) => {
          setTrainingSet(value);
          reset();
        }}
        options={[
          { id: "full", label: "Original training list" },
          { id: "short", label: "Shorter training list" },
          { id: "other", label: "Separate training list" },
        ]}
      />
    </CheckLayout>
  );
}
