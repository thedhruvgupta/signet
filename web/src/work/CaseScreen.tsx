import { useId, useRef, useState, type FormEvent } from "react";
import { Button, Input, Label, TextArea } from "@heroui/react";
import { runJob, type Job, type JobResult } from "../api";
import { jobDetails } from "../catalog";
import { caseAnswer } from "./CaseAnswer";
import { CheckLayout } from "../ui/CheckLayout";
import { useRequest } from "../useRequest";
import { blank, csvFields, fieldLabel, readCsv, readFields, schema, type Draft } from "./inputs";

type Field = ReturnType<typeof schema>[string];

function Entry({ field, value, label, change }: {
  field: Field;
  value: Draft;
  label: string;
  change: (next: Draft) => void;
}) {
  const id = useId();

  if (field.kind === "object") {
    const values = value as Record<string, Draft>;
    return <fieldset className="case-group"><legend>{label}</legend>
      <Fields fields={field.fields} values={values} change={change} />
    </fieldset>;
  }

  if (field.kind === "rows") {
    const rows = value as Draft[];
    return <fieldset className="case-group"><legend>{label}</legend>
      {rows.map((row, index) => <div className="case-row" key={index}>
        <Entry field={field.row} value={row} label={`Row ${index + 1}`}
          change={next => change(rows.map((current, position) => index === position ? next : current))} />
        <Button type="button" variant="ghost" size="sm" aria-label={`Remove ${label} row ${index + 1}`}
          onPress={() => change(rows.filter((_, position) => position !== index))}>Remove row</Button>
      </div>)}
      <Button size="sm" variant="secondary" type="button" aria-label={`Add ${label} row`}
        isDisabled={rows.length >= 128} onPress={() => change([...rows, blank(field.row)])}>Add row</Button>
    </fieldset>;
  }

  if (field.kind === "bool") {
    return <label className="case-checkbox">
      <input type="checkbox" checked={value === true} onChange={event => change(event.target.checked)} />
      {label}
    </label>;
  }

  return <div className="field">
    <Label htmlFor={id}>{label}</Label>
    {field.kind === "json" || field.kind === "list"
      ? <><TextArea id={id} value={String(value)} rows={3} spellCheck={false} autoComplete="off"
          aria-describedby={`${id}-hint`} onChange={event => change(event.target.value)} />
        <p className="quiet" id={`${id}-hint`}>{field.kind === "list" ? "Separate entries with commas or new lines." : "Enter a JSON array of feature values."}</p></>
      : <Input id={id} autoComplete="off" value={String(value)} required
          type={field.kind === "date" ? "date" : "text"} inputMode={field.kind === "number" ? "decimal" : undefined}
          onChange={event => change(event.target.value)} />}
  </div>;
}

function Fields({ fields, values, change }: {
  fields: ReturnType<typeof schema>;
  values: Record<string, Draft>;
  change: (next: Record<string, Draft>) => void;
}) {
  return Object.entries(fields).map(([key, field]) => (
    <Entry key={key} field={field} label={fieldLabel(key)} value={values[key]}
      change={next => change({ ...values, [key]: next })} />
  ));
}

export function CaseScreen({ job }: { job: Job }) {
  const fields = schema(job.example);
  const [draft, setDraft] = useState<Record<string, Draft>>(() =>
    Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, blank(field)])));
  const inputRevision = useRef(0);
  const [importing, setImporting] = useState(false);
  const [message, setMessage] = useState<{ kind: "status" | "alert"; text: string }>();
  const { load, run, reset } = useRequest<JobResult>();
  const details = jobDetails.get(job.id);
  const csv = csvFields[job.id];

  function change(next: Record<string, Draft>) {
    inputRevision.current++;
    setImporting(false);
    setDraft(next);
    setMessage(undefined);
    reset();
  }

  async function importCsv(input: HTMLInputElement) {
    const file = input.files?.[0];
    input.value = "";
    if (!file || !csv) return;
    const revision = ++inputRevision.current;
    setImporting(true);
    setMessage({ kind: "status", text: "Reading CSV…" });
    reset();
    try {
      if (file.size > 128 * 1024) throw new Error("Import a CSV under 128 KB.");
      const rows = readCsv(await file.text(), csv.headers);
      if (revision !== inputRevision.current) return;
      setDraft(previous => ({ ...previous, [csv.key]: rows }));
      reset();
      setMessage({ kind: "status", text: `Imported ${rows.length} rows. Review the values before running the check.` });
    } catch (error) {
      if (revision === inputRevision.current) setMessage({ kind: "alert", text: error instanceof Error ? error.message : "Couldn’t read that file." });
    } finally {
      if (revision === inputRevision.current) setImporting(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (importing || load.status === "loading") return;
    try {
      const payload = readFields(draft, fields);
      if (job.id === "royalty-audit" || job.id === "split-check") payload.includeBreakdown = true;
      setMessage(undefined);
      void run(async signal => {
        const result = await runJob(job.id, payload, signal);
        if (!result.match) throw new Error("The two calculation paths disagreed.");
        return result;
      });
    } catch (error) {
      setMessage({ kind: "alert", text: error instanceof Error ? error.message : "Review the entered values." });
    }
  }

  return <CheckLayout question={details?.name ?? job.title} description={details?.description}
    action="Run check" onSubmit={submit} isDisabled={importing} load={load} errorMessage={load.status === "error" ? load.message : undefined}
    dataNote="Use this on a machine you trust. The local Signet service reads what you enter. Fog receives encrypted operands."
    {...caseAnswer(load)}>
    <fieldset className="case-fields" disabled={load.status === "loading"}>
      {csv && <div className="field case-import">
        <Label htmlFor="case-csv">Import {fieldLabel(csv.key).toLowerCase()} from CSV</Label>
        <input id="case-csv" type="file" accept=".csv,text/csv" aria-describedby="case-csv-hint"
          onChange={event => void importCsv(event.currentTarget)} />
        <p id="case-csv-hint" className="quiet">Columns: {csv.headers.join(", ")}. Importing replaces the rows below.</p>
      </div>}
      {message && <p role={message.kind} className={message.kind === "alert" ? "field-error" : "quiet"}>{message.text}</p>}
      <Fields fields={fields} values={draft} change={change} />
    </fieldset>
  </CheckLayout>;
}
