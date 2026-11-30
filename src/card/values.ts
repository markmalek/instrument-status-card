// Reading values out of Home Assistant's states, and writing them as words.

import type { TextPart, ValueRef } from "./config";

/** The part of an entity's state this card reads. */
export interface HaState {
  state: string;
  attributes?: Record<string, unknown>;
}

export type States = Record<string, HaState | undefined>;

/** States that say there is no reading. */
const NO_READING = new Set(["unknown", "unavailable", "none", ""]);

/** The raw value an entity or attribute holds, as text, or null when it has none. */
export function rawValue(states: States, ref: ValueRef): string | null {
  const entity = states[ref.entity];
  if (!entity) return null;
  const value = ref.attribute ? entity.attributes?.[ref.attribute] : entity.state;
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return NO_READING.has(text.toLowerCase()) ? null : text;
}

/** A value as a number, or null when it is not one. */
export function numberOf(text: string | null): number | null {
  if (text === null || text === "") return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

const SECONDS: Record<string, number> = {
  s: 1,
  sec: 1,
  min: 60,
  m: 60,
  h: 3600,
  hr: 3600,
  d: 86400,
};

/** A length of time in seconds, from a number and the unit it is in. */
export function secondsOf(value: number, unit: string | undefined): number {
  return value * (SECONDS[(unit ?? "s").toLowerCase()] ?? 1);
}

/** The unit an entity gives its readings in. */
export function unitOf(states: States, entity: string): string | undefined {
  const unit = states[entity]?.attributes?.unit_of_measurement;
  return typeof unit === "string" && unit ? unit : undefined;
}

/**
 * A point in time from a timestamp sensor or attribute, or null. A time before 2000
 * is a placeholder an integration leaves when nothing runs (1970), not a real time.
 */
export function timeOf(text: string | null): Date | null {
  if (text === null) return null;
  const date = new Date(text);
  return Number.isNaN(date.getTime()) || date.getFullYear() < 2000 ? null : date;
}

/** "6m", "1h 12m", "2h": a length of time, rounded to the minute. */
export function formatDuration(seconds: number): string {
  const minutes = Math.max(0, Math.round(seconds / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** "4:05 PM" in the dashboard's language. */
export function formatClock(date: Date, locale?: string): string {
  try {
    return date.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
  } catch {
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
}

export function formatNumber(value: number, decimals?: number, locale?: string): string {
  const options =
    decimals === undefined
      ? { maximumFractionDigits: 1 }
      : { minimumFractionDigits: decimals, maximumFractionDigits: decimals };
  try {
    return value.toLocaleString(locale, options);
  } catch {
    return value.toLocaleString(undefined, options);
  }
}

/**
 * A raw state as words: "LOW_BATTERY_RETURN" is "Low battery return" and "on" is "On".
 * Text that is already a sentence, a date or a number is left alone.
 */
export function humanize(raw: string): string {
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(raw)) return raw;
  const words = raw.replace(/_+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Underscores as spaces, the rest as it is: "Hinge_v2_plate_2" is "Hinge v2 plate 2". */
export const words = (raw: string) => raw.replace(/_+/g, " ").replace(/\s+/g, " ").trim();

/** One part of a title, caption or stat as text; "" when it has nothing to say. */
export function partText(
  part: TextPart,
  states: States,
  mainState: string,
  locale?: string,
): string {
  if (part.show && !part.show.includes(mainState)) return "";
  let text: string;
  if (part.entity) {
    const raw = rawValue(states, { entity: part.entity, attribute: part.attribute });
    if (raw === null) return "";
    text = valueText(raw, part, part.attribute ? undefined : unitOf(states, part.entity), locale);
    if (!text) return "";
  } else {
    text = part.text ?? "";
  }
  return text ? `${part.prefix ?? ""}${text}${part.suffix ?? ""}` : "";
}

/** A raw value written the way a part asks. */
function valueText(
  raw: string,
  part: TextPart,
  entityUnit: string | undefined,
  locale?: string,
): string {
  const mapped = part.map?.[raw];
  if (mapped !== undefined) return mapped;
  const unit = part.unit ?? entityUnit;
  switch (part.format) {
    case "words":
      return words(raw);
    case "time": {
      const date = timeOf(raw);
      return date ? formatClock(date, locale) : "";
    }
    case "duration": {
      const n = numberOf(raw);
      return n === null ? "" : formatDuration(secondsOf(n, unit));
    }
    default: {
      const n = numberOf(raw);
      if (n === null) return raw;
      const number = formatNumber(n, part.decimals, locale);
      return unit ? `${number} ${unit}` : number;
    }
  }
}

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Text made safe to place in HTML, as content or inside a quoted attribute. */
export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ESCAPES[c]);
}
