import { Input, Label } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "secret-lineup";

const festivalDateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });

export function FeatureScreen({ job }: { job: Job }) {
  const { holdDates: exampleHolds, busyDates } = job.example;
  const festivalDates = Array.isArray(exampleHolds) ? exampleHolds : [];
  const lastDate = festivalDates.at(-1);
  const fixedDates = festivalDates.slice(0, -1);
  const [holdDate, setHoldDate] = useState(typeof lastDate === "string" ? lastDate : "");
  const { load, run, reset } = useRequest<"busy" | "free">();
  const loading = load.status === "loading";
  const answer = load.status === "ready" ? verdict(featureId, load.value) : null;
  const busy = load.status === "ready" && load.value === "busy";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !holdDate) return;

    void run(async (signal) => {
      const result = await runJob(job.id, { holdDates: [...fixedDates, holdDate], busyDates }, signal);
      if (!result.match || (result.sealed !== "busy" && result.sealed !== "free")) {
        throw new Error("No confirmed availability result.");
      }
      return result.sealed;
    });
  }

  return (
    <CheckLayout
      question="Is the artist free?"
      description="Check the proposed festival dates against the artist’s calendar."
      action="Check availability"
      onSubmit={submit}
      isDisabled={!holdDate}
      load={load}
      answer={answer && (busy ? "The artist is busy." : answer.headline)}
      chart={
        <svg width="30" height="30" viewBox="0 0 32 32" fill="none" stroke="var(--accent)" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
          <path d="M8 4v5m16-5v5M4 12h24" />
          <rect x="4" y="6" width="24" height="22" rx="3" />
          <path d="M12 19v-2a4 4 0 0 1 8 0v2" />
          <rect x="11" y="19" width="10" height="6" rx="1.5" />
        </svg>
      }
    >
      {fixedDates.map((date, index) => {
        if (typeof date !== "string") return null;
        const day = new Date(`${date}T00:00:00Z`);
        if (!Number.isFinite(day.getTime())) return null;

        return (
          <dl className="field" key={`${index}-${date}`}>
            <dt className="quiet">Festival date {index + 1}</dt>
            <dd><time dateTime={date}>{festivalDateFormat.format(day)}</time></dd>
          </dl>
        );
      })}
      <div className="field">
        <Label htmlFor="festival-date">
          {fixedDates.length ? `Festival date ${fixedDates.length + 1}` : "Festival date"}
        </Label>
        <Input
          id="festival-date"
          type="date"
          required
          max="9999-12-31"
          value={holdDate}
          onChange={(event) => {
            setHoldDate(event.currentTarget.value);
            reset();
          }}
        />
      </div>
    </CheckLayout>
  );
}
