import { useState, type FormEvent } from "react";
import { runJob, type Job } from "../api";
import { verdict } from "../plain";
import { useRequest } from "../useRequest";
import { CheckLayout } from "../ui/CheckLayout";
import { SampleSelect } from "../ui/CheckControls";

export const featureId = "bootleg-merch";

const shirtOutline = "M31 17 47 8c3 8 7 11 15 11S74 16 77 8l16 9 18 16-13 16-11-8v40H37V41l-11 8L13 33Z";

export function FeatureScreen({ job }: { job: Job }) {
  const [photo, setPhoto] = useState("first");
  const { load, run, reset } = useRequest<"bootleg" | "official">();
  const loading = load.status === "loading";
  const bootleg = load.status === "ready" && load.value === "bootleg";
  const answer = load.status === "ready" ? verdict(featureId, load.value) : null;

  function comparePhoto(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    const photoHash = photo === "first" ? job.example.photoHash : "5a00";
    void run(async (signal) => {
      const result = await runJob(job.id, { ...job.example, photoHash }, signal);
      if (!result.match) throw new Error("The two checks disagreed. Try again.");
      if (result.plaintext !== "bootleg" && result.plaintext !== "official") {
        throw new Error("Signet returned an unreadable shirt result. Try again.");
      }
      return result.plaintext;
    });
  }

  return (
    <CheckLayout
      question="Is this shirt a bootleg?"
      description="Compare a sample listing photo with the official tour shirt design."
      action="Check the shirt"
      onSubmit={comparePhoto}
      load={load}
      answer={answer && (bootleg ? answer.headline : "Official for this sample.")}
      detail={"The drawings show how the sample comparison works."}
      chart={
        <svg aria-hidden="true" viewBox="0 0 320 122" style={{ display: "block", width: "100%" }}>
          <rect x="1" y="1" width="138" height="120" rx="8" fill="var(--inset)" stroke="var(--rule)" />
          <rect x="181" y="1" width="138" height="120" rx="8" fill="var(--inset)" stroke="var(--rule)" />
          <g stroke="var(--muted)" strokeWidth="1.5" fill="var(--panel)" strokeLinejoin="round">
            <path d={shirtOutline} transform="translate(8 4)" />
            <path d={shirtOutline} transform="translate(188 4)" />
          </g>
          <path d="M59 60l11-23 11 23Z" fill="var(--accent)" />
          <path d="M239 60l11-23 11 23Z" fill="var(--accent)" transform={bootleg ? "translate(4 3)" : undefined} />
          <circle cx="160" cy="52" r="13" fill="var(--panel)" stroke="var(--accent)" />
          <path
            d={bootleg ? "M160 46v7m0 4v1" : "m154 52 4 4 8-8"}
            fill="none"
            stroke="var(--accent)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <g fill="var(--muted)" fontSize="13" textAnchor="middle">
            <text x="70" y="106">Official design</text>
            <text x="250" y="106">Listing photo</text>
          </g>
        </svg>
      }
      errorMessage={load.status === "error" ? load.message : undefined}
    >
      <SampleSelect
        label="Sample shirt photo"
        value={photo}
        isDisabled={loading}
        onChange={(value) => {
          setPhoto(value);
          reset();
        }}
        options={[
          { id: "first", label: "Marketplace listing A" },
          { id: "second", label: "Marketplace listing B" },
        ]}
      />
    </CheckLayout>
  );
}
