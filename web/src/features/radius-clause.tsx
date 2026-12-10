import { Input, Label } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "radius-clause";

const showDateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export function FeatureScreen({ job }: { job: Job }) {
  const [city, setCity] = useState(typeof job.example.city === "string" ? job.example.city : "");
  const { load, run, reset } = useRequest<"blocked" | "allowed">();
  const date = typeof job.example.date === "string" ? job.example.date : "";
  const showDate = new Date(`${date}T00:00:00Z`);
  const loading = load.status === "loading";
  const answer = load.status === "ready" ? verdict(featureId, load.value) : null;
  const blocked = load.status === "ready" && load.value === "blocked";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !city.trim()) return;

    void run(async (signal) => {
      const result = await runJob(job.id, { city: city.trim(), date, window: job.example.window }, signal);
      if (!result.match || (result.sealed !== "blocked" && result.sealed !== "allowed")) {
        throw new Error("No confirmed booking result.");
      }
      return result.sealed;
    });
  }

  return (
    <CheckLayout
      question="Can we book this show?"
      description="Check a city and show date against an existing booking restriction."
      action="Check this show"
      onSubmit={submit}
      isDisabled={!city.trim()}
      load={load}
      answer={answer && (blocked ? "Booking blocked." : answer.headline)}
      detail={blocked && answer?.headline}
      chart={
        <svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="var(--accent)" strokeWidth="1.4" aria-hidden="true">
          <circle cx="16" cy="16" r="12" />
          <circle cx="16" cy="16" r="7" />
          <circle cx="16" cy="16" r="2" fill="var(--accent)" />
          <path d="M16 2v4m0 20v4M2 16h4m20 0h4" strokeLinecap="round" />
        </svg>
      }
    >
      <div className="field">
        <Label htmlFor="radius-city">City</Label>
        <Input
          id="radius-city"
          type="text"
          autoComplete="off"
          maxLength={128}
          required
          value={city}
          onChange={(event) => {
            setCity(event.currentTarget.value);
            reset();
          }}
        />
      </div>
      <dl className="field">
        <dt className="quiet">Show date</dt>
        <dd>{Number.isFinite(showDate.getTime())
          ? <time dateTime={date}>{showDateFormat.format(showDate)}</time>
          : "Date unavailable"}</dd>
      </dl>
    </CheckLayout>
  );
}
