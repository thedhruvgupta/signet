import { useState } from "react";
import { runJob, type Job, type Payload } from "../api";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { CheckSwitch } from "../ui/CheckControls";

export const featureId = "samples";

const alternateBassPart = [5, -5, 5];
type Comparison = { threshold: number; windows: { start: number; score: number; passes: boolean }[] };

export function FeatureScreen({ job }: { job: Job }) {
  const [alternateBass, setAlternateBass] = useState(false);
  const { load, run, reset } = useRequest<Comparison>();
  const result = load.status === "ready" ? load.value : undefined;
  const beat = Array.isArray(job.example.beat) ? job.example.beat : [];
  const bass = alternateBass ? alternateBassPart : Array.isArray(job.example.stem) ? job.example.stem : [];
  const found = result?.windows.some(window => window.passes);
  const bassLabel = alternateBass ? "Alternate bass pattern" : "Original bass pattern";

  function checkBeat() {
    const payload: Payload = { ...job.example, stem: bass, includeEvidence: true };
    void run(async signal => {
      const checked = await runJob(job.id, payload, signal);
      const comparison = checked.sealed as Partial<Comparison> | null;
      if (!checked.match || typeof comparison?.threshold !== "number" || !Array.isArray(comparison.windows)) {
        throw new Error("Signet could not confirm the result. Run the check again.");
      }
      return { threshold: comparison.threshold, windows: comparison.windows };
    });
  }

  return (
    <CheckLayout
      question="Is my sample in this beat?"
      description="This example compares short number patterns. Use the file check to compare your own recordings."
      action="Check beat"
      onSubmit={(event) => { event.preventDefault(); checkBeat(); }}
      load={load}
      idleMessage="Run the check to see how each section of the beat scores against the bass pattern."
      loadingMessage="Comparing the bass pattern with each section of the beat…"
      answer={result && (found ? "A section meets the match threshold" : "Every section falls below the match threshold")}
      detail={result && <>
        <p>Signet compares the bass pattern with {bass.length} beat values at a time, moving one value forward for each check. A score of {result.threshold}% or higher passes.</p>
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-[var(--rule)]">
            <th className="py-2 pr-2" scope="col">Beat section</th>
            <th className="py-2 pr-2" scope="col">Score</th>
            <th className="py-2" scope="col">Result</th>
          </tr></thead>
          <tbody>{result.windows.map(window => <tr key={window.start}>
            <td className="py-2 pr-2"><code>{beat.slice(window.start - 1, window.start - 1 + bass.length).join(", ")}</code></td>
            <td className="py-2 pr-2">{window.score}%</td>
            <td className="py-2">{window.passes ? "Match" : "Below threshold"}</td>
          </tr>)}</tbody>
        </table>
        <p className="quiet">Scores are rounded for display.</p>
      </>}
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <dl className="case-breakdown">
        <div><dt>Beat pattern</dt><dd><code>{beat.join(", ")}</code></dd></div>
        <div><dt>{bassLabel}</dt><dd><code>{bass.join(", ")}</code></dd></div>
      </dl>
      <CheckSwitch
        label="Check a different bass part"
        isSelected={alternateBass}
        onChange={(checked) => {
          setAlternateBass(checked);
          reset();
        }}
      />
      <a className="sample-link" href="#/jobs/samples">Compare your audio files</a>
    </CheckLayout>
  );
}
