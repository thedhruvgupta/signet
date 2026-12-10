import { Input, Label } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "royalties";

type Payout = { id: string; dollars: number };
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const rowHeight = 56;

function isPayout(value: unknown): value is Payout {
  return value !== null && typeof value === "object" &&
    "id" in value && typeof value.id === "string" &&
    "dollars" in value && typeof value.dollars === "number" &&
    Number.isFinite(value.dollars) && value.dollars >= 0;
}

function PayoutChart({ payouts }: { payouts: Payout[] }) {
  const highest = Math.max(...payouts.map((person) => person.dollars));
  const chartHeight = payouts.length * rowHeight;

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gridTemplateAreas: "'. axis' 'labels bars'", columnGap: "0.9rem" }}>
      <div
        aria-hidden="true"
        className="quiet"
        style={{ gridArea: "axis", display: "flex", justifyContent: "space-between", gap: "0.25rem", fontVariantNumeric: "tabular-nums" }}
      >
        <span>$0</span>
        {highest > 0 && <span style={{ overflowWrap: "anywhere", textAlign: "right" }}>{dollars.format(highest)}</span>}
      </div>
      <ul aria-label="Royalties owed in US dollars" style={{ gridArea: "labels", listStyle: "none", padding: 0 }}>
        {payouts.map((person, index) => (
          <li key={`${person.id}-${index}`} style={{ height: rowHeight, display: "grid", alignContent: "center" }}>
            <span title={person.id} style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {person.id}
            </span>
            <strong style={{ fontVariantNumeric: "tabular-nums", overflowWrap: "anywhere" }}>
              {dollars.format(person.dollars)}
            </strong>
          </li>
        ))}
      </ul>
      <svg
        width="100%"
        height={chartHeight}
        viewBox={`0 0 100 ${chartHeight}`}
        preserveAspectRatio="none"
        style={{ gridArea: "bars" }}
        aria-hidden="true"
      >
        {payouts.map((person, index) => {
          const y = index * rowHeight + (rowHeight - 16) / 2;
          const width = highest === 0 ? 0 : person.dollars / highest * 100;
          return (
            <g key={`${person.id}-${index}`}>
              <rect y={y} width="100" height="16" fill="var(--rule)" />
              <rect y={y} width={width} height="16" fill="var(--accent)" />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function FeatureScreen({ job }: { job: Job }) {
  const [units, setUnits] = useState(String(job.example.units ?? ""));
  const { load, run, reset } = useRequest<Payout[]>();
  const loading = load.status === "loading";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !event.currentTarget.reportValidity()) return;

    void run(async (signal) => {
      const result = await runJob(job.id, { ...job.example, units: Number(units) }, signal);
      if (!result.match) throw new Error("The two checks disagreed. Try again.");
      const payouts = result.plaintext;
      if (!Array.isArray(payouts) || !payouts.length || !payouts.every(isPayout)) {
        throw new Error("Signet couldn’t read the payments. Try again.");
      }
      return payouts;
    });
  }

  return (
    <CheckLayout
      question="What is each person owed?"
      description="Enter the number of units to calculate payments using the recorded shares and rates."
      action="Calculate payments"
      onSubmit={submit}
      load={load}
      answer={load.status === "ready" ? verdict(featureId, load.value).headline : undefined}
      chart={load.status === "ready" && <PayoutChart payouts={load.value} />}
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <div className="field">
        <Label htmlFor="royalty-units">Royalty units</Label>
        <Input
          id="royalty-units"
          type="number"
          inputMode="numeric"
          min={0}
          max={10_000_000}
          step={1}
          required
          value={units}
          onChange={(event) => {
            setUnits(event.currentTarget.value);
            reset();
          }}
        />
      </div>
    </CheckLayout>
  );
}
