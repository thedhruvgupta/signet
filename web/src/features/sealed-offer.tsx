import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { actions, verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "sealed-offer";

type OfferResult = "deal" | "no-deal";

export function FeatureScreen({ job }: { job: Job }) {
  const [offer, setOffer] = useState("original");
  const { load, run, reset } = useRequest<OfferResult>();
  const outcome = load.status === "ready" ? load.value : undefined;
  const answer = outcome && verdict(featureId, outcome);
  const loading = load.status === "loading";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    void run(async (signal) => {
      const { artistMinimum, labelMaximum } = job.example;
      if (typeof artistMinimum !== "number" || typeof labelMaximum !== "number") {
        throw new Error("The example offer is unavailable.");
      }
      const check = await runJob(job.id, {
        artistMinimum,
        labelMaximum: offer === "lower" ? Math.floor(labelMaximum * 50) / 100 : labelMaximum,
      }, signal);
      const result = check.sealed;
      if (!check.match || (result !== "deal" && result !== "no-deal")) {
        throw new Error("The offer could not be confirmed.");
      }
      return result;
    });
  }

  return (
    <CheckLayout
      question="Can we make this deal?"
      description="Check whether the sample offer meets the artist’s asking price. The answer shows whether the ranges overlap."
      action={actions[featureId]}
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <figure style={{ display: "grid", gap: "0.3rem", margin: 0, maxWidth: "28rem" }}>
          <svg aria-hidden="true" viewBox="0 0 300 76" width="100%" style={{ display: "block" }}>
            <g fill="var(--inset)" stroke="var(--input-rule)" strokeWidth="2">
              <rect x="4" y="12" width="88" height="52" rx="6" />
              <rect x="208" y="12" width="88" height="52" rx="6" />
              <path d="m5 19 43 27 43-27m118 0 43 27 43-27" fill="none" />
            </g>
            {outcome === "deal" ? (
              <path d="M94 38h112" stroke="var(--accent)" strokeWidth="4" />
            ) : (
              <path d="M94 38h38m36 0h38" stroke="var(--input-rule)" strokeWidth="4" strokeDasharray="4 3" />
            )}
          </svg>
          <figcaption style={{ display: "flex", justifyContent: "space-between", paddingInline: "8%", color: "var(--muted)" }}>
            <span>Artist</span><span>Label</span>
          </figcaption>
        </figure>
      }
    >
      <SampleSelect
        label="Example label offer"
        value={offer}
        onChange={(value) => {
          setOffer(value);
          reset();
        }}
        options={[
          { id: "original", label: "Opening offer" },
          { id: "lower", label: "Lower offer" },
        ]}
      />
    </CheckLayout>
  );
}
