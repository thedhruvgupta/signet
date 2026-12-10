import { Input, Label } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "catalog-loan";

const streamsFormat = new Intl.NumberFormat("en-US");
const dollarsFormat = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function FeatureScreen({ job }: { job: Job }) {
  const [streams, setStreams] = useState(String(job.example.monthlyStreams ?? ""));
  const { load, run, reset } = useRequest<number>();
  const loading = load.status === "loading";
  const offer = load.status === "ready" ? load.value : null;
  const answer = offer === null ? null : verdict(featureId, offer);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    void run(async (signal) => {
      const result = await runJob(job.id, { monthlyStreams: Number(streams) }, signal);
      if (!result.match || typeof result.sealed !== "number" || !Number.isFinite(result.sealed)) {
        throw new Error("We couldn’t confirm the loan offer. Try again.");
      }
      return result.sealed;
    });
  }

  return (
    <CheckLayout
      question="What will the bank offer?"
      description="See what a bank might offer based on one month of streams."
      action="Price the loan"
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 rounded-[var(--radius-control)] bg-[var(--inset)] px-3 py-5 sm:gap-4 sm:px-4">
          <div>
            <p className="quiet">Monthly streams</p>
            <p className="mt-1 text-xl font-semibold tabular-nums [overflow-wrap:anywhere]">
              {streamsFormat.format(Number(streams))}
            </p>
          </div>
          <svg aria-hidden="true" viewBox="0 0 40 24" className="w-7 text-[var(--muted)] sm:w-10" fill="none">
            <path d="M3 12h32m-8-7 8 7-8 7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div>
            <p className="quiet">Loan offer</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-[var(--accent)] [overflow-wrap:anywhere]">
              {offer !== null && dollarsFormat.format(offer)}
            </p>
          </div>
        </div>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <div className="field">
        <Label htmlFor="loan-streams">Monthly streams</Label>
        <Input
          id="loan-streams"
          type="number"
          inputMode="numeric"
          min={0}
          max={10_000_000}
          step={1}
          required
          disabled={loading}
          value={streams}
          onChange={(event) => {
            setStreams(event.target.value);
            reset();
          }}
        />
      </div>
    </CheckLayout>
  );
}
