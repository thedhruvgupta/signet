import { useState, type FormEvent } from "react";
import { Label } from "@heroui/react";
import { runJob, type Job } from "../api";
import { CheckLayout } from "../ui/CheckLayout";
import { useRequest } from "../useRequest";
import { extractAudioFingerprint } from "./audio-fingerprint";
import { ResultDownload } from "./CaseAnswer";

type FileMatch = {
  status: "match" | "no-match";
  alignmentSeconds: number | null;
  matchingFrames: number;
  comparedFrames: number;
};

function readResult(value: unknown): FileMatch {
  if (!value || typeof value !== "object") throw new Error("Signet didn’t return a recording result.");
  const result = value as Partial<FileMatch>;
  if ((result.status !== "match" && result.status !== "no-match") ||
      typeof result.matchingFrames !== "number" || typeof result.comparedFrames !== "number" ||
      (result.alignmentSeconds !== null && typeof result.alignmentSeconds !== "number"))
    throw new Error("Signet returned an incomplete recording result.");
  return result as FileMatch;
}

export function RecordingScreen({ job }: { job: Job }) {
  const [reference, setReference] = useState<File>();
  const [clip, setClip] = useState<File>();
  const { load, run, reset } = useRequest<FileMatch>();
  const result = load.status === "ready" ? load.value : undefined;
  const matched = result?.status === "match";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reference || !clip) return;

    void run(async signal => {
      const referenceFrames = await extractAudioFingerprint(reference, "reference");
      signal.throwIfAborted();
      const clipFrames = await extractAudioFingerprint(clip, "clip");
      signal.throwIfAborted();
      const response = await runJob(job.id, { referenceFrames, clipFrames }, signal);
      if (!response.match) throw new Error("The reference and Fog results disagreed.");
      return readResult(response.sealed);
    });
  }

  return (
    <CheckLayout question="Does this clip match my recording?"
      description="Choose the reference mix and a clean excerpt from the suspected copy. Use audio of at least 3 seconds and keep the excerpt under 45 seconds."
      dataNote="The audio stays in your browser. Your local Signet service receives numeric fingerprints and can use Fog to compare them."
      action="Compare recordings" onSubmit={submit} isDisabled={!reference || !clip}
      load={load} answer={result && (matched ? "Recording match found" : "No reliable match found")}
      errorMessage={load.status === "error" ? load.message : undefined}
      detail={result && <>
        {matched && result.alignmentSeconds !== null && <p>Clip start relative to the reference: {result.alignmentSeconds.toFixed(2)} s.</p>}
        {result.comparedFrames > 0 && <p>{result.matchingFrames} of {result.comparedFrames} compared frames matched.</p>}
        <p>{matched ? "This result supports a recording match. Review the clip and confirm the rights before filing a claim."
          : "Try a longer clean excerpt of the same mix. Silence, heavy edits, or a speed change can prevent a match."}</p>
        {load.status === "ready" && <ResultDownload id={job.id} title="Recording comparison" result={result} execution={load.execution} />}
      </>}>
      <fieldset className="case-fields" disabled={load.status === "loading"}>
        <div className="field">
          <Label htmlFor="reference-audio">Reference audio</Label>
          <input type="file" id="reference-audio" accept="audio/*,.m4a,.wav,.mp3,.flac,.ogg"
            onChange={event => { setReference(event.target.files?.[0]); reset(); }} required />
        </div>
        <div className="field">
          <Label htmlFor="suspected-audio">Clip to compare</Label>
          <input type="file" id="suspected-audio" accept="audio/*,.m4a,.wav,.mp3,.flac,.ogg"
            onChange={event => { setClip(event.target.files?.[0]); reset(); }} required />
        </div>
      </fieldset>
    </CheckLayout>
  );
}
