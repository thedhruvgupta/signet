import { Input, Label } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "royalty-audit";

type Audit = "underpaid" | "correct";
const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export function FeatureScreen({ job }: { job: Job }) {
  const [total, setTotal] = useState(String(job.example.statementTotal ?? ""));
  const { load, run, reset } = useRequest<{ audit: Audit; total: number }>();
  const loading = load.status === "loading";
  const checked = load.status === "ready" ? load.value : undefined;
  const audit = checked?.audit;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !event.currentTarget.reportValidity()) return;
    const statementTotal = Number(total);

    void run(async (signal) => {
      const result = await runJob(job.id, { ...job.example, statementTotal }, signal);
      if (!result.match) throw new Error("The two checks disagreed. Try again.");
      if (result.plaintext !== "underpaid" && result.plaintext !== "correct") {
        throw new Error("Signet couldn’t read the audit result. Try again.");
      }
      return { audit: result.plaintext, total: statementTotal };
    });
  }

  return (
    <CheckLayout
      question="Is this royalty statement short?"
      description="Compare the amount on the statement with what the stream report says is owed."
      action="Check statement"
      onSubmit={submit}
      load={load}
      answer={checked && (checked.audit === "underpaid" ? verdict(featureId, checked.audit).headline : "The statement covers what’s owed.")}
      detail={checked?.audit === "underpaid" && "Ask the payer to review the statement."}
      chart={
        checked && (
          <div style={{ display: "grid", gap: "0.5rem", marginTop: "0.4rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem" }}>
              <span>Statement total</span>
              <strong style={{ fontVariantNumeric: "tabular-nums" }}>{dollars.format(checked.total)}</strong>
            </div>
            <svg width="100%" height="10" viewBox="0 0 200 10" preserveAspectRatio="none" aria-hidden="true">
              <rect width="98" height="10" fill={audit === "underpaid" ? "var(--accent)" : "var(--rule)"} />
              <rect x="102" width="98" height="10" fill={audit === "correct" ? "var(--accent)" : "var(--rule)"} />
            </svg>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.5rem", color: "var(--muted)" }}>
              <span style={{ fontWeight: audit === "underpaid" ? 650 : 400 }}>Short</span>
              <span style={{ fontWeight: audit === "correct" ? 650 : 400 }}>Covered</span>
            </div>
          </div>
        )
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <div className="field">
        <Label htmlFor="audit-total">Statement total (USD)</Label>
        <Input
          id="audit-total"
          type="number"
          inputMode="decimal"
          min={0}
          max={1_000_000_000}
          step={0.01}
          required
          value={total}
          onChange={(event) => {
            setTotal(event.currentTarget.value);
            reset();
          }}
        />
      </div>
    </CheckLayout>
  );
}
