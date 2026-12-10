import { Label, Slider } from "@heroui/react";
import { useState, type FormEvent } from "react";
import { runJob, type Job, type JobResult } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "ar-pass";

function ScoreChart({ score, threshold }: { score: number; threshold: number }) {
  const scoreX = 16 + 2.88 * score;
  const barX = 16 + 2.88 * threshold;

  return (
    <figure className="m-0 grid gap-1">
      <figcaption className="flex flex-wrap justify-between gap-x-4 gap-y-1 tabular-nums">
        <strong className="text-[var(--accent)]">Demo score {score}</strong>
        <span>Example label bar {threshold}</span>
      </figcaption>
      <svg
        className="block w-full"
        viewBox="0 0 320 54"
        role="img"
        aria-label={`On a scale of 0 to 100, the demo scores ${score} and the label's example bar is ${threshold}.`}
      >
        <path d="M16 29H304" stroke="var(--input-rule)" strokeWidth="2" />
        <path d="M16 26v6m72-6v6m72-6v6m72-6v6m72-6v6" stroke="var(--muted)" />
        <path d={`M${barX} 8V37`} stroke="var(--ink)" strokeWidth="2" strokeDasharray="3 2" />
        <path d={`M${scoreX} 20v9`} stroke="var(--accent)" strokeWidth="2" />
        <circle cx={scoreX} cy="16" r="5" fill="var(--accent)" />
        <g fill="var(--muted)" fontSize="11" textAnchor="middle">
          <text x="16" y="49">0</text>
          <text x="160" y="49">50</text>
          <text x="304" y="49">100</text>
        </g>
      </svg>
    </figure>
  );
}

export function FeatureScreen({ job }: { job: Job }) {
  const [score, setScore] = useState(Number(job.example.demoScore));
  const threshold = Number(job.example.threshold);
  const { load, run, reset } = useRequest<JobResult>();
  const loading = load.status === "loading";
  const answer = load.status === "ready" ? verdict(featureId, load.value.plaintext) : null;

  function checkDemo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    void run(async (signal) => {
      const result = await runJob(job.id, { demoScore: score, threshold }, signal);
      const value = result.plaintext;
      if (!result.match || typeof value !== "object" || value === null
        || !("decision" in value) || (value.decision !== "keep" && value.decision !== "pass")) {
        throw new Error("The label decision could not be confirmed.");
      }
      return result;
    });
  }

  return (
    <CheckLayout
      question="Do we keep this demo?"
      description="See whether the demo meets your label’s minimum score."
      action="Check demo"
      onSubmit={checkDemo}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={<ScoreChart score={score} threshold={threshold} />}
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <Slider minValue={0} maxValue={100} step={0.01} value={score} isDisabled={loading}
        onChange={(value) => {
          if (typeof value !== "number") return;
          setScore(value);
          reset();
        }}>
        <div className="score-label">
          <Label>Demo score</Label>
          <Slider.Output />
        </div>
        <Slider.Track>
          <Slider.Fill />
          <Slider.Thumb />
        </Slider.Track>
      </Slider>
    </CheckLayout>
  );
}
