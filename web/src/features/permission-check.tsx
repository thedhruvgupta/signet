import { Input, Label } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "permission-check";

type Permission = "allowed" | "denied";

export function FeatureScreen({ job }: { job: Job }) {
  const [useId, setUseId] = useState(String(job.example.creatorUseId ?? ""));
  const { load, run, reset } = useRequest<Permission>();
  const loading = load.status === "loading";
  const permission = load.status === "ready" ? load.value : undefined;
  const answer = permission && verdict(featureId, permission);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !useId.trim()) return;

    void run(async (signal) => {
      const result = await runJob(job.id, { ...job.example, creatorUseId: useId }, signal);
      if (!result.match) throw new Error("The two checks disagreed. Try again.");
      if (result.plaintext !== "allowed" && result.plaintext !== "denied") {
        throw new Error("Signet couldn’t read the permission result. Try again.");
      }
      return result.plaintext;
    });
  }

  return (
    <CheckLayout
      question="Can this creator use the song?"
      description="Check the reference on the creator’s request against the song’s license."
      action="Check permission"
      onSubmit={submit}
      isDisabled={!useId.trim()}
      load={load}
      answer={answer?.headline}
      chart={
        <svg width="120" height="44" viewBox="0 0 120 44" fill="none" aria-hidden="true">
          <path d="M42 22h36" stroke="var(--input-rule)" strokeWidth="2" strokeDasharray="3 4" />
          <rect x="1" y="1" width="41" height="42" rx="8" fill={permission === "denied" ? "var(--accent)" : "var(--inset)"} stroke="var(--rule)" />
          <rect x="78" y="1" width="41" height="42" rx="8" fill={permission === "allowed" ? "var(--accent)" : "var(--inset)"} stroke="var(--rule)" />
          <path d="m16 17 11 10m0-10L16 27" stroke={permission === "denied" ? "var(--accent-ink)" : "var(--muted)"} strokeWidth="2" strokeLinecap="round" />
          <path d="m92 22 4 4 9-9" stroke={permission === "allowed" ? "var(--accent-ink)" : "var(--muted)"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <div className="field">
        <Label htmlFor="creator-use-id">License reference</Label>
        <Input
          id="creator-use-id"
          value={useId}
          maxLength={128}
          required
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => {
            setUseId(event.currentTarget.value);
            reset();
          }}
        />
      </div>
    </CheckLayout>
  );
}
