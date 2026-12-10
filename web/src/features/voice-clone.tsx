import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "voice-clone";

type Comparison = { score: number; threshold: number; passes: boolean };

export function FeatureScreen({ job }: { job: Job }) {
  const [sample, setSample] = useState("posted");
  const { load, run, reset } = useRequest<Comparison>();
  const result = load.status === "ready" ? load.value : undefined;
  const reference = Array.isArray(job.example.voiceprint) ? job.example.voiceprint : [];
  const selected = sample === "alternate" ? [1, 5] : Array.isArray(job.example.upload) ? job.example.upload : [];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const payload = { ...job.example, upload: selected, includeEvidence: true };

    void run(async signal => {
      const checked = await runJob(job.id, payload, signal);
      const comparison = checked.sealed as Partial<Comparison> | null;
      if (!checked.match || typeof comparison?.score !== "number" ||
          typeof comparison.threshold !== "number" || typeof comparison.passes !== "boolean") {
        throw new Error("Signet could not confirm the result. Run the check again.");
      }
      return { score: comparison.score, threshold: comparison.threshold, passes: comparison.passes };
    });
  }

  return (
    <CheckLayout
      question="How close are these voice profiles?"
      description="This example uses two made-up number patterns. Use the file check to look for reuse of a real vocal take."
      action="Compare the vocal"
      onSubmit={submit}
      load={load}
      idleMessage="Run the check to see the similarity score and the cutoff it uses."
      loadingMessage="Comparing the two sample profiles…"
      answer={result && (result.passes ? "The sample profiles meet the similarity cutoff" : "The sample profiles fall below the cutoff")}
      detail={result && <>
        <dl className="case-breakdown">
          <div><dt>Similarity score</dt><dd>{result.score}%</dd></div>
          <div><dt>Required score</dt><dd>{result.threshold}%</dd></div>
        </dl>
        <p>Signet compares how the numbers rise and fall relative to each other. Singer identity and AI origin need separate evidence.</p>
      </>}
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
      <dl className="case-breakdown">
        <div><dt>Reference pattern</dt><dd><code>{reference.join(", ")}</code></dd></div>
        <div><dt>Selected pattern</dt><dd><code>{selected.join(", ")}</code></dd></div>
      </dl>
      <a className="sample-link" href="#/jobs/voice-clone">Compare your audio files</a>
    </CheckLayout>
  );
}
