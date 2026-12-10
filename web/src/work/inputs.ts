import type { Job, JsonValue, Payload } from "../api";

export type Draft = string | boolean | Draft[] | { [key: string]: Draft };
type Field = { hint?: string } & (
  | { kind: "text" | "date" | "bool" }
  | { kind: "number"; whenBlank?: number }
  | { kind: "list"; item: "text" | "number" }
  | { kind: "line-list"; headers: readonly string[] }
  | { kind: "choice"; options: Record<string, string> }
  | { kind: "object"; fields: Fields }
  | { kind: "rows"; row: Field }
  | { kind: "json" });
export type Fields = Record<string, Field>;

const labels: Record<string, string> = {
  artistMinimum: "Artist minimum ($)", labelMaximum: "Label offer ($)", percent: "Share (%)",
  rate: "Dollars per unit", id: "Identifier", percents: "Writer shares (%)",
  gross: "Gross show receipts ($)", guarantee: "Artist guarantee ($)", versusPercent: "Artist’s share (%)",
  percentageBasis: "Percentage basis", deductibleExpenses: "Agreed deductible expenses ($, optional)",
  advance: "Advance already paid ($, optional)", setlistIds: "Planned setlist", recordingIds: "Songs performed",
  licensedCueIds: "Licensed cue list", episodeCueIds: "Aired cue list", firstWorkIds: "First society’s work IDs",
  secondWorkIds: "Second society’s work IDs", masterIds: "Your master recording IDs", trainingSetIds: "Provider’s inventory IDs",
  holdDates: "Proposed show dates", busyDates: "Existing holds and bookings",
  dollars: "Amount ($)", statementTotal: "Statement total ($)", streamCounts: "Statement lines",
  volume: "Volume", first: "First feature vector", second: "Second feature vector",
  bounces: "Alternate mixes", master: "Reference recording", upload: "Submitted clip",
  people: "Payees", units: "Units sold or played", writerSongIds: "Writer’s work IDs",
  pool: "Unclaimed payments", tags: "Catalog tags", heirMode: "Require two heir approvals",
  uniqueListeners: "Unique listeners", meanGapSeconds: "Average seconds between plays",
  start: "Window start", end: "Window end", threshold: "Keep threshold (%)", demoScore: "Demo score (%)",
  minSimilarity: "Minimum similarity (%)", maxBitErrors: "Maximum differing bits",
};

export function fieldLabel(key: string) {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/\bIds\b/g, "IDs").replace(/\bId\b/g, "ID");
  return labels[key] ?? words[0].toUpperCase() + words.slice(1);
}

function isObject(value: unknown): value is Payload {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function shape(example: JsonValue): Field {
  if (Array.isArray(example)) {
    if (example.length && example.every(value => typeof value === "number")) return { kind: "list", item: "number" };
    if (example.every(value => typeof value === "string")) return { kind: "list", item: "text" };
    if (example.length && example.every(isObject)) return { kind: "rows", row: shape(example[0]) };
    return { kind: "json" };
  }
  if (isObject(example)) return { kind: "object", fields: schema(example) };
  if (typeof example === "number") return { kind: "number" };
  if (typeof example === "boolean") return { kind: "bool" };
  if (typeof example === "string" && /^\d{4}-\d{2}-\d{2}$/.test(example)) return { kind: "date" };
  return { kind: "text" };
}

function schema(example: Payload): Fields {
  return Object.fromEntries(Object.entries(example).map(([key, value]) => [key, shape(value)]));
}

const songList = { kind: "line-list", headers: ["id", "title"], hint: "One song title or ID per line. Use the same format in both lists." } as const;
const cueList = { kind: "line-list", headers: ["id", "title"], hint: "One cue title or ID per line. Use the same format in both lists." } as const;
const idList = { kind: "line-list", headers: ["id"], hint: "One ID per line. Use the same ID format in both lists." } as const;
const dateList = { kind: "line-list", headers: ["date"], hint: "One date per line in YYYY-MM-DD format." } as const;
const caseOverrides: Record<string, Fields> = {
  "live-debut": { setlistIds: songList, recordingIds: songList },
  "what-aired": { licensedCueIds: cueList, episodeCueIds: cueList },
  "secret-lineup": { holdDates: dateList, busyDates: dateList },
  societies: { firstWorkIds: idList, secondWorkIds: idList },
  "ai-training": { masterIds: idList, trainingSetIds: idList },
  "tour-settlement": {
    gross: { kind: "number", hint: "Use gross receipts from the promoter’s settlement sheet." },
    guarantee: { kind: "number", hint: "Enter 0 if the signed deal has no guarantee." },
    versusPercent: { kind: "number", hint: "Enter 0 if the signed deal has no percentage share." },
    percentageBasis: { kind: "choice", options: { gross: "Gross receipts", net: "Net after agreed expenses" } },
    deductibleExpenses: { kind: "number", whenBlank: 0, hint: "Enter only deductions allowed by the signed deal." },
    advance: { kind: "number", whenBlank: 0 },
  },
};

export function caseFields(job: Pick<Job, "id" | "example">): Fields {
  return { ...schema(job.example), ...caseOverrides[job.id] };
}

export function blank(field: Field): Draft {
  switch (field.kind) {
    case "bool": return false;
    case "rows": return [];
    case "object": return Object.fromEntries(Object.entries(field.fields).map(([key, value]) => [key, blank(value)]));
    default: return "";
  }
}

function requireText(value: Draft, label: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`Enter ${label}.`);
  return value.trim();
}

function number(value: Draft, label: string) {
  const text = requireText(value, label);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) || !Number.isFinite(Number(text)))
    throw new Error(`Enter a valid number for ${label}.`);
  return Number(text);
}

function read(value: Draft, field: Field, label: string): JsonValue {
  switch (field.kind) {
    case "bool": return value === true;
    case "number": return field.whenBlank !== undefined && typeof value === "string" && !value.trim()
      ? field.whenBlank : number(value, label);
    case "text":
    case "date": return requireText(value, label);
    case "choice": {
      if (typeof value !== "string" || !Object.hasOwn(field.options, value)) throw new Error(`Choose ${label.toLowerCase()}.`);
      return value;
    }
    case "line-list": return String(value).split(/\r\n?|\n/).map(part => part.trim()).filter(Boolean);
    case "list": {
      const parts = String(value).split(/[,\n]/).map(part => part.trim()).filter(Boolean);
      return field.item === "number" ? parts.map(part => number(part, label)) : parts;
    }
    case "rows": return (value as Draft[]).map((row, index) => read(row, field.row, `${label} ${index + 1}`));
    case "object": return readFields(value as Record<string, Draft>, field.fields);
    case "json": {
      const input = requireText(value, label);
      try {
        return JSON.parse(input);
      } catch {
        throw new Error(`${label} must contain valid JSON.`);
      }
    }
  }
}

function readFields(draft: Record<string, Draft>, fields: Fields): Payload {
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, read(draft[key], field, fieldLabel(key))]));
}

const breakdownJobs = new Set(["royalty-audit", "split-check", "live-debut", "what-aired", "tour-settlement", "secret-lineup"]);

export function readCasePayload(jobId: string, draft: Record<string, Draft>, fields: Fields): Payload {
  const values = readFields(draft, fields);
  if (breakdownJobs.has(jobId)) values.includeBreakdown = true;
  return values;
}

export const csvFields: Record<string, { key: string; headers: string[] }> = {
  royalties: { key: "people", headers: ["id", "percent", "rate"] },
  "royalty-audit": { key: "streamCounts", headers: ["streams", "rate"] },
  "unclaimed-money": { key: "pool", headers: ["id", "dollars"] },
};

function csvTable(contents: string) {
  const data = contents.replace(/^\ufeff/, "");
  const table: string[][] = [];
  let row: string[] = [], field = "", quoted = false, closed = false;
  function endField() {
    row.push(field);
    field = "";
    closed = false;
  }
  function endRow() {
    endField();
    if (row.some(cell => cell.trim())) table.push(row);
    row = [];
  }

  for (let i = 0; i < data.length; i++) {
    const char = data[i];
    if (quoted) {
      if (char === '"' && data[i + 1] === '"') {
        field += '"';
        i++;
      } else if (char === '"') {
        quoted = false;
        closed = true;
      } else {
        field += char;
      }
    } else if (char === ",") {
      endField();
    } else if (char === "\r" || char === "\n") {
      if (char === "\r" && data[i + 1] === "\n") i++;
      endRow();
    } else if (char === '"' && !field && !closed) {
      quoted = true;
    } else if (char === '"' || closed) {
      throw new Error("A CSV column has invalid quoting.");
    } else {
      field += char;
    }
  }
  if (quoted) throw new Error("A CSV column is missing its closing quote.");
  endRow();
  const header = table.shift()?.map(cell => cell.trim().toLowerCase()) ?? [];
  if (new Set(header).size !== header.length) throw new Error("Use each CSV column header once.");
  return { header, rows: table };
}

function csvValues({ header, rows }: ReturnType<typeof csvTable>, columns: readonly string[]) {
  if (rows.length === 0 || rows.length > 128) throw new Error("Import between 1 and 128 rows at a time.");
  const positions = columns.map(column => header.indexOf(column));
  return rows.map((values, index) => {
    if (values.length !== header.length || positions.some(position => !values[position].trim()))
      throw new Error(`Check the values on data row ${index + 1}.`);
    return positions.map(position => values[position].trim());
  });
}

export function readCsv(contents: string, columns: string[]): Record<string, Draft>[] {
  const table = csvTable(contents);
  if (!columns.every(column => table.header.includes(column)))
    throw new Error(`The CSV needs these column headers: ${columns.join(", ")}.`);
  return csvValues(table, columns).map(values => Object.fromEntries(columns.map((column, index) => [column, values[index]])));
}

export function readListCsv(contents: string, headers: readonly string[]): string[] {
  const table = csvTable(contents);
  const column = headers.find(header => table.header.includes(header));
  if (!column) throw new Error(`The CSV needs a column named ${headers.join(" or ")}.`);
  return csvValues(table, [column]).map(([value], index) => {
    if (/[\r\n]/.test(value)) throw new Error(`Keep the value on data row ${index + 1} on one line.`);
    return value;
  });
}
