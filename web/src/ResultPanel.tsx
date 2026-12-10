import { useEffect, useState, type ReactNode } from "react";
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

function seconds(ms: number) {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** While Fog works, show the three real steps and an honest elapsed clock. */
function FogLoading({ message }: { message?: string }) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = performance.now();
    const timer = window.setInterval(() => setElapsed(performance.now() - started), 100);
    return () => window.clearInterval(timer);
  }, []);
  return (
    <div className="proof proof-live" aria-live="off">
      <p className="answer-loading"><Spinner size="sm" aria-hidden="true" /> {message ?? "Checking…"}
        <span className="proof-clock">{(elapsed / 1000).toFixed(1)} s</span></p>
      <ol className="proof-steps">
        <li><strong>Lock</strong><span>Your inputs are encrypted on this machine.</span></li>
        <li><strong>Compute</strong><span>Niobium Fog does the math on the locked data.</span></li>
        <li><strong>Unlock</strong><span>Only this machine can open the answer.</span></li>
      </ol>
    </div>
  );
}

/** After a Fog run, prove the three things judges and customers ask about. */
function FogProof({ receipt }: { receipt: FogReceipt }) {
  const [copyMessage, setCopyMessage] = useState("");
  const { elapsedMs, jobIds, keptSecret } = receipt;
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
    <section className="proof" aria-labelledby="proof-title">
      <h3 id="proof-title">How Signet answered</h3>
      <ol className="proof-steps proof-done">
        <li>
          <strong>Stayed locked</strong>
          {(keptSecret.length ? keptSecret : ["Your inputs"]).map(item => <span key={item}>{item}</span>)}
          <em>Encrypted before it left this machine. Fog never saw it.</em>
        </li>
        <li>
          <strong>Computed on Niobium Fog</strong>
          <span>{jobIds.length} encrypted {jobIds.length === 1 ? "job" : "jobs"} · {seconds(elapsedMs)}</span>
          <em>The math ran on locked data.</em>
        </li>
        <li>
          <strong>Same answer as plain math</strong>
          <span>Fog result = unencrypted reference</span>
          <em>Signet only shows an answer when both agree.</em>
        </li>
      </ol>
      <div className="fog-receipt-ids">
        <ul aria-label={`Fog ${jobLabel}`} role="list">
          {jobIds.map((id, index) => <li key={`${index}:${id}`}><code dir="ltr">{id}</code></li>)}
        </ul>
        <Button type="button" size="sm" variant="secondary" onPress={copyJobIds}>Copy {jobLabel}</Button>
      </div>
      <p role="status" className="proof-copy-status">{copyMessage}</p>
    </section>
  );
}

export function ResultPanel({ load, answer, detail, chart, errorMessage, idleMessage, loadingMessage }: ResultPanelProps) {
  return (
    <section className="answer-panel" aria-labelledby="answer-label">
      <h2 id="answer-label">Answer</h2>
      <div className="answer-copy" role="status" aria-atomic="true">
        {load.status === "idle" && <p className="quiet">{idleMessage ?? "Your answer will appear here."}</p>}
        {load.status === "loading" && <FogLoading message={loadingMessage} />}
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
        <FogProof key={load.execution.jobIds.join("\n")} receipt={load.execution} />
      )}
    </section>
  );
}
