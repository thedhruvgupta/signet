import { useId, useRef, useState, type FormEvent } from "react";
import { Button, Input, Label, TextArea } from "@heroui/react";
import { runJob, type Job, type JobResult } from "../api";
import { jobDetails } from "../catalog";
import { caseAnswer } from "./CaseAnswer";
import { CheckLayout } from "../ui/CheckLayout";
import { useRequest } from "../useRequest";
import { blank, caseFields, csvFields, fieldLabel, readCasePayload, readCsv, readListCsv, type Draft, type Fields as FieldMap } from "./inputs";

type Field = FieldMap[string];
type CsvSource = { key: string } & (
  { kind: "values"; headers: readonly string[] } | { kind: "rows"; headers: string[] });

const formDescriptions: Record<string, string> = {
  "live-debut": "Compare the planned setlist with a performance report to see what matched, what was skipped, and what was added.",
  "what-aired": "Compare your licensed cues with the broadcaster’s cue sheet. See what matched and which entries are missing from either list.",
  "secret-lineup": "Check proposed show dates against the artist’s existing holds and bookings.",
  "tour-settlement": "Use the promoter’s settlement sheet and the signed deal. The artist earns the higher of the guarantee and the agreed share, less any advance already paid.",
  "ai-training": "Compare your master recording IDs with a training inventory supplied by the provider.",
  societies: "Compare work IDs from the two collection societies’ registration lists.",
};

function CsvUpload({ source, onImport }: { source: CsvSource; onImport: (input: HTMLInputElement, source: CsvSource) => void }) {
  const id = useId();
  const columnNote = source.kind === "rows" ? `Use columns ${source.headers.join(", ")}. Import replaces the rows below.`
    : source.headers.length === 1 ? "Use an id column. Import replaces this list."
    : "Use an id or title column. If both are present, Signet uses id. Import replaces this list.";

  return <div className={`field ${source.kind === "rows" ? "case-import" : "case-list-import"}`}>
    <Label htmlFor={id}>Import {fieldLabel(source.key).toLowerCase()} from CSV</Label>
    <input id={id} type="file" accept=".csv,text/csv" aria-describedby={`${id}-hint`}
      onChange={event => onImport(event.currentTarget, source)} />
    <p id={`${id}-hint`} className="quiet">{columnNote}</p>
  </div>;
}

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

  const hint = field.kind === "list" ? "Separate entries with commas or new lines."
    : field.kind === "json" ? "Enter a JSON array of feature values." : field.hint;
  const hintId = hint ? `${id}-hint` : undefined;
  const whenBlank = field.kind === "number" ? field.whenBlank : undefined;

  return <div className="field">
    <Label htmlFor={id}>{label}</Label>
    {field.kind === "choice"
      ? <select className="case-select" id={id} value={String(value)} required aria-describedby={hintId}
          onChange={event => change(event.target.value)}>
        <option value="" disabled>Choose the basis in the signed deal</option>
        {Object.entries(field.options).map(([option, name]) => <option key={option} value={option}>{name}</option>)}
      </select>
      : field.kind === "json" || field.kind === "list" || field.kind === "line-list"
        ? <TextArea id={id} value={String(value)} rows={3} spellCheck={false} autoComplete="off"
          aria-describedby={hintId} onChange={event => change(event.target.value)} />
        : <Input id={id} autoComplete="off" value={String(value)} required={whenBlank === undefined}
          placeholder={whenBlank?.toString()} aria-describedby={hintId}
          type={field.kind === "date" ? "date" : "text"} inputMode={field.kind === "number" ? "decimal" : undefined}
          onChange={event => change(event.target.value)} />}
    {hint && <p className="quiet" id={hintId}>{hint}</p>}
  </div>;
}

function Fields({ fields, values, change, onImport }: {
  fields: FieldMap;
  values: Record<string, Draft>;
  change: (next: Record<string, Draft>) => void;
  onImport?: (input: HTMLInputElement, source: CsvSource) => void;
}) {
  return Object.entries(fields).map(([key, field]) => {
    const entry = <Entry key={key} field={field} label={fieldLabel(key)} value={values[key]}
      change={next => change({ ...values, [key]: next })} />;
    if (field.kind !== "line-list" || !onImport) return entry;
    return <div className="case-list-field" key={key}>
      {entry}
      <CsvUpload source={{ key, kind: "values", headers: field.headers }} onImport={onImport} />
    </div>;
  });
}

export function CaseScreen({ job }: { job: Job }) {
  const fields = caseFields(job);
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

  async function importCsv(input: HTMLInputElement, source: CsvSource) {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const revision = ++inputRevision.current;
    setImporting(true);
    setMessage({ kind: "status", text: `Reading ${fieldLabel(source.key).toLowerCase()} CSV…` });
    reset();
    try {
      if (file.size > 128 * 1024) throw new Error("Import a CSV under 128 KB.");
      const contents = await file.text();
      if (revision !== inputRevision.current) return;
      const rows = source.kind === "values" ? readListCsv(contents, source.headers) : readCsv(contents, source.headers);
      const value = source.kind === "values" ? rows.join("\n") : rows;
      setDraft(previous => ({ ...previous, [source.key]: value }));
      reset();
      setMessage({ kind: "status", text: `Imported ${rows.length} ${rows.length === 1 ? "row" : "rows"} into ${fieldLabel(source.key).toLowerCase()}.` });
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
      const payload = readCasePayload(job.id, draft, fields);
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

  return <CheckLayout question={details?.name ?? job.title} description={formDescriptions[job.id] ?? details?.description}
    action="Run check" onSubmit={submit} isDisabled={importing} load={load} errorMessage={load.status === "error" ? load.message : undefined}
    dataNote="Use this on a machine you trust. The local Signet service reads what you enter. Fog receives encrypted operands."
    {...caseAnswer(load)}>
    <fieldset className="case-fields" disabled={load.status === "loading"}>
      {csv && <CsvUpload source={{ ...csv, kind: "rows" }} onImport={importCsv} />}
      {message && <p role={message.kind} className={message.kind === "alert" ? "field-error" : "quiet"}>{message.text}</p>}
      <Fields fields={fields} values={draft} change={change} onImport={importCsv} />
    </fieldset>
  </CheckLayout>;
}
