import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "mastering";

const choices = [
  { id: "flat", label: "Flat" },
  { id: "warm", label: "Warm" },
  { id: "bright", label: "Bright" },
] as const;

const mixes = [
  { id: "original", label: "Original example mix" },
  { id: "balanced", label: "Balanced mix", clip: [5, 5, 5] },
  { id: "treble", label: "Treble-heavy mix", clip: [5, 7, 8] },
];

export function FeatureScreen({ job }: { job: Job }) {
  const [mix, setMix] = useState(mixes[0].id);
  const { load, run, reset } = useRequest<string>();
  const loading = load.status === "loading";
  const winner = load.status === "ready" ? load.value : null;
  const answer = winner ? verdict(featureId, winner) : null;
  const presets = job.example.presets as { id: string; gains: number[] }[];
  const gainScale = Math.max(1, ...presets.flatMap(({ gains }) => gains.map(Math.abs)));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const clip = mixes.find((option) => option.id === mix)?.clip ?? job.example.clip;
    void run(async (signal) => {
      const result = await runJob(job.id, { clip, presets }, signal);
      const matched = choices.find((choice) => choice.id === result.sealed);
      if (!result.match || !matched) {
        throw new Error("We couldn’t confirm the winning preset. Try again.");
      }
      return matched.id;
    });
  }

  return (
    <CheckLayout
      question="Which master should we use?"
      description="Find which preset best balances the bass, mids, and treble in a mix."
      action="Find the best preset"
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <ul className="divide-y divide-[var(--rule)] rounded-[var(--radius-control)] border border-[var(--rule)]">
          {choices.map(({ id, label }) => {
            const gains = presets.find((preset) => preset.id === id)?.gains ?? [];
            const points = gains.map((gain, index) => `${6 + index * 50},${16 - gain / gainScale * 10}`).join(" ");
            const selected = id === winner;
            return (
              <li key={id} className={`flex min-h-12 items-center justify-between gap-3 px-3 py-2 ${selected ? "bg-[var(--inset)] text-[var(--accent)]" : ""}`}>
                <span className="font-semibold">{label}</span>
                <svg aria-hidden="true" viewBox="0 0 112 32" className="w-24 shrink-0" fill="none">
                  <path d="M6 16h100" stroke="var(--input-rule)" strokeDasharray="3 3" />
                  <polyline points={points} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </li>
            );
          })}
        </ul>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <SampleSelect
        label="Sample mix"
        value={mix}
        isDisabled={loading}
        onChange={(value) => {
          setMix(value);
          reset();
        }}
        options={mixes}
      />
    </CheckLayout>
  );
}
