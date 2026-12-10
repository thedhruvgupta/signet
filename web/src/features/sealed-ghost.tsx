import { useState } from "react";
import { runJob, type Job } from "../api";
import { verdict, type Spoken } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { CheckSwitch } from "../ui/CheckControls";

export const featureId = "sealed-ghost";

const sealedCredit = verdict(featureId, "sealed");

export function FeatureScreen({ job }: { job: Job }) {
  const [dispute, setDispute] = useState(false);
  const { load, run, reset } = useRequest<Spoken>();
  const { id, example } = job;

  function check() {
    void run(async (signal) => {
      const result = await runJob(id, { writerName: example.writerName, dispute }, signal);
      if (!result.match || typeof result.sealed !== "string" || !result.sealed.trim() ||
          (dispute ? result.sealed === "sealed" : result.sealed !== "sealed")) {
        throw new Error("The credit could not be confirmed.");
      }
      return dispute ? verdict(featureId, result.sealed) : sealedCredit;
    });
  }

  const revealed = dispute && load.status === "ready";
  const answer = load.status === "ready" ? load.value : undefined;

  return (
    <CheckLayout
      question="Who is the hidden writer?"
      description="See the writer’s credit when there’s a dispute."
      action="Check writer credit"
      onSubmit={(event) => { event.preventDefault(); check(); }}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <svg
          viewBox="0 0 384 108"
          width="384"
          height="108"
          style={{ display: "block", width: "100%", height: "auto", maxHeight: "9rem", color: "var(--accent)" }}
          aria-hidden="true"
          focusable="false"
        >
          <rect x="1" y="1" width="382" height="106" rx="8" fill="var(--inset)" stroke="var(--rule)" />
          <g fill="var(--panel)" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            {revealed ? (
              <>
                <path d="M151 55l41-31 41 31v29h-82z" />
                <rect x="162" y="33" width="60" height="42" rx="3" />
                <path d="M173 44h38m-38 8h27" fill="none" />
                <path d="M151 55l41 17 41-17v29h-82z" />
              </>
            ) : (
              <>
                <rect x="151" y="30" width="82" height="48" rx="4" />
                <path d="M152 33l40 23 40-23M152 75l25-27m55 27l-25-27" fill="none" />
                <circle cx="192" cy="56" r="10" fill="var(--accent)" />
              </>
            )}
          </g>
        </svg>
      }
    >
      <CheckSwitch label="There’s a dispute" isSelected={dispute}
        onChange={(selected) => { setDispute(selected); reset(); }} />
    </CheckLayout>
  );
}
