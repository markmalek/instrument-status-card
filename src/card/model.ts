// What the card shows, worked out from the config and Home Assistant's states. Pure:
// the clock comes in as `now`, so a test can hold it still.

import type {
  AlertConfig,
  ButtonConfig,
  Icon,
  ProgressConfig,
  StatusConfig,
  TextPart,
  Tone,
} from "./config";
import {
  formatClock,
  formatDuration,
  formatNumber,
  humanize,
  numberOf,
  partText,
  rawValue,
  type States,
  secondsOf,
  timeOf,
  unitOf,
} from "./values";

/** A tone the card may show: a config's, or `off` for a device with no reading. */
export type ShownTone = Tone | "off";

export interface ButtonView {
  /** Which button: "b2" is the third of `buttons`, "a1" the second alert's own. */
  id: string;
  name: string;
  icon?: Icon;
  primary: boolean;
}

export interface ProgressView {
  /** 0 to 100. */
  pct: number;
  /** Drawn in caution: the job is paused or needs a look. */
  paused: boolean;
  left: string;
  right: string;
}

export interface StatView {
  name: string;
  value: string;
  /** The entity a tap on the stat opens; null when taps are off or it reads none. */
  entity: string | null;
}

export interface StatusModel {
  tone: ShownTone;
  name: string;
  scope?: string;
  pill: { text: string; tone: ShownTone };
  title: string;
  caption: string;
  picture: string | null;
  /** The entity a tap on the header opens; null when taps are off or it is missing. */
  entity: string | null;
  offline: string | null;
  progress: ProgressView | null;
  stats: StatView[];
  alert: { text: string; tone: Tone; button: ButtonView | null } | null;
  buttons: ButtonView[];
}

/**
 * Home Assistant's own word for an entity's state, in the reader's language, or
 * undefined when it has none to give.
 */
export type StateWord = (entity: string) => string | undefined;

const join = (parts: string[], between: string) => parts.filter(Boolean).join(between);

const textOf = (
  parts: TextPart[],
  states: States,
  main: string,
  locale: string | undefined,
  between: string,
) =>
  join(
    parts.map((p) => partText(p, states, main, locale)),
    between,
  );

const shows = (show: string[] | undefined, main: string) => !show || show.includes(main);

/** Whether an alert's value says it should show. */
function alertOn(alert: AlertConfig, states: States): string | null {
  const value = rawValue(states, alert);
  if (value === null) return null;
  if (alert.state?.includes(value)) return value;
  if (alert.not && !alert.not.includes(value)) return value;
  const n = numberOf(value);
  if (alert.above !== undefined && n !== null && n > alert.above) return value;
  return null;
}

/** The picture's address: a state's own picture, an entity's picture, or the fixed one. */
export function pictureFor(config: StatusConfig, states: States): string | null {
  const own = (id: string | undefined) => {
    const picture = id ? states[id]?.attributes?.entity_picture : undefined;
    return typeof picture === "string" && picture ? picture : undefined;
  };
  if (config.imageEntity) {
    const state = states[config.imageEntity]?.state;
    const byState = state === undefined ? undefined : config.stateImage[state];
    if (byState) return byState;
    const picture = own(config.imageEntity);
    if (picture) return picture;
  }
  return own(config.picture) ?? config.image ?? null;
}

function progressOf(
  config: StatusConfig,
  progress: ProgressConfig,
  states: States,
  main: string,
  tone: Tone,
  now: Date,
  locale: string | undefined,
): ProgressView | null {
  const visible = progress.show
    ? progress.show.includes(main)
    : tone === "active" || tone === "attention";
  if (!visible) return null;

  const start = progress.start ? timeOf(rawValue(states, progress.start)) : null;
  let end = progress.end ? timeOf(rawValue(states, progress.end)) : null;
  let remaining: number | null = null;
  if (progress.remaining) {
    const n = numberOf(rawValue(states, progress.remaining));
    const unit =
      progress.remainingUnit ??
      (progress.remaining.attribute ? undefined : unitOf(states, progress.remaining.entity));
    if (n !== null && n >= 0) remaining = secondsOf(n, unit);
  }
  if (remaining === null && end) remaining = Math.max(0, (end.getTime() - now.getTime()) / 1000);
  if (!end && remaining !== null) end = new Date(now.getTime() + remaining * 1000);

  let pct: number | null = progress.percent ? numberOf(rawValue(states, progress.percent)) : null;
  if (pct === null && start && end && end > start) {
    pct = ((now.getTime() - start.getTime()) / (end.getTime() - start.getTime())) * 100;
  }
  if (pct === null) return null;
  pct = Math.round(Math.min(100, Math.max(0, pct)));

  const { labels } = config;
  const paused = tone === "attention";
  const left = paused ? `${labels.pausedAt} ${pct}%` : `${pct}% ${labels.done}`;
  const right = join(
    [
      remaining !== null ? `${formatDuration(remaining)} ${labels.left}` : "",
      !paused && end ? `${labels.doneAt} ${formatClock(end, locale)}` : "",
    ],
    " · ",
  );
  return { pct, paused, left, right };
}

/**
 * A stat's second reading: a number is written as the first is, without its unit
 * (a helper reports 64 as "64.0"); anything else as it is.
 */
function countText(raw: string, decimals: number | undefined, locale: string | undefined): string {
  const n = numberOf(raw);
  return n === null ? raw : formatNumber(n, decimals, locale);
}

const buttonView = (button: ButtonConfig, id: string): ButtonView => ({
  id,
  name: button.name,
  icon: button.icon,
  primary: button.primary === true,
});

/** The card's content for these states at this moment. */
export function buildModel(
  config: StatusConfig,
  states: States,
  now: Date,
  locale?: string,
  stateWord?: StateWord,
): StatusModel {
  const main = rawValue(states, { entity: config.entity, attribute: config.attribute });
  const name =
    config.name ?? (states[config.entity]?.attributes?.friendly_name as string) ?? config.entity;
  const offlineByEntity =
    config.offline?.entity && config.offline.state
      ? config.offline.state.includes(states[config.offline.entity]?.state ?? "")
      : false;
  const taps = config.tap === "more-info";
  const entity = taps && states[config.entity] ? config.entity : null;

  // With no reading, what the device last said is stale: the card shows only the
  // header and one sentence, so an old title never reads as a job under way. It is
  // gray, not red: a device that is switched off has not failed.
  if (main === null || offlineByEntity) {
    const { labels } = config;
    return {
      tone: "off",
      name,
      scope: config.scope,
      pill: { text: offlineByEntity ? labels.offline : labels.unavailable, tone: "off" },
      title: "",
      caption: "",
      picture: null,
      entity,
      offline:
        config.offline?.message ??
        (offlineByEntity ? labels.offlineMessage : labels.unavailableMessage),
      progress: null,
      stats: [],
      alert: null,
      buttons: [],
    };
  }

  const state = config.states[main] ?? {};
  const tone: Tone = state.tone ?? "idle";
  // A state the config does not name is written in Home Assistant's own words when it
  // has them, which are in the reader's language. An attribute has none.
  const label =
    state.label ?? (config.attribute ? undefined : stateWord?.(config.entity)) ?? humanize(main);
  const title = textOf(state.title ?? config.title, states, main, locale, " ");
  const caption = textOf(state.caption ?? config.caption, states, main, locale, " · ");

  const stats = config.stats
    .filter((stat) => shows(stat.show, main))
    .map((stat) => {
      let value = partText({ ...stat, show: undefined }, states, main, locale);
      if (value && stat.of) {
        const of = rawValue(states, stat.of);
        if (of !== null) value = `${value} / ${countText(of, stat.decimals, locale)}`;
      }
      return { name: stat.name, value, entity: taps && stat.entity ? stat.entity : null };
    })
    .filter((stat) => stat.value);

  // The first alert whose value says so; the header takes its tone while it shows.
  const hit = config.alerts
    .map((a, i) => ({ a, i, value: alertOn(a, states) }))
    .find((x): x is { a: AlertConfig; i: number; value: string } => x.value !== null);
  const alert = hit
    ? {
        text: hit.a.message.replace(/\{state\}/g, humanize(hit.value)),
        tone: hit.a.tone,
        // Named by the alert's place, so a tap runs the button that was drawn even
        // if another alert has taken over since.
        button: hit.a.button ? buttonView(hit.a.button, `a${hit.i}`) : null,
      }
    : null;
  const pill = hit?.a.pill ? { text: hit.a.pill, tone: hit.a.tone } : { text: label, tone };

  return {
    tone: hit ? hit.a.tone : tone,
    name,
    scope: config.scope,
    pill,
    title,
    caption,
    picture: pictureFor(config, states),
    entity,
    offline: null,
    progress: config.progress
      ? progressOf(config, config.progress, states, main, tone, now, locale)
      : null,
    stats,
    alert,
    buttons: config.buttons
      .map((button, i) => ({ button, id: `b${i}` }))
      .filter(({ button }) => shows(button.show, main))
      .map(({ button, id }) => buttonView(button, id)),
  };
}

/** How many failed picture addresses a card keeps; the oldest goes first. */
export const MAX_BROKEN = 20;

/**
 * The picture to draw: none when this address failed to load before. Home Assistant's
 * picture addresses carry a token that changes, so a new address is tried again.
 */
export function shownPicture(url: string | null, broken: ReadonlySet<string>): string | null {
  return url && !broken.has(url) ? url : null;
}

/** Note a picture address that failed, keeping the list short. */
export function rememberBroken(broken: Set<string>, url: string): void {
  broken.delete(url);
  broken.add(url);
  while (broken.size > MAX_BROKEN) {
    const oldest = broken.values().next().value;
    if (oldest === undefined) break;
    broken.delete(oldest);
  }
}

/** The action a button runs: its own, or the one its entity's domain implies. */
export function actionFor(
  button: ButtonConfig,
  mainEntity: string,
): { domain: string; service: string; data: Record<string, unknown>; target?: string } {
  const data = { ...(button.data ?? {}) };
  if (button.action) {
    const [domain, service] = button.action.split(".");
    const target =
      button.target ??
      button.entity ??
      (mainEntity.startsWith(`${domain}.`) ? mainEntity : undefined);
    return { domain, service, data, target };
  }
  const entity = button.entity ?? "";
  const domain = entity.split(".")[0];
  const service = domain === "button" || domain === "input_button" ? "press" : "turn_on";
  return { domain, service, data, target: entity };
}

/** The config of the button a view's id names: "b0" in `buttons`, "a0" an alert's own. */
export function buttonFor(config: StatusConfig, id: string): ButtonConfig | null {
  const match = /^([ab])(\d+)$/.exec(id);
  if (!match) return null;
  const index = Number(match[2]);
  return match[1] === "a"
    ? (config.alerts[index]?.button ?? null)
    : (config.buttons[index] ?? null);
}
