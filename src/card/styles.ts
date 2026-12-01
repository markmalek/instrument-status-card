// The card's colors and CSS, as text for its shadow root.
//
// Every color the card draws with is a --status-* variable. Each one reads, in order:
//
//   1. an --instrument-* variable: the Instrument theme sets them, and any theme (or
//      card-mod) may set one to point the card at a color of its own;
//   2. a standard Home Assistant theme variable where one fits;
//   3. else the built-in value below for the card's mode.
//
// Home Assistant decides dark or light, so the card switches its built-in values with
// a `data-mode` attribute on its host. A card with `color_scheme: dark | light` gets
// `data-forced` and keeps the built-in colors.
//
// Sizes, spacing, corners and fonts read Home Assistant's design tokens (--ha-space-*,
// --ha-font-size-*, --ha-border-radius-*, --ha-font-family-*), each with the token's
// own default behind it for a version of Home Assistant that does not have it. The
// numbers inside a drawing (the dot, the notch, the bar's height, an icon) are its
// geometry and stay as they are.

type Palette = Record<string, string>;

/** The built-in colors, used when no theme supplies one. */
export const BUILT_IN: { dark: Palette; light: Palette } = {
  dark: {
    card: "#10151f",
    inset: "#0c1119",
    raised: "#151c29",
    track: "#161e2c",
    line: "#1c2431",
    "line-2": "#263044",
    hair: "#1a2230",
    sep: "#4a5568",
    strong: "#f1f5f9",
    text: "#e6ebf2",
    soft: "#a5b0c2",
    muted: "#8b96a8",
    faint: "#7d889b",
    hi: "#aeccff",
    ac: "#4c8dff",
    "on-ac": "#0a0d14",
    idle: "#4a5a78",
    off: "#5d6a80",
    ok: "#2dd4bf",
    "ok-text": "#6ee7b7",
    warn: "#f5b453",
    "warn-text": "#f5c27a",
    "ask-line": "#3a3120",
    bad: "#f43f5e",
    "bad-text": "#fda4af",
  },
  light: {
    card: "#ffffff",
    inset: "#f4f6fa",
    raised: "#e9edf4",
    track: "#e3e8f0",
    line: "#d5dbe6",
    "line-2": "#c3cbd9",
    hair: "#e3e8f0",
    sep: "#a3adbd",
    strong: "#0b1220",
    text: "#1a2333",
    soft: "#45526a",
    muted: "#55617a",
    faint: "#5f6b82",
    hi: "#335eaa",
    ac: "#4c8dff",
    "on-ac": "#0a0d14",
    idle: "#77839a",
    off: "#9aa4b5",
    ok: "#0f766e",
    "ok-text": "#047857",
    warn: "#c2710c",
    "warn-text": "#92400e",
    "ask-line": "#e3c489",
    bad: "#be123c",
    "bad-text": "#be123c",
  },
};

const HA_TEXT = "--primary-text-color";
const HA_SOFT = "--secondary-text-color";
const HA_LINE = "--divider-color";
const HA_ACCENT = "--primary-color";
const HA_PANEL = "--secondary-background-color";

/**
 * How far a tone's color moves toward the theme's text color when it colors words.
 * A theme's status colors are picked for marks and fills; as the color of a sentence
 * they are often too faint in light mode (the default theme's warning color on its
 * card is under 2:1). Mixed with the text color they darken in light mode and
 * lighten in dark, as the built-in pairs do.
 */
const INK = 50;

/** The theme variables each color reads before its built-in value. */
export const THEMED: Record<
  string,
  { instrument: string; ha: string; soften?: number; ink?: number }
> = {
  card: { instrument: "card", ha: "--card-background-color" },
  inset: { instrument: "inset", ha: HA_PANEL },
  raised: { instrument: "raised", ha: HA_PANEL },
  track: { instrument: "track", ha: HA_LINE },
  line: { instrument: "line", ha: HA_LINE },
  "line-2": { instrument: "line-2", ha: HA_LINE },
  hair: { instrument: "hair", ha: HA_LINE },
  sep: { instrument: "sep", ha: "--disabled-text-color" },
  strong: { instrument: "strong", ha: HA_TEXT },
  text: { instrument: "text", ha: HA_TEXT },
  soft: { instrument: "soft", ha: HA_SOFT },
  muted: { instrument: "muted", ha: HA_SOFT },
  faint: { instrument: "faint", ha: HA_SOFT },
  hi: { instrument: "hi", ha: HA_ACCENT, ink: INK },
  ac: { instrument: "ac", ha: HA_ACCENT },
  // The words on a filled button: the theme's own text for its primary color. The
  // Instrument theme sets that Home Assistant variable and has no name of its own for
  // it (its `ac-ink` is the accent used as ink, not the ink on an accent).
  "on-ac": { instrument: "on-ac", ha: "--text-primary-color" },
  idle: { instrument: "idle", ha: HA_SOFT },
  off: { instrument: "off", ha: "--state-unavailable-color" },
  ok: { instrument: "live", ha: "--success-color" },
  "ok-text": { instrument: "up", ha: "--success-color", ink: INK },
  warn: { instrument: "warn", ha: "--warning-color" },
  "warn-text": { instrument: "warn-text", ha: "--warning-color", ink: INK },
  // The frame's line in a state that needs a look: the Instrument theme has a quiet
  // color of its own for it. Another theme's warning color is softened to a share of
  // itself, since at full strength around a whole card it shouts.
  "ask-line": { instrument: "ask-line", ha: "--warning-color", soften: 45 },
  bad: { instrument: "danger", ha: "--error-color" },
  "bad-text": { instrument: "down", ha: "--error-color", ink: INK },
};

const builtIn = (palette: Palette) =>
  Object.entries(palette)
    .map(([key, value]) => `  --status-${key}: ${value};`)
    .join("\n");

const themed = (palette: Palette) =>
  Object.entries(palette)
    .map(([key, value]) => {
      const { instrument, ha, soften, ink } = THEMED[key];
      const own = `var(${ha}, ${value})`;
      const other = soften
        ? `color-mix(in srgb, var(${ha}, ${palette.warn}) ${soften}%, transparent)`
        : ink
          ? `color-mix(in srgb, ${own} ${100 - ink}%, var(--primary-text-color, ${palette.strong}))`
          : own;
      return `  --status-${key}: var(--instrument-${instrument}, ${other});`;
    })
    .join("\n");

/** Home Assistant's spacing token for `steps` of 4 pixels. */
const space = (steps: number) => `var(--ha-space-${steps}, ${steps * 4}px)`;

const FONT_SIZES = { xs: 10, s: 12, m: 14, l: 16 } as const;
/** Home Assistant's font size token. */
const size = (name: keyof typeof FONT_SIZES) =>
  `var(--ha-font-size-${name}, ${FONT_SIZES[name]}px)`;

const RADII = { md: "8px", lg: "12px", pill: "9999px", circle: "50%" } as const;
/** Home Assistant's corner token. */
const radius = (name: keyof typeof RADII) => `var(--ha-border-radius-${name}, ${RADII[name]})`;

/** The width of a hairline: a border or a divider. */
const HAIRLINE = "var(--ha-border-width-sm, 1px)";

/** The least a part a finger presses may measure, each way. */
const TARGET = "44px";

const TOKENS = `
:host {
${builtIn(BUILT_IN.dark)}
  --status-mono: var(--ha-font-family-code, ui-monospace, SFMono-Regular, Menlo, monospace);
  --status-sans: var(--ha-font-family-body, system-ui, -apple-system, "Segoe UI", sans-serif);
}
:host([data-mode="light"]) {
${builtIn(BUILT_IN.light)}
}
:host(:not([data-forced])) {
${themed(BUILT_IN.dark)}
}
:host([data-mode="light"]:not([data-forced])) {
${themed(BUILT_IN.light)}
}
/* A glass theme: its card is see-through, and the element marks the host. A panel in
   the card is then a see-through wash, so what is behind the card shows through the
   panel too. A solid color there would sit on the glass as a block. */
:host([data-glass]:not([data-forced])) {
  --status-inset: var(--instrument-inset-glass, rgb(0 0 0 / 0.22));
  --status-raised: var(--instrument-raised-glass, rgb(255 255 255 / 0.06));
}
:host([data-glass][data-mode="light"]:not([data-forced])) {
  --status-inset: var(--instrument-inset-glass, rgb(0 0 0 / 0.05));
  --status-raised: var(--instrument-raised-glass, rgb(0 0 0 / 0.05));
}
/* A forced card is the built-in look: it hands ha-card the built-in frame in place of
   the theme's. The corners stay the theme's. */
:host([data-forced]) {
  --ha-card-background: var(--status-card);
  --ha-card-border-color: var(--status-line);
  --ha-card-border-width: 1px;
  --ha-card-box-shadow: none;
  --ha-card-backdrop-filter: none;
}
:host([data-forced][data-mode="light"]) {
  --ha-card-box-shadow: 0 1px 2px rgb(15 23 42 / 0.05), 0 10px 30px rgb(15 23 42 / 0.05);
}
`;

const mix = (color: string, amount: number) =>
  `color-mix(in srgb, var(${color}) ${amount}%, transparent)`;

const FOCUS = "outline: 2px solid var(--ha-color-focus, var(--status-ac)); outline-offset: 2px;";

const CARD = `
/* card */
/* Text styles inherit into a shadow root; the card sets its own, so it starts from none.
   height: 100% fills the cell a grid stretches to its row; where the parent sets no
   height it means the content's own height. */
:host { display: block; height: 100%; color-scheme: dark; text-transform: none; letter-spacing: normal; font-style: normal; line-height: normal; text-align: start; }
:host([data-mode="light"]) { color-scheme: light; }
/* The frame is Home Assistant's own ha-card: it draws the background, border, corners
   and shadow from the theme, as it does for the built-in cards. */
ha-card { display: block; position: relative; box-sizing: border-box; height: 100%; }
/* On a page that is not Home Assistant there is no ha-card element. The frame is then
   drawn here, from the variables ha-card reads and with its defaults. */
ha-card:not(:defined) { background: var(--ha-card-background, var(--status-card)); border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--status-line)); border-radius: var(--ha-card-border-radius, ${radius("lg")}); box-shadow: var(--ha-card-box-shadow, none); -webkit-backdrop-filter: var(--ha-card-backdrop-filter, none); backdrop-filter: var(--ha-card-backdrop-filter, none); }
/* A state that needs a look colors the frame's line, through the variable ha-card reads. */
ha-card[data-tone="attention"] { --ha-card-border-color: var(--status-ask-line); }
/* The mount is the size container: a container's own rules cannot depend on its width. */
.sc-mount { height: 100%; container: sc / inline-size; }

.sc { box-sizing: border-box; height: 100%; min-width: 0; display: flex; flex-direction: column; gap: ${space(3)}; padding: ${space(5)} ${space(6)} ${space(4)}; color: var(--status-text); font-family: var(--status-mono); font-variant-numeric: tabular-nums; }
.sc *, .sc *::before, .sc *::after { box-sizing: border-box; }

/* A tone is a color for marks; words in that tone take the more readable text color. */
[data-tone="active"] { --sc-tone: var(--status-ac); --sc-word: var(--status-hi); }
[data-tone="idle"] { --sc-tone: var(--status-idle); --sc-word: var(--status-muted); }
[data-tone="attention"] { --sc-tone: var(--status-warn); --sc-word: var(--status-warn-text); }
[data-tone="done"] { --sc-tone: var(--status-ok); --sc-word: var(--status-ok-text); }
[data-tone="fail"] { --sc-tone: var(--status-bad); --sc-word: var(--status-bad-text); }
/* No reading: gray, since a device that is switched off has not failed. */
[data-tone="off"] { --sc-tone: var(--status-off); --sc-word: var(--status-muted); }

/* The lit notch on the frame's top edge, over the frame's own line. */
.sc-notch { position: absolute; top: calc(var(--ha-card-border-width, 1px) * -1); inset-inline-start: ${space(6)}; width: 32px; height: 2px; border-radius: 2px; background: var(--sc-tone); }

/* A part that opens its entity. It reaches a little past its words, so a finger has
   more to hit and the keyboard's outline has room; the margins take that back out of
   the layout. The outline shows for the keyboard only. */
[data-entity] { cursor: pointer; border-radius: ${radius("md")}; -webkit-tap-highlight-color: transparent; }
.sc-main[data-entity] { margin: calc(${space(2)} * -1); padding: ${space(2)}; }
.sc-stat[data-entity] { margin: calc(${space(1)} * -1.5); padding: calc(${space(1)} * 1.5); }
[data-entity]:focus-visible { ${FOCUS} }
[data-entity]:active { opacity: 0.7; }

/* header and title */
.sc-main { display: flex; flex-direction: column; justify-content: center; gap: ${space(3)}; min-width: 0; }
.sc-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: ${space(2)}; min-width: 0; }
.sc-name { flex: 0 1 auto; display: flex; align-items: center; gap: ${space(2)}; min-width: 0; max-width: 100%; }
.sc-dot { flex: none; width: 7px; height: 7px; border-radius: ${radius("circle")}; background: var(--sc-tone); box-shadow: 0 0 0 3px ${mix("--sc-tone", 18)}; }
.sc-label { flex: 0 1 auto; min-width: 0; font-size: ${size("s")}; letter-spacing: 0.14em; text-transform: uppercase; color: var(--status-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sc-sep { flex: none; font-size: ${size("s")}; color: var(--status-sep); }
/* A name longer than the card gives way from its second part first. */
.sc-scope { flex: 0 1000 auto; min-width: 0; font-family: var(--status-sans); font-size: ${size("m")}; color: var(--status-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sc-pill { flex: none; padding: ${space(1)} ${space(2)}; border-radius: ${radius("pill")}; background: ${mix("--sc-tone", 16)}; color: var(--sc-word); font-size: ${size("s")}; line-height: 1.3; letter-spacing: 0.04em; white-space: nowrap; }
.sc-pill[data-tone="idle"], .sc-pill[data-tone="off"] { background: var(--status-raised); }

/* title, with a picture beside it */
.sc-media { display: flex; align-items: center; gap: ${space(3)}; min-width: 0; }
.sc-pic { flex: none; width: 84px; height: 84px; border-radius: ${radius("md")}; overflow: hidden; background: var(--status-inset); }
.sc-pic img { display: block; width: 100%; height: 100%; object-fit: cover; }
.sc-words { display: flex; flex-direction: column; gap: ${space(1)}; min-width: 0; }
.sc-title { font-family: var(--status-sans); font-size: ${size("l")}; line-height: 1.3; font-weight: 600; color: var(--status-strong); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.sc-caption { font-family: var(--status-sans); font-size: ${size("s")}; line-height: 1.5; color: var(--status-soft); overflow-wrap: anywhere; }

/* progress */
.sc-progress { display: flex; flex-direction: column; gap: ${space(2)}; }
.sc-track { height: 8px; border-radius: ${radius("pill")}; background: var(--status-track); overflow: hidden; }
.sc-fill { height: 100%; border-radius: ${radius("pill")}; background: var(--status-ac); transition: width 0.6s ease; }
.sc-fill[data-paused] { background: var(--status-warn); }
.sc-meta { display: flex; justify-content: space-between; gap: ${space(1)} ${space(3)}; flex-wrap: wrap; font-size: ${size("s")}; letter-spacing: 0.08em; text-transform: uppercase; color: var(--status-faint); }

/* stats */
.sc-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: ${space(3)}; padding-top: ${space(3)}; border-top: ${HAIRLINE} dashed var(--status-line-2); }
.sc-stat { display: flex; flex-direction: column; justify-content: center; gap: ${space(1)}; min-width: 0; }
.sc-stat-name { font-size: ${size("xs")}; letter-spacing: 0.12em; text-transform: uppercase; color: var(--status-muted); overflow-wrap: anywhere; }
.sc-stat-value { font-size: ${size("m")}; color: var(--status-strong); overflow-wrap: anywhere; }

/* alert, and the one sentence of a device with no reading */
.sc-alert { display: flex; flex-direction: column; align-items: flex-start; gap: ${space(3)}; padding: ${space(3)} ${space(4)}; border-radius: ${radius("md")}; background: var(--status-inset); }
.sc-alert-text, .sc-offline { margin: 0; font-family: var(--status-sans); font-size: ${size("m")}; line-height: 1.45; }
.sc-alert-text { color: var(--sc-word); }
.sc-offline { color: var(--status-soft); }

/* buttons */
.sc-buttons { display: flex; flex-wrap: wrap; gap: ${space(2)}; padding-top: ${space(3)}; border-top: ${HAIRLINE} solid var(--status-hair); }
.sc-btn { min-height: ${TARGET}; min-width: ${TARGET}; padding: 0 ${space(4)}; border-radius: ${radius("md")}; border: ${HAIRLINE} solid var(--status-line-2); background: var(--status-raised); color: var(--status-text); font-family: var(--status-mono); font-size: ${size("s")}; letter-spacing: 0.1em; text-transform: uppercase; display: inline-flex; align-items: center; justify-content: center; gap: ${space(2)}; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: border-color 0.15s, background 0.15s, opacity 0.15s; }
.sc-btn:focus-visible { ${FOCUS} }
.sc-btn:active { opacity: 0.7; }
.sc-btn[data-primary] { background: var(--status-ac); border-color: var(--status-ac); color: var(--status-on-ac); font-weight: 600; }
/* Waiting for the second press that confirms it. */
.sc-btn[data-armed] { background: ${mix("--status-warn", 16)}; border-color: var(--status-warn); color: var(--status-warn-text); }
/* Its action is on its way. */
.sc-btn[aria-disabled="true"] { opacity: 0.6; cursor: progress; }
.sc-btn svg { flex: none; }
/* A pointer that can hover gets a lighter line as it arrives. A finger and the keyboard
   get the pressed and focused states above, so nothing here rests on hover alone. */
@media (hover: hover) {
  .sc-btn:hover { border-color: var(--status-muted); }
}

/* Under a finger, a part that opens its entity is tall enough to hit. */
@media (pointer: coarse) {
  [data-entity] { min-height: ${TARGET}; }
}
/* The reader asked for less motion: the bar and the buttons change at once. */
@media (prefers-reduced-motion: reduce) {
  .sc-fill, .sc-btn { transition: none; }
}

/* a narrow card */
@container sc (max-width: 300px) {
  .sc { padding: ${space(4)} ${space(4)} ${space(3)}; }
  .sc-notch { inset-inline-start: ${space(4)}; }
  .sc-pic { width: 64px; height: 64px; }
  .sc-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  /* The name and the state stay on one line where they can: a short name such as
     "1 · UDM PRO" with "Online" beside it needs a few pixels more than 12 pixels give. */
  .sc-label, .sc-sep { font-size: ${size("xs")}; }
}
`;

/** Everything the card's shadow root needs: the color variables, then the card's rules. */
export const STYLES = `${TOKENS}${CARD}`;
