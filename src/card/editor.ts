// The card's visual editor: a form Home Assistant draws from this description, with
// the same controls its own cards use. The card ships no editor element of its own.
//
// Lists (stats, alerts, buttons) get a field for each of their options. What is a map
// or a mix of text and entities (`states`, `title`, `caption`, `state_image`) is a
// YAML box inside the form. Home Assistant keeps every key of the config the form does
// not show, so nothing is lost by an edit made in it. A config the form cannot show at
// all turns the form off, and Home Assistant opens its YAML editor instead
// (assertConfig).

import { ALERT_TONES, COLOR_SCHEMES, FORMATS, ICONS, type RawConfig, type TONES } from "./config";

/** A field or a group of fields, as Home Assistant's form reads it. */
export type FormSchema = Record<string, unknown>;

/** What Home Assistant hands back when it asks for a field's label or help. */
interface Asked {
  name: string;
  label?: string;
  helper?: string;
}

export interface ConfigForm {
  schema: FormSchema[];
  /** The label for a field; undefined leaves Home Assistant's own. */
  computeLabel: (schema: Asked) => string | undefined;
  /** A longer text under a field. */
  computeHelper: (schema: Asked) => string | undefined;
  /** Throws for a config the form cannot show. */
  assertConfig: (config: RawConfig) => void;
}

const TEXT = { text: {} };
const LONG_TEXT = { text: { multiline: true } };
const NUMBER = { number: { mode: "box", step: "any" } };
const DECIMALS = { number: { mode: "box", min: 0, max: 6, step: 1 } };
const BOOLEAN = { boolean: {} };
const ENTITY = { entity: {} };
/** The entities a button can press or run without naming an action. */
const PRESSABLE = { entity: { filter: { domain: ["button", "input_button", "script", "scene"] } } };
/** A list of states, typed one at a time. */
const STATES = { text: { multiple: true } };
const YAML = { object: {} };

const options = (pairs: Record<string, string>) => ({
  select: {
    mode: "dropdown",
    options: Object.entries(pairs).map(([value, label]) => ({ value, label })),
  },
});

const TONE_WORDS: Record<(typeof TONES)[number], string> = {
  active: "Active (accent, shows the bar)",
  idle: "Idle (gray)",
  attention: "Attention (caution, shows the bar)",
  done: "Done (green)",
  fail: "Failed (red)",
};
const ALERT_TONE = options(Object.fromEntries(ALERT_TONES.map((tone) => [tone, TONE_WORDS[tone]])));

const FORMAT_WORDS: Record<(typeof FORMATS)[number], string> = {
  words: "Words (underscores as spaces)",
  number: "Number",
  duration: "Length of time (1h 12m)",
  time: "Clock time (4:05 PM)",
};
const FORMAT = options(Object.fromEntries(FORMATS.map((format) => [format, FORMAT_WORDS[format]])));

const ICON_WORDS: Record<(typeof ICONS)[number], string> = {
  stop: "Stop",
  pause: "Pause",
  play: "Play",
  up: "Up arrow",
  reset: "Reset",
};
const ICON = options(Object.fromEntries(ICONS.map((icon) => [icon, ICON_WORDS[icon]])));

const SCHEME_WORDS: Record<(typeof COLOR_SCHEMES)[number], string> = {
  auto: "Follow the theme",
  dark: "Dark",
  light: "Light",
};
const COLOR_SCHEME = options(
  Object.fromEntries(COLOR_SCHEMES.map((scheme) => [scheme, SCHEME_WORDS[scheme]])),
);

/** One field: an option's name in YAML, its control, its label and its help. */
const field = (name: string, selector: object, label: string, helper?: string): FormSchema => ({
  name,
  selector,
  label,
  ...(helper ? { helper } : {}),
});

/** Fields side by side, written straight into the config (no key of their own). */
const row = (...schema: FormSchema[]): FormSchema => ({
  type: "grid",
  name: "",
  flatten: true,
  schema,
});

/** A section that opens, written straight into the config. */
const section = (title: string, ...schema: FormSchema[]): FormSchema => ({
  type: "expandable",
  name: "",
  flatten: true,
  title,
  schema,
});

/** A section that opens and holds one option's own keys: `progress`, `offline`, `labels`. */
const group = (name: string, title: string, ...schema: FormSchema[]): FormSchema => ({
  type: "expandable",
  name,
  title,
  schema,
});

const STATS = {
  object: {
    multiple: true,
    label_field: "name",
    description_field: "entity",
    fields: {
      name: { label: "Name", required: true, selector: TEXT },
      entity: { label: "Entity", selector: ENTITY },
      attribute: { label: "Attribute to show in place of the state", selector: TEXT },
      text: { label: "Fixed text, in place of an entity", selector: TEXT },
      format: { label: "Written as", selector: FORMAT },
      unit: { label: "Unit", selector: TEXT },
      decimals: { label: "Decimals", selector: DECIMALS },
      prefix: { label: "Text before", selector: TEXT },
      suffix: { label: "Text after", selector: TEXT },
      of: { label: "Second reading, written after a /", selector: ENTITY },
      show: { label: "Only in these states", selector: STATES },
      map: { label: "Value to words (YAML)", selector: YAML },
    },
  },
};

const ALERTS = {
  object: {
    multiple: true,
    label_field: "message",
    description_field: "entity",
    fields: {
      entity: { label: "Entity", required: true, selector: ENTITY },
      attribute: { label: "Attribute to read in place of the state", selector: TEXT },
      state: { label: "Shows when the value is one of", selector: STATES },
      not: { label: "Shows when the value is none of", selector: STATES },
      above: { label: "Shows when the value is above", selector: NUMBER },
      message: { label: "Message", required: true, selector: LONG_TEXT },
      tone: { label: "Tone", selector: ALERT_TONE },
      pill: { label: "Words for the header while it shows", selector: TEXT },
      button: { label: "Its own button (YAML)", selector: YAML },
    },
  },
};

const BUTTONS = {
  object: {
    multiple: true,
    label_field: "name",
    description_field: "action",
    fields: {
      name: { label: "Name", required: true, selector: TEXT },
      icon: { label: "Icon", selector: ICON },
      action: { label: "Action, such as vacuum.start", selector: TEXT },
      target: { label: "Entity the action acts on", selector: ENTITY },
      entity: { label: "Or a button, script or scene to press", selector: PRESSABLE },
      data: { label: "Action data (YAML)", selector: YAML },
      show: { label: "Only in these states", selector: STATES },
      primary: { label: "The one filled button", selector: BOOLEAN },
      confirm: { label: "Ask before acting", selector: BOOLEAN },
      confirm_text: { label: "The question asked", selector: TEXT },
    },
  },
};

export const SCHEMA: FormSchema[] = [
  { ...field("entity", ENTITY, "Entity"), required: true },
  row(
    field("name", TEXT, "Name"),
    field("scope", TEXT, "Second part of the name", "Shown after the name: a room or a device."),
  ),
  section(
    "States",
    field(
      "states",
      YAML,
      "What each state means (YAML)",
      "One line for each state: its label and its tone (active, idle, attention, done or fail). Example: mowing: { label: Mowing, tone: active }",
    ),
  ),
  section(
    "Title and picture",
    field(
      "title",
      YAML,
      "Title (YAML)",
      "Plain text, or { entity: sensor.name } with map, format, unit, prefix or suffix.",
    ),
    field("caption", YAML, "Caption (YAML)", "As the title, or a list of parts joined with a dot."),
    field(
      "picture",
      ENTITY,
      "Picture from an entity",
      "An entity that has a picture of its own, such as an image or a camera.",
    ),
    field("image", TEXT, "Fixed picture", "The address of a picture."),
    field("image_entity", ENTITY, "Picture by state: the entity"),
    field(
      "state_image",
      YAML,
      "Picture by state: the pictures (YAML)",
      "One line for each state: the address of its picture.",
    ),
  ),
  group(
    "progress",
    "Progress bar",
    row(
      field("percent", ENTITY, "Percent done", "A reading from 0 to 100."),
      field("remaining", ENTITY, "Time left", "A length of time, in the entity's own unit."),
    ),
    row(
      field(
        "start",
        ENTITY,
        "Started at",
        "A timestamp. Without a percent, the bar runs to the end time.",
      ),
      field("end", ENTITY, "Ends at", "A timestamp."),
    ),
    row(
      field(
        "remaining_unit",
        options({ s: "Seconds", min: "Minutes", h: "Hours", d: "Days" }),
        "Unit of the time left",
        "Only when the entity does not give its unit.",
      ),
      field(
        "show",
        STATES,
        "Show the bar in these states",
        "Left empty, the bar shows in active and attention states.",
      ),
    ),
  ),
  section("Stats", field("stats", STATS, "Small figures under the bar", "Up to three.")),
  section(
    "Alerts",
    field(
      "alerts",
      ALERTS,
      "Conditions that need a look",
      "The first one that holds is shown. {state} in the message is the value in words.",
    ),
  ),
  group(
    "offline",
    "Offline",
    row(
      field("entity", ENTITY, "Entity that says the device is offline"),
      field("state", STATES, "Its state when offline"),
    ),
    field("message", TEXT, "Message", "Shown in place of the card's own sentence."),
  ),
  section("Buttons", field("buttons", BUTTONS, "Buttons")),
  group(
    "labels",
    "Words",
    row(field("done", TEXT, "After the percent"), field("left", TEXT, "After the time left")),
    row(
      field("done_at", TEXT, "Before the end time"),
      field("paused_at", TEXT, "Before the percent when paused"),
    ),
    row(field("offline", TEXT, "Offline"), field("unavailable", TEXT, "Unavailable")),
    field("offline_message", TEXT, "Sentence when offline"),
    field("unavailable_message", TEXT, "Sentence when unavailable"),
    row(
      field("confirm", TEXT, "Question before an action"),
      field("confirm_again", TEXT, "Button's words while it waits for a second press"),
    ),
  ),
  section(
    "Layout and behavior",
    field(
      "attribute",
      TEXT,
      "Attribute to read in place of the state",
      "The card is then about this attribute of the entity.",
    ),
    field(
      "color_scheme",
      COLOR_SCHEME,
      "Colors",
      "Dark and Light use the card's built-in colors in place of the theme's.",
    ),
    field(
      "tap_action",
      { ui_action: { actions: ["more-info", "none"], default_action: "more-info" } },
      "Tap behavior",
      "What a tap on the header or on a stat does.",
    ),
  ),
];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const none = (value: unknown) => value === undefined || value === null;

const cannot = (what: string): never => {
  // Home Assistant adds that the config can still be edited as YAML.
  throw new Error(`The form cannot show ${what}.`);
};

function assertConfig(config: RawConfig): void {
  for (const key of ["stats", "alerts", "buttons"] as const) {
    const list = config[key];
    if (none(list)) continue;
    if (!Array.isArray(list) || !list.every(isObject))
      cannot(`${key} that is not a list of entries`);
  }
  for (const key of ["progress", "offline", "labels"] as const) {
    if (!none(config[key]) && !isObject(config[key]))
      cannot(`${key} that is not a group of options`);
  }
  // The form picks an entity. A reading taken from an attribute is written
  // { entity, attribute }, which the entity picker cannot hold.
  const progress = isObject(config.progress) ? config.progress : {};
  for (const key of ["percent", "remaining", "start", "end"] as const) {
    if (isObject(progress[key])) cannot(`progress.${key} read from an attribute`);
  }
  for (const stat of (config.stats as Record<string, unknown>[] | undefined) ?? []) {
    if (isObject(stat.of)) cannot("a stat's second reading read from an attribute");
  }
  for (const alert of (config.alerts as Record<string, unknown>[] | undefined) ?? []) {
    if (isObject(alert.entity)) cannot("an alert whose entity is written { entity, attribute }");
  }
}

/** What Home Assistant asks the card for when it opens the card's editor. */
export function configForm(): ConfigForm {
  return {
    schema: SCHEMA,
    computeLabel: (schema) => schema.label,
    computeHelper: (schema) => schema.helper,
    assertConfig,
  };
}
