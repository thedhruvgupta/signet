import { Label, TextArea } from "@heroui/react";
import { useId, useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "societies";

export function FeatureScreen({ job }: { job: Job }) {
  const overlapId = useId();
  const secondList = job.example.secondWorkIds;
  const [works, setWorks] = useState(Array.isArray(secondList) ? secondList.join("\n") : "");
  const { load, run, reset } = useRequest<string[]>();
  const loading = load.status === "loading";
  const shared = load.status === "ready" ? load.value : null;
  const answer = shared ? verdict(featureId, shared) : null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const secondWorkIds = works.split(/[\n,]/).map((work) => work.trim()).filter(Boolean);
    void run(async (signal) => {
      if (secondWorkIds.length > 128 || secondWorkIds.some((work) => work.length > 128)) {
        throw new Error("Enter up to 128 work IDs, with no more than 128 characters per ID.");
      }
      const result = await runJob(job.id, { firstWorkIds: job.example.firstWorkIds, secondWorkIds }, signal);
      if (!result.match || !Array.isArray(result.sealed) || !result.sealed.every((work) => typeof work === "string")) {
        throw new Error("We couldn’t confirm which works appear on both lists. Try again.");
      }
      return result.sealed;
    });
  }

  return (
    <CheckLayout
      question="Which works are registered twice?"
      description="Find works registered with both ASCAP and GEMA."
      action="Compare lists"
      onSubmit={submit}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <div className="mx-auto max-w-72">
          <div className="quiet grid grid-cols-2 text-center font-semibold" aria-hidden="true">
            <span>ASCAP</span>
            <span>GEMA</span>
          </div>
          <svg aria-hidden="true" viewBox="0 0 280 130" className="block w-full">
            <defs>
              <clipPath id={overlapId}><circle cx="100" cy="65" r="57" /></clipPath>
            </defs>
            <g fill="var(--inset)" stroke="var(--input-rule)" strokeWidth="1.5">
              <circle cx="100" cy="65" r="57" />
              <circle cx="180" cy="65" r="57" />
            </g>
            <circle cx="180" cy="65" r="57" clipPath={`url(#${overlapId})`}
              fill={shared?.length ? "var(--accent)" : "var(--rule)"} />
            <circle cx="100" cy="65" r="57" fill="none" stroke="var(--input-rule)" strokeWidth="1.5" />
            {shared && <text x="140" y="65" textAnchor="middle" dominantBaseline="central" fontSize="15" fontWeight="600"
              fill={shared.length ? "var(--accent-ink)" : "var(--ink)"}>{shared.length}</text>}
          </svg>
        </div>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <div className="field">
        <Label htmlFor="societies-works">GEMA work IDs</Label>
        <p className="quiet" id="societies-works-help">Enter one ID per line. ASCAP uses its example list.</p>
        <TextArea
          id="societies-works"
          aria-describedby="societies-works-help"
          rows={4}
          spellCheck={false}
          disabled={loading}
          value={works}
          onChange={(event) => {
            setWorks(event.target.value);
            reset();
          }}
        />
      </div>
    </CheckLayout>
  );
}
