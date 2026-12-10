import { useState, type FormEvent } from "react";
import { Label } from "@heroui/react";
import { runJob, type Job, type JobResult } from "../api";
import { CheckLayout } from "../ui/CheckLayout";
import { useRequest } from "../useRequest";
import { caseAnswer } from "./CaseAnswer";
import { fingerprintImageFile, merchImageTypes } from "./image-fingerprint";

export function MerchScreen({ job }: { job: Job }) {
  const [artwork, setArtwork] = useState<File>();
  const [listing, setListing] = useState<File>();
  const { load, run, reset } = useRequest<JobResult>();
  const result = load.status === "ready" ? load.value.sealed : undefined;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!artwork || !listing || load.status === "loading") return;

    void run(async signal => {
      const designHash = await fingerprintImageFile(artwork, "official artwork", signal);
      const photoHash = await fingerprintImageFile(listing, "listing crop", signal);
      const response = await runJob(job.id, { designHash, photoHash }, signal);
      if (!response.match) throw new Error("The two checks disagreed. Try again.");
      if (response.sealed !== "bootleg" && response.sealed !== "official") {
        throw new Error("Signet returned an unreadable image result. Try again.");
      }
      return response;
    });
  }

  return <CheckLayout question="Does this listing use the same artwork?"
    description="Crop both images to the same area of the design. Keep the print upright and trim away the shirt and background."
    dataNote="The images stay in your browser. Signet receives only their fingerprints. The comparison measures visual likeness and cannot verify authenticity."
    action="Compare images" onSubmit={submit} isDisabled={!artwork || !listing}
    load={load} errorMessage={load.status === "error" ? load.message : undefined}
    {...caseAnswer(load)}
    answer={result === "bootleg" ? "The artwork looks similar" : "No close visual match"}>
    <fieldset className="case-fields" disabled={load.status === "loading"}>
      <div className="field">
        <Label htmlFor="merch-artwork">Official artwork</Label>
        <input id="merch-artwork" type="file" accept={merchImageTypes} required
          aria-describedby="merch-image-formats"
          onChange={event => { setArtwork(event.currentTarget.files?.[0]); reset(); }} />
      </div>
      <div className="field">
        <Label htmlFor="merch-listing">Listing crop</Label>
        <input id="merch-listing" type="file" accept={merchImageTypes} required
          aria-describedby="merch-image-formats"
          onChange={event => { setListing(event.currentTarget.files?.[0]); reset(); }} />
      </div>
      <p className="quiet" id="merch-image-formats">JPEG, PNG, or WebP. Up to 16 MB per image.</p>
    </fieldset>
  </CheckLayout>;
}
