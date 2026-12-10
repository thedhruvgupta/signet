import { useState, type FormEvent } from "react";
import { Button, Label } from "@heroui/react";
import { parseHttpsLink, publicPlatformSource } from "../../../shared/platform-source";
import { runJob, type Job } from "../api";
import { CheckLayout } from "../ui/CheckLayout";
import { useRequest } from "../useRequest";
import { extractAudioFingerprint } from "./audio-fingerprint";
import { ResultDownload } from "./CaseAnswer";
import { lookupEvidence } from "./platform-evidence";

const audioFiles = "audio/*,video/mp4,.mp4,.m4a,.wav,.mp3,.flac,.ogg";

type FileMatch = {
  status: "match" | "no-match";
  alignmentSeconds: number | null;
  matchingFrames: number;
  comparedFrames: number;
};

type RecordingContext = {
  referenceFile: Pick<File, "name" | "size">;
  clipFile: Pick<File, "name" | "size">;
  source?: { url: string; lookupUrl?: string; platform: string; title?: string; author?: string; retrievedAt?: string; evidenceType: string };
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
  const [sourceLink, setSourceLink] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceAuthor, setSourceAuthor] = useState("");
  const [copy, setCopy] = useState<{ url: string; message: string }>();
  const { load, run, reset } = useRequest<{ answer: FileMatch; context: RecordingContext }>();
  const metadata = useRequest<Awaited<ReturnType<typeof lookupEvidence>>>();
  const saved = load.status === "ready" ? load.value : undefined;
  const result = saved?.answer;
  const matched = result?.status === "match";
  const link = parseHttpsLink(sourceLink);
  const provider = link && publicPlatformSource(link);
  const platformDetails = metadata.load.status === "ready" ? metadata.load.value : undefined;
  const source = link && {
    url: link.href,
    lookupUrl: platformDetails?.url,
    platform: platformDetails?.platform ?? provider?.platform ?? link.hostname,
    title: platformDetails?.title ?? (sourceTitle.trim() || undefined),
    author: platformDetails?.author ?? (sourceAuthor.trim() || undefined),
    retrievedAt: platformDetails?.retrievedAt,
    evidenceType: platformDetails ? "platform-metadata" : "user-supplied",
  };

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopy({ url, message: "Link copied." });
    } catch {
      setCopy({ url, message: "Clipboard access is unavailable. Select the link and copy it." });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reference || !clip) return;

    const context = {
      referenceFile: { name: reference.name, size: reference.size },
      clipFile: { name: clip.name, size: clip.size },
      source,
    };
    void run(async signal => {
      const referenceFrames = await extractAudioFingerprint(reference, "reference");
      signal.throwIfAborted();
      const clipFrames = await extractAudioFingerprint(clip, "clip");
      signal.throwIfAborted();
      const response = await runJob(job.id, { referenceFrames, clipFrames }, signal);
      if (!response.match) throw new Error("The reference and Fog results disagreed.");
      return { answer: readResult(response.sealed), context };
    });
  }

  return (
    <CheckLayout question="Does this clip match my recording?"
      description="Choose local audio or MP4 files you have permission to use. Pick audio at least 3 seconds long and keep the clip under 45 seconds."
      dataNote="The files stay in your browser. The local Signet service receives numeric fingerprints and can use Fog to compare them."
      action="Compare recordings" onSubmit={submit} isDisabled={!reference || !clip || metadata.load.status === "loading"}
      load={load} answer={result && (matched ? "Recording match found" : "No reliable match found")}
      errorMessage={load.status === "error" ? load.message : undefined}
      detail={result && <>
        {matched && result.alignmentSeconds !== null && <p>Clip start relative to the reference: {result.alignmentSeconds.toFixed(2)} s.</p>}
        {result.comparedFrames > 0 && <p>{result.matchingFrames} of {result.comparedFrames} compared frames matched.</p>}
        <p>{matched ? "This result supports a recording match. Review the clip and confirm the rights before filing a claim."
          : "Try a longer clean excerpt of the same mix. Silence, heavy edits, or a speed change can prevent a match."}</p>
        {saved?.context.source && <p>Report includes the source you supplied {saved.context.source.title ? `for ${saved.context.source.title}` : `from ${saved.context.source.platform}`}.</p>}
        {load.status === "ready" && <ResultDownload id={job.id} title="Recording comparison" result={result}
          execution={load.execution} context={load.value.context} />}
      </>}>
      <fieldset className="case-fields" disabled={load.status === "loading"}>
        <div className="field">
          <Label htmlFor="reference-audio">Reference recording</Label>
          <input type="file" id="reference-audio" accept={audioFiles}
            onChange={event => { setReference(event.target.files?.[0]); reset(); }} required />
        </div>
        <div className="field">
          <Label htmlFor="suspected-audio">Clip to compare</Label>
          <input type="file" id="suspected-audio" accept={audioFiles}
            onChange={event => { setClip(event.target.files?.[0]); reset(); }} required />
        </div>
        <details className="case-group">
          <summary className="cursor-pointer py-2 font-medium">Source link (optional)</summary>
          <div className="field-block pt-2">
            <div className="field">
              <Label htmlFor="recording-source">Public page URL</Label>
              <input className="openui-input px-3" type="text" inputMode="url" autoComplete="off"
                spellCheck={false} id="recording-source" maxLength={2048} placeholder="https://" value={sourceLink}
                aria-describedby="recording-source-help" aria-invalid={!!sourceLink.trim() && !link}
                onChange={event => {
                  setSourceLink(event.target.value);
                  setSourceTitle("");
                  setSourceAuthor("");
                  setCopy(undefined);
                  metadata.reset();
                  reset();
                }} />
              <p className="text-sm" id="recording-source-help">{sourceLink.trim() && !link
                ? "Enter a public link that starts with https://."
                : "Add the page where you found the clip before comparing. The report records the link you supply."}</p>
            </div>
            {source && <>
              <div className="flex flex-wrap gap-2">
                {provider && <Button className="case-export" variant="secondary" size="sm" type="button"
                  isDisabled={metadata.load.status === "loading"}
                  onPress={() => { reset(); void metadata.run(signal => lookupEvidence(provider, signal)); }}>
                  Look up {provider.platform} details
                </Button>}
                <Button className="case-export" variant="secondary" size="sm" type="button"
                  onPress={() => void copyLink(source.url)}>Copy link</Button>
              </div>
              {provider && <p className="text-sm">Lookup requests the public title and creator from {provider.platform}.</p>}
              <div className="field text-sm [overflow-wrap:anywhere]" role="status">
                {metadata.load.status === "loading" && <p>Looking up public details…</p>}
                {metadata.load.status === "error" && <p className="field-error">{metadata.load.message}</p>}
                {platformDetails && <p><strong>{platformDetails.title}</strong>{platformDetails.author && ` by ${platformDetails.author}`}</p>}
                {copy?.url === source.url && <p>{copy.message}</p>}
              </div>
              {!platformDetails && <>
                <div className="field">
                  <Label htmlFor="recording-source-title">Page title (optional)</Label>
                  <input className="openui-input px-3" id="recording-source-title" value={sourceTitle} maxLength={500}
                    onChange={event => { setSourceTitle(event.target.value); reset(); }} />
                </div>
                <div className="field">
                  <Label htmlFor="recording-source-author">Creator (optional)</Label>
                  <input className="openui-input px-3" id="recording-source-author" value={sourceAuthor} maxLength={200}
                    onChange={event => { setSourceAuthor(event.target.value); reset(); }} />
                </div>
              </>}
            </>}
          </div>
        </details>
      </fieldset>
    </CheckLayout>
  );
}
