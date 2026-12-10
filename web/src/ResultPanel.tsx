import { useState, type ReactNode } from "react";
import { Alert, Button, Spinner } from "@heroui/react";
import type { FogReceipt, JobResult, Load } from "./api";
import { verdict } from "./plain";
import "./ui/FogReceipt.css";

export type ResultPanelProps = {
  load: Load<unknown>;
  answer?: ReactNode;
  detail?: ReactNode;
  chart?: ReactNode;
  errorMessage?: string;
  idleMessage?: string;
  loadingMessage?: string;
};

export function resultCopy(load: Load<JobResult>) {
  if (load.status !== "ready") return {};
  const { match, id, plaintext } = load.value;
  const answer = verdict(id, plaintext);
  return {
    answer: answer.headline,
    detail: (
      <>
        <p>{answer.detail}</p>
        <p>{match ? "Both checks agreed." : "The two checks disagreed. Try again."}</p>
      </>
    ),
  };
}

function FogExecution({ receipt }: { receipt: FogReceipt }) {
  const [copyMessage, setCopyMessage] = useState("");
  const { elapsedMs, jobIds } = receipt;
  const duration = elapsedMs < 1000 ? `${elapsedMs} ms` : `${elapsedMs / 1000} s`;
  const jobLabel = jobIds.length === 1 ? "job ID" : "job IDs";

  async function copyJobIds() {
    try {
      await navigator.clipboard.writeText(jobIds.join("\n"));
      setCopyMessage(jobIds.length === 1 ? "Job ID copied." : "Job IDs copied.");
    } catch {
      setCopyMessage("Couldn’t copy. Select the text to copy it.");
    }
  }

  return (
    <div className="fog-receipt quiet">
      <div className="fog-receipt-heading">
        <h3>Fog execution</h3>
        <span>Duration {duration}</span>
      </div>
      <div className="fog-receipt-ids">
        <ul aria-label={`Fog ${jobLabel}`} role="list">
          {jobIds.map((id, index) => <li key={`${index}:${id}`}><code dir="ltr">{id}</code></li>)}
        </ul>
        <Button type="button" size="sm" variant="secondary" onPress={copyJobIds}>Copy {jobLabel}</Button>
      </div>
      <p role="status">{copyMessage}</p>
    </div>
  );
}

export function ResultPanel({ load, answer, detail, chart, errorMessage, idleMessage, loadingMessage }: ResultPanelProps) {
  return (
    <section className="answer-panel" aria-labelledby="answer-label">
      <h2 id="answer-label">Answer</h2>
      <div className="answer-copy" role="status" aria-atomic="true">
        {load.status === "idle" && <p className="quiet">{idleMessage ?? "Your answer will appear here."}</p>}
        {load.status === "loading" && (
          <p className="answer-loading"><Spinner size="sm" aria-hidden="true" /> {loadingMessage ?? "Checking…"}</p>
        )}
        {load.status === "ready" && <p className="verdict">{answer}</p>}
      </div>
      {load.status === "error" && (
        <Alert className="desk-alert" status="danger" role="alert">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Title>Couldn’t get an answer</Alert.Title>
            <Alert.Description>{errorMessage ?? "Try again in a moment."}</Alert.Description>
          </Alert.Content>
        </Alert>
      )}
      {load.status === "ready" && detail && <div className="answer-detail">{detail}</div>}
      {load.status === "ready" && chart && <div className="answer-chart">{chart}</div>}
      {load.status === "ready" && load.execution && (
        <FogExecution key={load.execution.jobIds.join("\n")} receipt={load.execution} />
      )}
    </section>
  );
}
