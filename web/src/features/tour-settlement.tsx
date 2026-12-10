import { Input, Label } from "@heroui/react";
import { useId, useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "tour-settlement";

const maxGross = 1_000_000_000;
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

type Settlement = {
  gross: number;
  guarantee: number;
  share: number;
  payout: number;
};

function SettlementChart({ gross, guarantee, share, payout }: Settlement) {
  const max = Math.max(gross, guarantee, share) || 1;
  const rows = [
    { label: "Show gross", amount: gross, determinesPayout: false },
    { label: "Guaranteed minimum", amount: guarantee, determinesPayout: guarantee === payout },
    { label: "Share of gross", amount: share, determinesPayout: share === payout },
  ];

  return (
    <figure className="m-0 grid gap-3">
      <figcaption className="quiet">The artist gets the larger of the guarantee and the share of gross.</figcaption>
      <dl className="grid gap-3">
        {rows.map(({ label, amount, determinesPayout }) => (
          <div key={label} className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1">
            <dt className="text-sm">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{usd.format(amount)}</dd>
            <svg aria-hidden="true" className="col-span-2 block" width="100%" height="9">
              <rect width="100%" height="9" rx="2" fill="var(--rule)" />
              <rect width={`${amount / max * 100}%`} height="9" rx="2"
                fill={determinesPayout ? "var(--accent)" : "var(--muted)"} />
            </svg>
          </div>
        ))}
      </dl>
    </figure>
  );
}

export function FeatureScreen({ job }: { job: Job }) {
  const fieldId = useId();
  const { gross: exampleGross, guarantee, versusPercent } = job.example;
  const [grossInput, setGrossInput] = useState(() => typeof exampleGross === "number" ? String(exampleGross) : "");
  const [fieldError, setFieldError] = useState("");
  const { load, run, reset } = useRequest<Settlement>();
  const loading = load.status === "loading";
  const answer = load.status === "ready" ? verdict(featureId, load.value.payout) : null;
  const hasTerms = typeof guarantee === "number" && typeof versusPercent === "number";

  function settleShow(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !hasTerms) return;

    const gross = Number(grossInput);
    const grossCents = Math.round(gross * 100);
    if (!grossInput.trim() || !Number.isFinite(gross) || gross < 0 || gross > maxGross || grossCents / 100 !== gross) {
      setFieldError("Enter an amount from $0 to $1 billion, with up to two decimal places.");
      return;
    }

    // Match the server's cent rounding for the comparison bar. The payout comes from Signet.
    const shareHundredths = Math.round(versusPercent * 100);
    const share = Math.floor((grossCents * shareHundredths + 5_000) / 10_000) / 100;
    void run(async (signal) => {
      const result = await runJob(job.id, { gross, guarantee, versusPercent }, signal);
      if (!result.match || typeof result.sealed !== "number" || !Number.isFinite(result.sealed)) {
        throw new Error("Couldn’t confirm the artist’s cut.");
      }
      return { gross, guarantee, share, payout: result.sealed };
    });
  }

  return (
    <CheckLayout
      question="What does the artist get for the show?"
      description="Compare the promised minimum with the artist’s percentage of show revenue."
      action="Calculate the artist’s cut"
      onSubmit={settleShow}
      noValidate
      isDisabled={!hasTerms}
      load={load}
      answer={answer?.headline}
      chart={load.status === "ready" && <SettlementChart {...load.value} />}
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      {hasTerms ? (
        <dl className="grid grid-cols-2 gap-3">
          <div><dt className="quiet">Guarantee</dt><dd className="font-semibold tabular-nums">{usd.format(guarantee)}</dd></div>
          <div><dt className="quiet">Share of gross</dt><dd className="font-semibold tabular-nums">{versusPercent}%</dd></div>
        </dl>
      ) : <p className="field-error" role="alert">The guarantee and percentage are unavailable.</p>}
      <div className="field">
        <Label htmlFor={fieldId}>Show gross in US dollars</Label>
        <Input
          id={fieldId}
          type="number"
          inputMode="decimal"
          min={0}
          max={maxGross}
          step="0.01"
          required
          disabled={loading}
          value={grossInput}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={`${fieldId}-hint${fieldError ? ` ${fieldId}-error` : ""}`}
          onChange={(event) => {
            setGrossInput(event.target.value);
            setFieldError("");
            reset();
          }}
        />
        <p className="quiet" id={`${fieldId}-hint`}>Total show revenue before expenses.</p>
        {fieldError && <p className="field-error" id={`${fieldId}-error`} role="alert">{fieldError}</p>}
      </div>
    </CheckLayout>
  );
}
