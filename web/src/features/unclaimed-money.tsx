import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { actions, verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "unclaimed-money";

const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function FeatureScreen({ job }: { job: Job }) {
  const [writer, setWriter] = useState("first");
  const { load, run, reset } = useRequest<number>();
  const total = load.status === "ready" ? load.value : undefined;
  const loading = load.status === "loading";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    void run(async (signal) => {
      const { writerSongIds, pool } = job.example;
      if (!Array.isArray(writerSongIds) || !Array.isArray(pool)) {
        throw new Error("The example payment records are unavailable.");
      }
      const otherSong = pool.map((entry) => (
        entry && typeof entry === "object" && !Array.isArray(entry) ? entry.id : undefined
      )).find((id): id is string => typeof id === "string" && !writerSongIds.includes(id));
      const check = await runJob(job.id, {
        writerSongIds: writer === "first" ? writerSongIds : otherSong ? [otherSong] : [],
        pool,
      }, signal);
      const result = check.sealed;
      if (!check.match || typeof result !== "number" || !Number.isFinite(result) || result < 0) {
        throw new Error("The unclaimed amount could not be confirmed.");
      }
      return result;
    });
  }

  return (
    <CheckLayout
      question="How much is this writer owed?"
      description="Look up the unclaimed royalty money that belongs to this writer."
      action={actions[featureId]}
      onSubmit={submit}
      load={load}
      answer={total !== undefined && dollars.format(total)}
      detail={total !== undefined && verdict(featureId, total).detail}
      chart={
        <svg aria-hidden="true" viewBox="0 0 300 18" width="100%" style={{ display: "block" }}>
          <path d="M0 9h114m72 0h114" stroke="var(--rule)" strokeWidth="2" />
          <path d="M123 6h54m-54 6h54" stroke={total === undefined ? "var(--input-rule)" : "var(--accent)"} strokeWidth="2" />
        </svg>
      }
    >
      <SampleSelect
        label="Example writer"
        value={writer}
        onChange={(value) => {
          setWriter(value);
          reset();
        }}
        options={[
          { id: "first", label: "Writer A" },
          { id: "second", label: "Writer B" },
        ]}
      />
    </CheckLayout>
  );
}
