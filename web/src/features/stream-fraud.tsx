import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "stream-fraud";

export function FeatureScreen({ job }: { job: Job }) {
  const [report, setReport] = useState("burst");
  const { load, run, reset } = useRequest<"bot" | "human">();
  const plays = Number(job.example.plays);
  const payload = report === "burst" ? job.example : {
    ...job.example,
    uniqueListeners: 70,
    meanGapSeconds: 40,
  };
  const listeners = Number(payload.uniqueListeners);
  const gap = Number(payload.meanGapSeconds);
  const answer = load.status === "ready" ? verdict(featureId, load.value) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async (signal) => {
      const result = await runJob(job.id, payload, signal);
      if (!result.match) throw new Error("The two checks disagreed. Run the check again.");
      if (result.plaintext !== "bot" && result.plaintext !== "human") {
        throw new Error("The stream result could not be read. Run the check again.");
      }
      return result.plaintext;
    });
  }

  return (
    <CheckLayout
      question="Do these plays look like a bot?"
      description="Check how many people listened and how close together the plays came in."
      action="Check these plays"
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={
        load.status === "ready" && (load.value === "bot"
          ? "Ask the distributor to review the play report."
          : "This report passed the play pattern check.")
      }
      chart={
        <dl className="grid gap-3 tabular-nums">
          {[{ label: "Plays", value: plays, color: "var(--muted)" },
            { label: "Different listeners", value: listeners, color: "var(--accent)" }].map((item) => (
            <div key={item.label} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
              <dt>{item.label}</dt>
              <dd className="font-semibold">{item.value.toLocaleString("en-US")}</dd>
              <svg className="col-span-2 block w-full" height="10" viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">
                <rect width={plays > 0 ? (item.value / plays) * 100 : 0} height="10" fill={item.color} />
              </svg>
            </div>
          ))}
          <div className="flex flex-wrap justify-between gap-x-2 border-t border-[var(--rule)] pt-2">
            <dt>Average time between plays</dt>
            <dd>{gap.toLocaleString("en-US")} seconds</dd>
          </div>
        </dl>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <SampleSelect
        label="Sample report"
        value={report}
        onChange={(value) => {
          setReport(value);
          reset();
        }}
        options={[
          { id: "burst", label: "Rapid burst of plays" },
          { id: "steady", label: "Plays spread out" },
        ]}
      />
    </CheckLayout>
  );
}
