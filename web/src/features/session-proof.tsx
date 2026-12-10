import { useState } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { CheckSwitch } from "../ui/CheckControls";

export const featureId = "session-proof";

type SessionAnswer = "in-master" | "absent";

export function FeatureScreen({ job }: { job: Job }) {
  const [alternate, setAlternate] = useState(false);
  const { load, run, reset } = useRequest<SessionAnswer>();
  const { id, example } = job;

  function check() {
    void run(async (signal) => {
      const { stemHashes, masterPartHashes } = example;
      if (!Array.isArray(stemHashes) || !stemHashes.length || !Array.isArray(masterPartHashes)) {
        throw new Error("The session example is incomplete.");
      }

      const result = await runJob(id, {
        stemHashes,
        masterPartHashes: alternate
          ? masterPartHashes.filter((part) => part !== stemHashes[0])
          : masterPartHashes,
      }, signal);

      if (!result.match || (result.sealed !== "in-master" && result.sealed !== "absent")) {
        throw new Error("The session result could not be confirmed.");
      }
      return result.sealed;
    });
  }

  const answer = load.status === "ready" ? verdict(featureId, load.value) : null;

  return (
    <CheckLayout
      question="Is this player on the master?"
      description="Check the player’s part without sharing the separate tracks."
      action="Check the master"
      onSubmit={(event) => { event.preventDefault(); check(); }}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <figure>
          <svg
            viewBox="0 0 260 94"
            width="360"
            height="130"
            style={{ display: "block", width: "100%", height: "auto", color: "var(--accent)" }}
            aria-hidden="true"
            focusable="false"
          >
            <rect x="1" y="1" width="258" height="92" rx="8" fill="var(--inset)" stroke="var(--rule)" />
            <path d="M20 31H240M20 63H240" stroke="var(--input-rule)" />
            <rect x="27" y="20" width="206" height="22" rx="4" fill="var(--panel)" stroke="var(--rule)" />
            <path d="M39 31h24l5-6 8 12 7-10 7 7 5-3h31l5-5 7 10 7-12 8 12 8-5h59"
              fill="none" stroke="var(--muted)" strokeWidth="1.5" strokeLinejoin="round" />
            <rect x="63" y="52" width="109" height="22" rx="4"
              fill={alternate ? "none" : "var(--panel)"} stroke="currentColor"
              strokeDasharray={alternate ? "4 4" : undefined} />
            {!alternate && (
              <path d="M73 63h20l5-4 5 8 7-12 6 13 6-8 6 3h34"
                fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
            )}
          </svg>
          <figcaption className="quiet">{alternate ? "Alternate edit" : "Original master"}</figcaption>
        </figure>
      }
    >
      <CheckSwitch label="Use alternate edit" isSelected={alternate}
        onChange={(selected) => { setAlternate(selected); reset(); }} />
    </CheckLayout>
  );
}
