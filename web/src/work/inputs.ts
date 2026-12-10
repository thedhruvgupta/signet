import type { JsonValue, Payload } from "../api";

export type Draft = string | boolean | Draft[] | { [key: string]: Draft };
type Field =
  | { kind: "text" | "date" | "number" | "bool" }
  | { kind: "list"; item: "text" | "number" }
  | { kind: "object"; fields: Fields }
  | { kind: "rows"; row: Field }
  | { kind: "json" };
export type Fields = Record<string, Field>;

const labels: Record<string, string> = {
  artistMinimum: "Artist minimum ($)", labelMaximum: "Label offer ($)", percent: "Share (%)",
  rate: "Dollars per unit", id: "Identifier", percents: "Writer shares (%)",
  gross: "Show gross ($)", guarantee: "Guaranteed payment ($)", versusPercent: "Revenue share (%)",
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

export function schema(example: Payload): Fields {
  return Object.fromEntries(Object.entries(example).map(([key, value]) => [key, shape(value)]));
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
    case "number": return number(value, label);
    case "text":
    case "date": return requireText(value, label);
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

export function readFields(draft: Record<string, Draft>, fields: Fields): Payload {
  return Object.fromEntries(Object.entries(fields).map(([key, field]) => [key, read(draft[key], field, fieldLabel(key))]));
}

export const csvFields: Record<string, { key: string; headers: string[] }> = {
  royalties: { key: "people", headers: ["id", "percent", "rate"] },
  "royalty-audit": { key: "streamCounts", headers: ["streams", "rate"] },
  "unclaimed-money": { key: "pool", headers: ["id", "dollars"] },
};

export function readCsv(contents: string, columns: string[]): Record<string, Draft>[] {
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
  if (new Set(header).size !== header.length || !columns.every(column => header.includes(column)))
    throw new Error(`The CSV needs these column headers: ${columns.join(", ")}.`);
  if (table.length === 0 || table.length > 128) throw new Error("Import between 1 and 128 rows at a time.");
  const positions = columns.map(column => header.indexOf(column));
  return table.map((values, index) => {
    if (values.length !== header.length || positions.some(position => !values[position].trim()))
      throw new Error(`Check the values on data row ${index + 1}.`);
    return Object.fromEntries(columns.map((column, i) => [column, values[positions[i]].trim()]));
  });
}
