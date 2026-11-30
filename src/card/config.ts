// The YAML a dashboard gives the card: its shape, its defaults and its checks.
// parseConfig throws a sentence naming the option at fault; Home Assistant shows it
// on the card.

/** The card's name: its custom element tag and the start of its error messages. */
export const TAG = "instrument-status-card";

/** What a state means, as a color: running, resting, needs a look, finished, broken. */
export type Tone = "active" | "idle" | "attention" | "done" | "fail";
export const TONES: Tone[] = ["active", "idle", "attention", "done", "fail"];

export const ALERT_TONES: ("attention" | "fail")[] = ["attention", "fail"];

export type ColorScheme = "auto" | "dark" | "light";
export const COLOR_SCHEMES: ColorScheme[] = ["auto", "dark", "light"];

/** What a tap on the header or a stat does. */
export type TapAction = "more-info" | "none";
const TAP_ACTIONS: TapAction[] = ["more-info", "none"];

/** How a value is written: as it is, with spaces for underscores, or read as a number, a length of time or a clock time. */
export type Format = "words" | "number" | "duration" | "time";
export const FORMATS: Format[] = ["words", "number", "duration", "time"];

export type Icon = "stop" | "pause" | "play" | "up" | "reset";
export const ICONS: Icon[] = ["stop", "pause", "play", "up", "reset"];

/** One piece of text: fixed, or read from an entity's state or attribute. */
export interface TextPart {
  text?: string;
  entity?: string;
  attribute?: string;
  /** A value's own words: `{ edge: Edge cut }`. */
  map?: Record<string, string>;
  format?: Format;
  unit?: string;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  /** The main entity's states this part shows in; every state when left out. */
  show?: string[];
}

/** Where a value comes from: an entity's state, or one of its attributes. */
export interface ValueRef {
  entity: string;
  attribute?: string;
}

export interface StateConfig {
  label?: string;
  tone?: Tone;
  title?: TextPart[];
  caption?: TextPart[];
}

export interface ProgressConfig {
  /** A 0 to 100 reading. Without it the bar runs from start to end. */
  percent?: ValueRef;
  /** A length of time; its unit comes from the entity (s, min, h, d) or `remaining_unit`. */
  remaining?: ValueRef;
  remainingUnit?: string;
  start?: ValueRef;
  end?: ValueRef;
  /** States the bar shows in; by default an active or attention state. */
  show?: string[];
}

export interface StatConfig extends TextPart {
  name: string;
  /** A second reading written after the first: layer 40 / 64. */
  of?: ValueRef;
}

export interface ButtonConfig {
  name: string;
  icon?: Icon;
  /** A button, input_button, script or scene entity to press or run. */
  entity?: string;
  /** A Home Assistant action, `domain.action`. */
  action?: string;
  data?: Record<string, unknown>;
  /** The entity the action acts on; the main entity when its domain matches. */
  target?: string;
  show?: string[];
  primary?: boolean;
  /** Ask before acting. */
  confirm?: boolean;
  /** The question asked, in place of the card's own. */
  confirmText?: string;
}

export interface AlertConfig extends ValueRef {
  /** Shows when the value is one of these. */
  state?: string[];
  /** Shows when the value is anything but these (and not unknown or unavailable). */
  not?: string[];
  /** Shows when the value reads as a number above this. */
  above?: number;
  message: string;
  tone: "attention" | "fail";
  /** Words for the header's pill while the alert shows. */
  pill?: string;
  button?: ButtonConfig;
}

export interface OfflineConfig {
  entity?: string;
  state?: string[];
  message?: string;
}

export interface Labels {
  done: string;
  left: string;
  doneAt: string;
  pausedAt: string;
  offline: string;
  offlineMessage: string;
  unavailable: string;
  unavailableMessage: string;
  confirm: string;
  confirmAgain: string;
}

export const DEFAULT_LABELS: Labels = {
  done: "done",
  left: "left",
  doneAt: "done",
  pausedAt: "Paused at",
  offline: "Offline",
  offlineMessage: "Not answering. It may be switched off or off the network.",
  unavailable: "Unavailable",
  unavailableMessage: "No reading. The device may be off, or its entity was renamed or removed.",
  confirm: "Are you sure?",
  confirmAgain: "Press again",
};

/** Each label's name in YAML. */
export const LABEL_KEYS: Record<keyof Labels, string> = {
  done: "done",
  left: "left",
  doneAt: "done_at",
  pausedAt: "paused_at",
  offline: "offline",
  offlineMessage: "offline_message",
  unavailable: "unavailable",
  unavailableMessage: "unavailable_message",
  confirm: "confirm",
  confirmAgain: "confirm_again",
};

export interface StatusConfig {
  entity: string;
  attribute?: string;
  name?: string;
  scope?: string;
  states: Record<string, StateConfig>;
  title: TextPart[];
  caption: TextPart[];
  /** An entity whose own picture the card shows: a print's cover image. */
  picture?: string;
  image?: string;
  imageEntity?: string;
  stateImage: Record<string, string>;
  progress?: ProgressConfig;
  stats: StatConfig[];
  alerts: AlertConfig[];
  offline?: OfflineConfig;
  buttons: ButtonConfig[];
  labels: Labels;
  colorScheme: ColorScheme;
  tap: TapAction;
}

/** The config as it arrives from YAML: any shape, checked by parseConfig. */
export type RawConfig = Record<string, unknown>;

type Obj = Record<string, unknown>;

const fail = (message: string): never => {
  throw new Error(`${TAG}: ${message}`);
};

const isObject = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const none = (value: unknown): value is null | undefined => value === undefined || value === null;

const ENTITY_ID = /^[a-z_]+\.[a-z0-9_]+$/;
const ACTION = /^[a-z_]+\.[a-z0-9_]+$/;

function entityId(value: unknown, what: string): string {
  return typeof value === "string" && ENTITY_ID.test(value)
    ? value
    : fail(`${what} must be an entity id like sensor.name`);
}

const optionalEntity = (value: unknown, what: string) =>
  none(value) ? undefined : entityId(value, what);

function optionalText(value: unknown, what: string): string | undefined {
  if (none(value)) return undefined;
  if (typeof value === "string" || typeof value === "number") return String(value);
  return fail(`${what} must be text`);
}

function optionalNumber(value: unknown, what: string): number | undefined {
  if (none(value)) return undefined;
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : fail(`${what} must be a number`);
}

/** A state as text. YAML may read an unquoted `on` or `off` as true or false. */
function stateText(item: unknown, what: string): string {
  if (typeof item === "boolean") return item ? "on" : "off";
  return typeof item === "string" || typeof item === "number"
    ? String(item)
    : fail(`${what} must be a state or a list of states`);
}

/** One state or a list of them, as a list of text. */
function stateList(value: unknown, what: string): string[] | undefined {
  if (none(value)) return undefined;
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => stateText(item, what));
}

function oneOf<T extends string>(value: unknown, list: T[], what: string): T | undefined {
  if (none(value)) return undefined;
  return list.includes(value as T)
    ? (value as T)
    : fail(`${what} must be one of ${list.join(", ")}`);
}

function decimalsOf(value: unknown): number | undefined {
  if (none(value)) return undefined;
  return Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 6
    ? (value as number)
    : fail("decimals must be a whole number from 0 to 6");
}

function textRecord(value: unknown, what: string): Record<string, string> | undefined {
  if (none(value)) return undefined;
  if (!isObject(value)) return fail(`${what} must be a list of value: words pairs`);
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)]));
}

/** An object without the keys that hold nothing. */
function compact<T extends object>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

function valueRef(value: unknown, what: string): ValueRef {
  if (typeof value === "string") return { entity: entityId(value, what) };
  if (!isObject(value)) return fail(`${what} must be an entity id or { entity, attribute }`);
  return compact({
    entity: entityId(value.entity, `${what}'s entity`),
    attribute: optionalText(value.attribute, `${what}'s attribute`),
  });
}

const optionalRef = (value: unknown, what: string) =>
  none(value) ? undefined : valueRef(value, what);

function partOf(raw: unknown, what: string): TextPart {
  if (typeof raw === "string" || typeof raw === "number") return { text: String(raw) };
  if (!isObject(raw)) return fail(`${what} must be text or { entity, ... }`);
  const part = compact({
    text: optionalText(raw.text, `${what}'s text`),
    entity: optionalEntity(raw.entity, `${what}'s entity`),
    attribute: optionalText(raw.attribute, `${what}'s attribute`),
    map: textRecord(raw.map, `${what}'s map`),
    format: oneOf(raw.format, FORMATS, `${what}'s format`),
    unit: optionalText(raw.unit, `${what}'s unit`),
    decimals: decimalsOf(raw.decimals),
    prefix: optionalText(raw.prefix, `${what}'s prefix`),
    suffix: optionalText(raw.suffix, `${what}'s suffix`),
    show: stateList(raw.show, `${what}'s show`),
  });
  if (part.text === undefined && part.entity === undefined) {
    fail(`${what} needs text or an entity`);
  }
  return part;
}

/** Text, one { entity } part, or a list of either, as a list of parts. */
function textOf(value: unknown, what: string): TextPart[] {
  if (none(value)) return [];
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => partOf(item, what));
}

function stateOf(raw: unknown, state: string): StateConfig {
  if (typeof raw === "string") return { label: raw };
  if (!isObject(raw)) return fail(`states.${state} must be a label or { label, tone }`);
  return compact({
    label: optionalText(raw.label, `states.${state}.label`),
    tone: oneOf(raw.tone, TONES, `states.${state}.tone`),
    title: none(raw.title) ? undefined : textOf(raw.title, `states.${state}.title`),
    caption: none(raw.caption) ? undefined : textOf(raw.caption, `states.${state}.caption`),
  });
}

function statesOf(value: unknown): Record<string, StateConfig> {
  if (none(value)) return {};
  if (!isObject(value)) return fail("states must be a list of state: { label, tone } pairs");
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, stateOf(v, k)]));
}

function progressOf(value: unknown): ProgressConfig | undefined {
  if (none(value)) return undefined;
  if (!isObject(value)) return fail("progress must be { percent, remaining, start, end }");
  const progress = compact({
    percent: optionalRef(value.percent, "progress.percent"),
    remaining: optionalRef(value.remaining, "progress.remaining"),
    remainingUnit: optionalText(value.remaining_unit, "progress.remaining_unit"),
    start: optionalRef(value.start, "progress.start"),
    end: optionalRef(value.end, "progress.end"),
    show: stateList(value.show, "progress.show"),
  });
  // The visual editor writes an empty group before its first field is filled in.
  if (Object.keys(progress).length === 0) return undefined;
  if (!progress.percent && !progress.remaining && !(progress.start && progress.end)) {
    fail("progress needs percent, remaining, or start and end");
  }
  return progress;
}

function statOf(raw: unknown, i: number): StatConfig {
  if (!isObject(raw)) return fail(`stats ${i + 1} must be { name, entity }`);
  const name =
    optionalText(raw.name, `stats ${i + 1}'s name`) ?? fail(`stats ${i + 1} needs a name`);
  return compact({
    ...partOf(raw, `stats ${i + 1}`),
    name,
    of: optionalRef(raw.of, `stats ${i + 1}'s of`),
  });
}

function buttonOf(raw: unknown, what: string): ButtonConfig {
  if (!isObject(raw)) return fail(`${what} must be { name, entity } or { name, action }`);
  const name = optionalText(raw.name, `${what}'s name`) ?? fail(`${what} needs a name`);
  const entity = optionalEntity(raw.entity, `${what}'s entity`);
  const action = optionalText(raw.action, `${what}'s action`);
  if (action !== undefined && !ACTION.test(action)) {
    fail(`${what}'s action must look like vacuum.start`);
  }
  if (!entity && !action) fail(`${what} needs an entity to press or an action`);
  if (entity && !action && !/^(button|input_button|script|scene)\./.test(entity)) {
    fail(`${what}: give an action for ${entity}, or use a button, script or scene`);
  }
  if (!none(raw.data) && !isObject(raw.data)) {
    fail(`${what}'s data must be a list of name: value pairs`);
  }
  if (!none(raw.confirm) && typeof raw.confirm !== "boolean") {
    fail(`${what}'s confirm must be true or false; a question of your own goes in confirm_text`);
  }
  const confirmText = optionalText(raw.confirm_text, `${what}'s confirm_text`);
  // A question to ask is a wish to be asked, unless confirm says no.
  const confirm = raw.confirm === true || (confirmText !== undefined && raw.confirm !== false);
  return compact({
    name,
    icon: oneOf(raw.icon, ICONS, `${what}'s icon`),
    entity,
    action,
    data: isObject(raw.data) ? raw.data : undefined,
    target: optionalEntity(raw.target, `${what}'s target`),
    show: stateList(raw.show, `${what}'s show`),
    primary: raw.primary === true ? true : undefined,
    confirm: confirm ? true : undefined,
    confirmText: confirm ? confirmText : undefined,
  });
}

function alertOf(raw: unknown, i: number): AlertConfig {
  const what = `alerts ${i + 1}`;
  if (!isObject(raw)) return fail(`${what} must be { entity, state, message }`);
  const ref = valueRef(raw.entity, `${what}'s entity`);
  const alert = compact({
    ...ref,
    attribute: optionalText(raw.attribute, `${what}'s attribute`) ?? ref.attribute,
    state: stateList(raw.state, `${what}'s state`),
    not: stateList(raw.not, `${what}'s not`),
    above: optionalNumber(raw.above, `${what}'s above`),
    message: optionalText(raw.message, `${what}'s message`) ?? fail(`${what} needs a message`),
    tone: oneOf(raw.tone, ALERT_TONES, `${what}'s tone`) ?? "attention",
    pill: optionalText(raw.pill, `${what}'s pill`),
    button: none(raw.button) ? undefined : buttonOf(raw.button, `${what}'s button`),
  });
  if (!alert.state && !alert.not && alert.above === undefined) {
    fail(`${what} needs state, not or above`);
  }
  return alert;
}

function offlineOf(value: unknown): OfflineConfig | undefined {
  if (none(value)) return undefined;
  if (!isObject(value)) return fail("offline must be { entity, state, message }");
  const offline = compact({
    entity: optionalEntity(value.entity, "offline's entity"),
    state: stateList(value.state, "offline's state"),
    message: optionalText(value.message, "offline's message"),
  });
  if (offline.entity && !offline.state) fail("offline needs the state that means offline");
  return offline;
}

function labelsOf(value: unknown): Labels {
  if (none(value)) return { ...DEFAULT_LABELS };
  if (!isObject(value)) return fail("labels must be a list of name: text pairs");
  const labels = { ...DEFAULT_LABELS };
  for (const [key, yaml] of Object.entries(LABEL_KEYS) as [keyof Labels, string][]) {
    const text = optionalText(value[yaml], `labels.${yaml}`);
    if (text !== undefined) labels[key] = text;
  }
  return labels;
}

function listOf<T>(value: unknown, what: string, each: (v: unknown, i: number) => T): T[] {
  if (none(value)) return [];
  if (!Array.isArray(value)) return fail(`${what} must be a list`);
  return value.map(each);
}

/** A tap opens the entity's more-info dialog unless the config turns that off. */
function tapOf(value: unknown): TapAction {
  if (none(value)) return "more-info";
  const action = isObject(value) ? value.action : undefined;
  return TAP_ACTIONS.includes(action as TapAction)
    ? (action as TapAction)
    : fail(`tap_action must be { action: ${TAP_ACTIONS.join(" | ")} }`);
}

/** Check and fill in a dashboard config. Throws with a message Home Assistant shows. */
export function parseConfig(raw: RawConfig | undefined): StatusConfig {
  if (!isObject(raw)) return fail("needs a config");
  if (none(raw.entity)) fail("needs an entity");
  const stats = listOf(raw.stats, "stats", statOf);
  if (stats.length > 3) fail("a status card shows at most 3 stats");
  return compact({
    entity: entityId(raw.entity, "entity"),
    attribute: optionalText(raw.attribute, "attribute"),
    name: optionalText(raw.name, "name"),
    scope: optionalText(raw.scope, "scope"),
    states: statesOf(raw.states),
    title: textOf(raw.title, "title"),
    caption: textOf(raw.caption, "caption"),
    picture: optionalEntity(raw.picture, "picture"),
    image: optionalText(raw.image, "image"),
    imageEntity: optionalEntity(raw.image_entity, "image_entity"),
    stateImage: textRecord(raw.state_image, "state_image") ?? {},
    progress: progressOf(raw.progress),
    stats,
    alerts: listOf(raw.alerts, "alerts", alertOf),
    offline: offlineOf(raw.offline),
    buttons: listOf(raw.buttons, "buttons", (b, i) => buttonOf(b, `buttons ${i + 1}`)),
    labels: labelsOf(raw.labels),
    colorScheme: oneOf(raw.color_scheme, COLOR_SCHEMES, "color_scheme") ?? "auto",
    tap: tapOf(raw.tap_action),
  });
}
