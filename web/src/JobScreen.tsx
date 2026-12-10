import { useState, type FormEvent } from "react";
import { Input, Label, TextArea } from "@heroui/react";
import { runJob, type Job, type JobResult, type JsonValue, type Payload } from "./api";
import { featureScreen } from "./features/load";
import { jobDetails } from "./catalog";
import { actions, situations } from "./plain";
import { resultCopy } from "./ResultPanel";
import { CheckSwitch } from "./ui/CheckControls";
import { CheckLayout } from "./ui/CheckLayout";
import { useRequest } from "./useRequest";
import { CaseScreen } from "./work/CaseScreen";
import { MerchScreen } from "./work/MerchScreen";
import { RecordingScreen } from "./work/RecordingScreen";

type Draft = Record<string, string | boolean>;

const fieldNames: Record<string, string> = {
  bounces: "Alternate bounces",
  master: "Master fingerprint",
  upload: "Upload fingerprint",
  brandBanList: "Brands this spot cannot use",
  brief: "Brief profile",
  clip: "Clip levels",
  heirMode: "Require two heirs to agree",
  query: "Search the vault for",
  artistMinimum: "Artist minimum ($)",
  labelMaximum: "Label maximum ($)",
  statementTotal: "Statement total ($)",
  percents: "Shares, written as percents",
  demoScore: "Demo score",
  threshold: "Keep it if the score is at least",
  plays: "Plays",
  uniqueListeners: "Different listeners",
  meanGapSeconds: "Seconds between plays",
  units: "Units",
  monthlyStreams: "Monthly streams",
  writerName: "Writer",
  dispute: "There is a dispute",
  city: "City",
  date: "Show date",
  first: "First fingerprint",
  second: "Second fingerprint",
  gross: "Gross revenue ($)",
  guarantee: "Guarantee ($)",
  versusPercent: "Revenue share (%)",
  window: "Restricted cities and dates",
};

function fieldLabel(key: string) {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/\bIds\b/g, "IDs").replace(/\bId\b/g, "ID");
  return fieldNames[key] ?? words.charAt(0).toUpperCase() + words.slice(1);
}

function isFlatList(example: JsonValue): example is JsonValue[] {
  return Array.isArray(example) && example.every((item) => item === null || typeof item !== "object");
}

function isHidden(example: JsonValue) {
  return Array.isArray(example) ? !isFlatList(example) : typeof example === "object" && example !== null;
}

const shownFields = new Set([
  "heirMode", "artistMinimum", "labelMaximum", "statementTotal", "percents", "brandBanList",
  "query", "writerName", "dispute", "city", "date", "gross", "guarantee", "versusPercent",
  "demoScore", "threshold", "monthlyStreams", "plays", "uniqueListeners", "meanGapSeconds", "units",
]);

function serialize(value: JsonValue): string | boolean {
  if (typeof value === "boolean" || typeof value === "string") return value;
  if (isFlatList(value)) return value.map(String).join(", ");
  if (Array.isArray(value) && value.some((item) => typeof item === "object" && item !== null)) {
    return `[\n  ${value.map((item) => JSON.stringify(item)).join(",\n  ")}\n]`;
  }
  return JSON.stringify(value, null, Array.isArray(value) ? 0 : 2);
}

function deserialize(text: string | boolean, example: JsonValue): JsonValue {
  if (typeof example === "boolean") return Boolean(text);
  if (typeof example === "string") return String(text);
  if (isFlatList(example)) {
    const parts = String(text).split(",").map((part) => part.trim()).filter(Boolean);
    if (example.every((item) => typeof item === "number")) {
      return parts.map((part) => {
        const value = Number(part);
        if (!Number.isFinite(value)) throw new Error("Use numbers separated by commas.");
        return value;
      });
    }
    return parts;
  }
  if (typeof example === "number") {
    const value = Number(text);
    if (!String(text).trim() || !Number.isFinite(value)) throw new Error("Enter a valid number.");
    return value;
  }

  const value: JsonValue = JSON.parse(String(text));
  if (Array.isArray(example) ? !Array.isArray(value) : value === null || Array.isArray(value) || typeof value !== "object") {
    throw new Error(Array.isArray(example) ? "Enter a JSON list in square brackets." : "Enter a JSON object in braces.");
  }
  return value;
}

function retimeUpload(draft: string | boolean, factor: number) {
  const points: unknown = JSON.parse(String(draft));
  if (!Array.isArray(points) || !points.length ||
      !points.every((point) => Array.isArray(point) && point.length === 2 &&
        point.every((value) => typeof value === "number" && Number.isFinite(value)))) {
    throw new Error("Enter timestamp and pitch pairs, for example [[0, 60], [1, 63]].");
  }
  const origin: number = points[0][0];
  return points.map(([time, pitch]) => [Number((origin + (time - origin) * factor).toFixed(9)), pitch]);
}

type VaultTrack = { title: string; tags: string[]; heirApprovals: boolean[] };

function VaultCatalog({ serialized, onChange }: { serialized: string; onChange: (draft: string | boolean) => void }) {
  const tracks: VaultTrack[] = JSON.parse(serialized);

  function updateTrack(index: number, nextTrack: VaultTrack) {
    onChange(serialize(tracks.map((track, trackIndex) => trackIndex === index ? nextTrack : track)));
  }

  return (
    <div className="vault-catalog">
      {tracks.map((track, index) => {
        const approvals = track.heirApprovals.filter(Boolean).length;
        return (
          <fieldset className="vault-track" key={index}>
            <legend>Recording {index + 1}</legend>
            <div className="field">
              <Label htmlFor={`track-${index}-title`}>Title</Label>
              <Input id={`track-${index}-title`} value={track.title} required
                onChange={(event) => updateTrack(index, { ...track, title: event.target.value })} />
            </div>
            <div className="field">
              <Label htmlFor={`track-${index}-tags`}>Tags</Label>
              <Input id={`track-${index}-tags`} value={track.tags.join(",")}
                onChange={(event) => updateTrack(index, { ...track, tags: event.target.value.split(",") })} />
            </div>
            <p className="approvals" aria-live="polite">{approvals} of {track.heirApprovals.length} approvals</p>
            <div className="heirs">
              {track.heirApprovals.map((approved, heir) => (
                <CheckSwitch key={heir} label={`Heir ${heir + 1}`} isSelected={approved}
                  onChange={(value) => updateTrack(index, { ...track, heirApprovals: track.heirApprovals.map((vote, position) => position === heir ? value : vote) })} />
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

function Field({ field, example, draft, error, onChange }: {
  field: string;
  example: JsonValue;
  draft: string | boolean;
  error?: string;
  onChange: (value: string | boolean) => void;
}) {
  const id = `field-${field}`;
  const label = fieldLabel(field);
  if (typeof example === "boolean") {
    return <div className="switch-row"><CheckSwitch label={label} isSelected={Boolean(draft)} onChange={onChange}
      description={field === "heirMode" ? "Each recording needs approval from 2 of 3 heirs." : undefined} /></div>;
  }

  const props = {
    id,
    name: field,
    value: String(draft),
    required: true,
    "aria-invalid": error ? true as const : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  };

  return (
    <div className="field">
      <Label htmlFor={id}>{label}</Label>
      {typeof example === "object" && !isFlatList(example)
        ? <TextArea {...props} className="json-field" spellCheck={false} rows={String(serialize(example)).includes("\n") ? 4 : 2}
            onChange={(event) => onChange(event.target.value)} />
        : <Input {...props} type={!isFlatList(example) && typeof example === "number" ? "number" : !isFlatList(example) && /^\d{4}-\d{2}-\d{2}$/.test(String(example)) ? "date" : "text"}
            step={typeof example === "number" ? "any" : undefined} onChange={(event) => onChange(event.target.value)} />}
      {error && <p className="field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}

export function JobScreen({ job, sample }: { job: Job; sample: boolean }) {
  const Custom = featureScreen(job.id);
  const sampleOnly = job.id === "sealed-ghost";
  const usingSample = sample || sampleOnly;
  const path = `#/jobs/${encodeURIComponent(job.id)}`;

  return <>
    {sampleOnly
      ? <p className="case-mode-note">Sample only. A real credit dispute needs verified permission to reveal a name.</p>
      : <nav className="case-mode" aria-label="Input source">
          <a href={path} aria-current={!usingSample ? "page" : undefined}>Your data</a>
          <a href={`${path}/sample`} aria-current={usingSample ? "page" : undefined}>Try a sample</a>
        </nav>}
    {usingSample
      ? Custom ? <Custom job={job} /> : <GenericJobScreen job={job} />
      : job.id === "takedown" || job.id === "samples" || job.id === "voice-clone" ? <RecordingScreen key={job.id} job={job} />
      : job.id === "bootleg-merch" ? <MerchScreen job={job} />
      : <CaseScreen job={job} />}
  </>;
}

function GenericJobScreen({ job }: { job: Job }) {
  const [draft, setDraft] = useState<Draft>(() => Object.fromEntries(
    Object.entries(job.example).map(([key, example]) => [key, serialize(example)]),
  ));
  const [spedUp, setSpedUp] = useState(true);
  const [brandBan, setBrandBan] = useState(Boolean(Array.isArray(job.example.brandBanList) && job.example.brandBanList.length));
  const [fieldError, setFieldError] = useState<{ key: string; message: string }>();
  const { load, run, reset } = useRequest<JobResult>();
  const detail = jobDetails.get(job.id);

  function change(key: string, value: string | boolean) {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setFieldError(undefined);
    reset();
  }

  function toggleSpeed(value: boolean) {
    try {
      change("upload", serialize(retimeUpload(draft.upload, value ? 0.8 : 1.25)));
      setSpedUp(value);
    } catch {
      setFieldError({ key: "upload", message: "Enter timestamp and pitch pairs, for example [[0, 60], [1, 63]]." });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (load.status === "loading") return;
    const entries: Array<[string, JsonValue]> = [];
    for (const [key, example] of Object.entries(job.example)) {
      try {
        const value = job.id === "sync" && key === "brandBanList" && !brandBan ? [] : deserialize(draft[key], example);
        entries.push([key, value]);
      } catch (error) {
        setFieldError({ key, message: error instanceof SyntaxError ? "Check the JSON brackets, quotes, and commas." : (error as Error).message });
        document.getElementById(`field-${key}`)?.focus();
        return;
      }
    }
    const payload: Payload = Object.fromEntries(entries);
    if (job.id === "vault" && Array.isArray(payload.catalog)) {
      payload.catalog = (payload.catalog as VaultTrack[]).map((track) => ({
        ...track, tags: track.tags.map((tag) => tag.trim()).filter(Boolean),
      }));
    }
    setFieldError(undefined);
    void run((signal) => runJob(job.id, payload, signal));
  }

  return (
    <CheckLayout
      question={detail?.name ?? job.title}
      description={situations[job.id] ?? detail?.description}
      action={actions[job.id] ?? "Check"}
      onSubmit={submit}
      load={load}
      {...resultCopy(load)}
    >
      <fieldset className="job-fields" disabled={load.status === "loading"} aria-label="Case details">
      {job.id === "takedown" && (
        <CheckSwitch label="The YouTube clip was sped up" isSelected={spedUp} onChange={toggleSpeed} />
      )}
      {Object.entries(job.example).map(([key, example]) => {
        if ((isHidden(example) || !shownFields.has(key)) && !(job.id === "vault" && key === "catalog")) return null;
        if (job.id === "takedown" && key === "upload") return null;
        const field = <Field field={key} example={example} draft={draft[key]} onChange={(value) => change(key, value)}
          error={fieldError?.key === key ? fieldError.message : undefined} />;
        if (job.id === "vault" && key === "catalog") {
          return <VaultCatalog key={key} serialized={String(draft[key])} onChange={(value) => change(key, value)} />;
        }
        if (job.id === "sync" && key === "brandBanList") {
          return (
            <div className="field-block" key={key}>
              <div className="switch-row">
                <CheckSwitch label="This spot bans a brand" isSelected={brandBan} onChange={(value) => { setBrandBan(value); setFieldError(undefined); reset(); }} />
              </div>
              {brandBan && field}
            </div>
          );
        }
        return <div key={key}>{field}</div>;
      })}
      </fieldset>
    </CheckLayout>
  );
}
