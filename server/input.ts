export class InputError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function object(value: unknown, label: string): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new InputError(`${label} must be an object`);
  }
  return value as Record<string, unknown>;
}

export function list(value: unknown, label: string, min = 0, max = 128): unknown[] {
  if (!Array.isArray(value) || value.length < min || value.length > max) {
    throw new InputError(`${label} must be an array with ${min} to ${max} items`);
  }
  return value;
}

export function text(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 128) {
    throw new InputError(`${label} must be a nonempty string of at most 128 characters`);
  }
  return value;
}

export function texts(value: unknown, label: string, min = 0): string[] {
  return list(value, label, min).map(item => text(item, label));
}

export function boolean(value: unknown, label: string): boolean {
  if (typeof value !== 'boolean') throw new InputError(`${label} must be true or false`);
  return value;
}

export function scaled(value: unknown, label: string, scale: number, min: number, max: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max) {
    const units = Math.round(value * scale);
    if (units / scale === value) return units === 0 ? 0 : units;
  }
  throw new InputError(`${label} must be a number from ${min} to ${max} in increments of ${1 / scale}`);
}

export function amount(value: unknown, label: string): number {
  return scaled(value, label, 100, 0, 1_000_000_000);
}

export function percent(value: unknown, label: string): number {
  return scaled(value, label, 100, 0, 100);
}

export function rate(value: unknown): number {
  return scaled(value, 'rate', 1_000_000, 0, 100);
}

export function count(value: unknown, label: string): number {
  return scaled(value, label, 1, 0, 10_000_000);
}

export function vector(value: unknown, label: string, max = 64): number[] {
  return list(value, label, 1, max).map(item => scaled(item, label, 100, -1000, 1000));
}

export function nonzero(values: number[], label: string): number[] {
  if (!values.some(value => value !== 0)) throw new InputError(`${label} cannot be an all-zero vector`);
  return values;
}

export function sameDimension(first: readonly number[], second: readonly number[], label: string) {
  if (first.length !== second.length) throw new InputError(`${label} must have the same vector length`);
}

export function date(value: unknown, label: string): string {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const time = Date.parse(`${value}T00:00:00Z`);
    if (Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value) return value;
  }
  throw new InputError(`${label} must be a real date in YYYY-MM-DD format`);
}

export function token(value: string): string {
  return value.trim().toLowerCase();
}
