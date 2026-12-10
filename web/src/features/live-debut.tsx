import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "live-debut";

function songName(id: string) {
  const example = /^s([1-9]\d*)$/.exec(id);
  return example ? `Song ${example[1]}` : id;
}

function songIds(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === "string");
}

export function FeatureScreen({ job }: { job: Job }) {
  const setlistIds = job.example.setlistIds;
  const recordingIds = job.example.recordingIds;
  const setlist = songIds(setlistIds) ? [...new Set(setlistIds)] : [];
  const [recording, setRecording] = useState("venue");
  const { load, run, reset } = useRequest<string[]>();
  const loading = load.status === "loading";
  const matches = load.status === "ready" ? new Set(load.value) : null;
  const answer = load.status === "ready" ? verdict(featureId, load.value.map(songName)) : null;
  const capturedCount = setlist.filter((id) => matches?.has(id)).length;

  function checkSetlist(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    void run(async (signal) => {
      if (!songIds(setlistIds) || !songIds(recordingIds)) {
        throw new Error("This example does not have a readable setlist and recording.");
      }
      const samples: Record<string, string[]> = {
        venue: recordingIds,
        full: setlistIds,
        empty: [],
      };
      const result = await runJob(job.id, { setlistIds, recordingIds: samples[recording] }, signal);
      if (!result.match || !songIds(result.plaintext)) throw new Error("The recording check could not be confirmed.");
      return result.plaintext;
    });
  }

  return (
    <CheckLayout
      question="What did we play?"
      description="Check which songs from the setlist are on the venue recording."
      action="Check recording"
      onSubmit={checkSetlist}
      load={load}
      answer={answer?.headline}
      detail={answer?.detail}
      chart={
        <>
          {setlist.length ? (
            <>
              <figure className="m-0 grid gap-1 ">
                <figcaption className="quiet">
                  {capturedCount} of {setlist.length} songs on the recording
                </figcaption>
                <svg
                  className="block h-3 w-full"
                  viewBox={`0 0 ${setlist.length * 20} 12`}
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {setlist.map((id, index) => (
                    <rect
                      key={id}
                      x={index * 20 + 1}
                      y="2"
                      width="18"
                      height="8"
                      fill={matches?.has(id) ? "var(--accent)" : "var(--inset)"}
                      stroke={matches?.has(id) ? "var(--accent)" : "var(--input-rule)"}
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </svg>
              </figure>
              <ol className="m-0 grid list-decimal divide-y divide-[var(--rule)] py-1 pl-6">
                {setlist.map((id) => {
                  const captured = matches?.has(id);
                  return (
                    <li key={id} className="py-3 pl-1">
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                        <strong className="min-w-0 wrap-anywhere">{songName(id)}</strong>
                        {captured !== undefined && (
                          <span className={captured ? "text-sm text-[var(--accent)]" : "quiet"}>
                            {captured ? "On recording" : "Missing from recording"}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </>
          ) : <p className="quiet">This example has no songs on the setlist.</p>}
        </>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <SampleSelect
        label="Choose an example recording"
        value={recording}
        isDisabled={loading}
        onChange={(value) => {
          setRecording(value);
          reset();
        }}
        options={[
          { id: "venue", label: "Venue recording" },
          { id: "full", label: "Full set captured" },
          { id: "empty", label: "No songs captured" },
        ]}
      />
    </CheckLayout>
  );
}
