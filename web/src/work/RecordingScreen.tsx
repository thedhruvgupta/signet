import { useEffect, useRef, useState, type FormEvent, type Ref } from "react";
import { Button, Label } from "@heroui/react";
import { parseHttpsLink, publicPlatformSource } from "../../../shared/platform-source";
import { runJob, type Job } from "../api";
import { CheckLayout } from "../ui/CheckLayout";
import { useRequest } from "../useRequest";
import { extractAudioFingerprint } from "./audio-fingerprint";
import { ResultDownload } from "./CaseAnswer";
import { fetchLinkAudio, lookupEvidence } from "./platform-evidence";

const audioFiles = "audio/*,video/mp4,.mp4,.m4a,.wav,.mp3,.flac,.ogg";

type FileMatch = {
  status: "match" | "no-match";
  alignmentSeconds: number | null;
  matchingFrames: number;
  comparedFrames: number;
  evidence: {
    referenceFrameCount: number;
    clipFrameCount: number;
    usableClipFrames: number;
    candidateCount: number;
    minimumMatchingFrames: number;
    minimumMatchPercent: number;
  };
};

const recordingForms = {
  takedown: {
    question: "Does this clip match my recording?",
    reference: "Reference recording", clip: "Clip to compare",
    use: "Check whether the excerpt comes from a recording you have.",
  },
  samples: {
    question: "Does the beat reuse this recording?",
    reference: "Beat recording", clip: "Sample audio",
    use: "Choose the beat and an isolated copy of the sound you want to check. Mixing or pitch changes can hide a match.",
  },
  "voice-clone": {
    question: "Does this clip reuse a vocal recording?",
    reference: "Known vocal recording", clip: "Vocal clip to check",
    use: "Compare a suspicious clip with a take you already have. A match points to recording reuse. Singer identity and AI origin need separate evidence.",
  },
};

function AudioPreview({ file, label, player }: { file: File; label: string; player?: Ref<HTMLAudioElement> }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const source = URL.createObjectURL(file);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [file]);
  return url && <audio className="w-full" controls preload="metadata" src={url} aria-label={`Play ${label.toLowerCase()}`} ref={player} />;
}

function timeLabel(seconds: number) {
  const hundredths = Math.round(seconds * 100);
  const minutes = Math.floor(hundredths / 6000);
  return `${minutes}:${((hundredths % 6000) / 100).toFixed(2).padStart(5, "0")}`;
}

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
      (result.alignmentSeconds !== null && typeof result.alignmentSeconds !== "number") ||
      typeof result.evidence?.candidateCount !== "number")
    throw new Error("Signet returned an incomplete recording result.");
  return result as FileMatch;
}

export function RecordingScreen({ job }: { job: Job }) {
  const form = job.id === "samples" || job.id === "voice-clone" ? recordingForms[job.id] : recordingForms.takedown;
  const [reference, setReference] = useState<File>();
  const [clip, setClip] = useState<File>();
  const [linkClip, setLinkClip] = useState<File>();
  const [sourceLink, setSourceLink] = useState("");
  const [sourceTitle, setSourceTitle] = useState("");
  const [sourceAuthor, setSourceAuthor] = useState("");
  const [copy, setCopy] = useState<{ url: string; message: string }>();
  const [phase, setPhase] = useState("");
  const player = useRef<HTMLAudioElement>(null);
  const { load, run, reset } = useRequest<{ answer: FileMatch; context: RecordingContext }>();
  const metadata = useRequest<Awaited<ReturnType<typeof lookupEvidence>>>();
  const saved = load.status === "ready" ? load.value : undefined;
  const result = saved?.answer;
  const matched = result?.status === "match";
  const position = matched ? result.alignmentSeconds : null;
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
    if (!reference || (!clip && !provider)) return;
    setLinkClip(undefined);

    void run(async signal => {
      let clipFile = clip;
      if (!clipFile && provider) {
        setPhase(`Getting the first 40 seconds of audio from ${provider.platform}…`);
        clipFile = await fetchLinkAudio(provider, signal);
        signal.throwIfAborted();
        setLinkClip(clipFile);
      }
      if (!clipFile) throw new Error("Choose a clip file or paste a YouTube or SoundCloud link.");
      const context = {
        referenceFile: { name: reference.name, size: reference.size },
        clipFile: { name: clipFile.name, size: clipFile.size },
        source,
      };
      setPhase(`Reading ${form.reference.toLowerCase()} locally…`);
      const referenceFrames = await extractAudioFingerprint(reference, "reference");
      signal.throwIfAborted();
      setPhase(`Reading ${clip ? form.clip.toLowerCase() : `the ${provider?.platform ?? "link"} audio`} locally…`);
      const clipFrames = await extractAudioFingerprint(clipFile, "clip");
      signal.throwIfAborted();
      setPhase("Checking where the audio patterns line up…");
      const response = await runJob(job.id, { referenceFrames, clipFrames, includeEvidence: true }, signal);
      if (!response.match) throw new Error("The reference and Fog results disagreed.");
      return { answer: readResult(response.sealed), context };
    });
  }

  function playAtMatch() {
    if (position === null || !player.current) return;
    player.current.currentTime = position;
    void player.current.play().catch(() => player.current?.focus());
  }

  return (
    <CheckLayout question={form.question}
      description={form.use}
      dataNote="The files stay in your browser. The local Signet service receives numeric fingerprints and can use Fog to compare them."
      action="Compare recordings" onSubmit={submit} isDisabled={!reference || (!clip && !provider) || metadata.load.status === "loading"}
      load={load} answer={result && (matched ? "Recording match found" : "No reliable match found")}
      idleMessage="Choose both files to see where the audio patterns line up."
      loadingMessage={phase}
      errorMessage={load.status === "error" ? load.message : undefined}
      detail={result && <>
        {position !== null && <div className="flex flex-wrap items-center gap-3">
          <p>Clip starts at <strong>{timeLabel(position)}</strong> in {form.reference.toLowerCase()}.</p>
          <Button className="case-export" type="button" size="sm" variant="secondary" onPress={playAtMatch}>Play the match</Button>
        </div>}
        <dl className="case-breakdown">
          <div><dt>Possible starts checked</dt><dd>{result.evidence.candidateCount}</dd></div>
          {result.comparedFrames > 0 && <div><dt>Matching audio frames in the best section</dt>
            <dd>{result.matchingFrames} of {result.comparedFrames}</dd></div>}
          <div><dt>Usable frames in your clip</dt><dd>{result.evidence.usableClipFrames}</dd></div>
        </dl>
        <p>{result.evidence.candidateCount === 0 ? "Signet found no usable point to line up the clips. Try a clear excerpt at the same speed."
          : `A match needs at least ${result.evidence.minimumMatchingFrames} matching frames, at least ${result.evidence.minimumMatchPercent}% of the frames checked, and matches spread through the excerpt.`}</p>
        {job.id === "voice-clone" && <p>Use the result to investigate reuse of a specific take. Check the source and session records separately.</p>}
        {saved?.context.source && <p>Report includes the source you supplied {saved.context.source.title ? `for ${saved.context.source.title}` : `from ${saved.context.source.platform}`}.</p>}
        {load.status === "ready" && <ResultDownload id={job.id} title="Recording comparison" result={result}
          execution={load.execution} context={load.value.context} />}
      </>}>
      <fieldset className="case-fields" disabled={load.status === "loading"}>
        <p className="quiet">Use WAV, MP3, or an MP4 your browser can read. Choose at least 3 seconds of audio and keep the clip under 45 seconds.</p>
        <div className="field">
          <Label htmlFor="reference-audio">{form.reference}</Label>
          <input type="file" id="reference-audio" accept={audioFiles}
            onChange={event => { setReference(event.target.files?.[0]); reset(); }} required />
          {reference && <AudioPreview file={reference} label={form.reference} player={player} />}
        </div>
        <div className="field">
          <Label htmlFor="suspected-audio">{form.clip}</Label>
          <input type="file" id="suspected-audio" accept={audioFiles}
            onChange={event => { setClip(event.target.files?.[0]); setLinkClip(undefined); reset(); }} required={!provider} />
          {clip && <AudioPreview file={clip} label={form.clip} />}
          {!clip && linkClip && <><p className="text-sm">Audio fetched from {provider?.platform ?? "the link"}:</p>
            <AudioPreview file={linkClip} label={`${provider?.platform ?? "Link"} audio`} /></>}
        </div>
        <details className="case-group" open>
          <summary className="cursor-pointer py-2 font-medium">Or paste a YouTube or SoundCloud link</summary>
          <div className="field-block pt-2">
            <div className="field">
              <Label htmlFor="recording-source">YouTube or SoundCloud link</Label>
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
                : provider && !clip
                  ? `No clip file needed. Signet fetches the first 40 seconds from ${provider.platform} on this machine and compares it.`
                  : "Paste a YouTube or SoundCloud link to use its audio as the clip. Any other link is saved in your report."}</p>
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
              {provider && <p className="text-sm">You can look up the public title and creator on {provider.platform}.</p>}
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
