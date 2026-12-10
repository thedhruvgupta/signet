import { Label, TextArea } from "@heroui/react";
import { useId, useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";

export const featureId = "what-aired";

function isSongList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((song) => typeof song === "string");
}

function AirplayChart({ aired, licensed }: { aired: number; licensed: number }) {
  return (
    <figure className="m-0 grid gap-2">
      <svg aria-hidden="true" width="100%" height="12" className="block">
        <rect width="100%" height="12" rx="3" fill="var(--rule)" />
        {aired > 0 && (
          <rect width={`${aired / licensed * 100}%`} height="12" rx="3" fill="var(--accent)" />
        )}
      </svg>
      <figcaption className="quiet">
        {aired} of {licensed} licensed {licensed === 1 ? "song" : "songs"} aired
      </figcaption>
    </figure>
  );
}

export function FeatureScreen({ job }: { job: Job }) {
  const fieldId = useId();
  const licensedCueIds = job.example.licensedCueIds;
  const exampleEpisode = job.example.episodeCueIds;
  const [episode, setEpisode] = useState(() => isSongList(exampleEpisode) ? exampleEpisode.join("\n") : "");
  const [fieldError, setFieldError] = useState("");
  const { load, run, reset } = useRequest<{ songs: string[]; licensed: number }>();
  const loading = load.status === "loading";
  const answer = load.status === "ready" ? verdict(featureId, load.value.songs) : null;

  function checkEpisode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !isSongList(licensedCueIds)) return;

    const episodeCueIds = [...new Set(episode.split(/\r?\n/).filter((line) => line.trim()))];
    if (episodeCueIds.length > 128 || episodeCueIds.some((song) => song.length > 128)) {
      setFieldError("Use up to 128 song codes, each no longer than 128 characters.");
      return;
    }

    const licensed = new Set(licensedCueIds).size;
    void run(async (signal) => {
      const result = await runJob(job.id, { licensedCueIds, episodeCueIds }, signal);
      if (!result.match || !isSongList(result.sealed) || result.sealed.length > licensed) {
        throw new Error("Couldn’t confirm which songs aired.");
      }
      return { songs: result.sealed, licensed };
    });
  }

  return (
    <CheckLayout
      question="What actually aired?"
      description="Find out which songs from the license made it into the episode."
      action="See what aired"
      onSubmit={checkEpisode}
      isDisabled={!isSongList(licensedCueIds)}
      load={load}
      answer={answer?.headline}
      chart={load.status === "ready" && <AirplayChart aired={load.value.songs.length} licensed={load.value.licensed} />}
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <div className="field">
        <Label htmlFor={fieldId}>Song codes in the episode</Label>
        <TextArea
          id={fieldId}
          rows={4}
          value={episode}
          spellCheck={false}
          autoCapitalize="none"
          autoComplete="off"
          disabled={loading}
          aria-invalid={Boolean(fieldError)}
          aria-describedby={`${fieldId}-hint${fieldError ? ` ${fieldId}-error` : ""}`}
          onChange={(event) => {
            setEpisode(event.target.value);
            setFieldError("");
            reset();
          }}
        />
        <p className="quiet" id={`${fieldId}-hint`}>
          Use one code per line. Leave it blank if the episode had no music.
        </p>
        {fieldError && <p className="field-error" id={`${fieldId}-error`} role="alert">{fieldError}</p>}
        {!isSongList(licensedCueIds) && <p className="field-error" role="alert">The licensed song list is unavailable.</p>}
      </div>
    </CheckLayout>
  );
}
