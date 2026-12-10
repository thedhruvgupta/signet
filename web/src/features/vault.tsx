import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { CheckSwitch } from "../ui/CheckControls";

export const featureId = "vault";

export function FeatureScreen({ job }: { job: Job }) {
  const [heirMode, setHeirMode] = useState(job.example.heirMode === true);
  const { load, run, reset } = useRequest<string[]>();
  const answer = load.status === "ready" ? verdict(featureId, load.value) : null;
  const query = Array.isArray(job.example.query) ? job.example.query.join(", ") : "";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void run(async (signal) => {
      const result = await runJob(job.id, { ...job.example, heirMode }, signal);
      if (!result.match) throw new Error("The two checks disagreed. Run the check again.");
      if (!Array.isArray(result.plaintext) || !result.plaintext.every((title) => typeof title === "string")) {
        throw new Error("The song list could not be read. Run the check again.");
      }
      return result.plaintext;
    });
  }

  return (
    <CheckLayout
      question="Which songs can leave the vault?"
      description="Check which unreleased songs match the search and meet the release rule."
      action="Check the vault"
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={
        <>
          {load.status === "ready" && load.value.length > 0 && heirMode && (
            <p>Each listed song matches the search and has at least two approvals.</p>
          )}
          <p>This check leaves every recording in the vault.</p>
        </>
      }
      chart={
        <figure className="m-0 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-control)] bg-[var(--inset)] px-3 py-2">
          <svg width="70" height="24" viewBox="0 0 70 24" aria-hidden="true">
            {[12, 35, 58].map((x, index) => (
              <circle
                key={x}
                cx={x}
                cy="12"
                r="7"
                fill={heirMode && index < 2 ? "var(--accent)" : "none"}
                stroke={heirMode && index < 2 ? "var(--accent)" : "var(--muted)"}
                strokeWidth="1.5"
              />
            ))}
          </svg>
          <figcaption className="quiet">
            {heirMode ? "Two approvals needed per song" : "Heir approval rule off"}
          </figcaption>
        </figure>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <p className="quiet">Search term <strong>{query}</strong></p>
      <CheckSwitch
        label="Require approval from two of three heirs"
        isSelected={heirMode}
        onChange={(selected) => {
          setHeirMode(selected);
          reset();
        }}
      />
    </CheckLayout>
  );
}
