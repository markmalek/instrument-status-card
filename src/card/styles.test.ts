import assert from "node:assert/strict";
import { test } from "node:test";
import { BUILT_IN, STYLES, THEMED } from "./styles";

const rules = STYLES.split("/* card */")[1];

/** The first rule for a selector, braces and all. */
function rule(selector: string, from = STYLES): string {
  // At the start of a line, so `.sc` is not found inside `.sc-alert, .sc`.
  const at = from.indexOf(`\n${selector} {`);
  return at === -1 ? "" : from.slice(at + 1, from.indexOf("}", at) + 1);
}

test("every color is a --status variable that reads the theme first", () => {
  assert.match(STYLES, /:host \{[^}]*--status-card: #10151f;/);
  assert.match(STYLES, /:host\(\[data-mode="light"\]\) \{[^}]*--status-card: #ffffff;/);
  assert.match(
    STYLES,
    /--status-card: var\(--instrument-card, var\(--card-background-color, #10151f\)\);/,
  );
  assert.match(STYLES, /--status-ok: var\(--instrument-live, var\(--success-color, #2dd4bf\)\);/);
  assert.match(STYLES, /--status-bad: var\(--instrument-danger, var\(--error-color, #f43f5e\)\);/);
});

test("a tone's color for words is mixed toward the theme's text color", () => {
  // A theme's status colors are made for marks. As a sentence's color the default
  // theme's orange is under 2:1 on its light card; mixed with the text color it
  // darkens in light mode and lightens in dark.
  assert.match(
    STYLES,
    /--status-warn-text: var\(--instrument-warn-text, color-mix\(in srgb, var\(--warning-color, #f5c27a\) 50%, var\(--primary-text-color, #f1f5f9\)\)\);/,
  );
  assert.match(
    STYLES,
    /--status-warn-text: var\(--instrument-warn-text, color-mix\(in srgb, var\(--warning-color, #92400e\) 50%, var\(--primary-text-color, #0b1220\)\)\);/,
  );
  for (const key of ["hi", "ok-text", "warn-text", "bad-text"]) assert.equal(THEMED[key].ink, 50);
  // The marks keep the theme's own color, and so does the Instrument theme's word color.
  for (const key of ["ac", "ok", "warn", "bad"]) assert.equal(THEMED[key].ink, undefined);
});

test("no color is left without a Home Assistant variable behind it", () => {
  // Under a theme that is not Instrument, a color with nothing to read would be the
  // built-in one whatever the theme.
  assert.deepEqual(Object.keys(THEMED).sort(), Object.keys(BUILT_IN.dark).sort());
  for (const [key, { ha }] of Object.entries(THEMED)) {
    assert.match(ha, /^--[a-z0-9-]+$/, `--status-${key} reads a theme variable`);
  }
  assert.match(
    STYLES,
    /--status-sep: var\(--instrument-sep, var\(--disabled-text-color, #4a5568\)\);/,
  );
  assert.match(
    STYLES,
    /--status-off: var\(--instrument-off, var\(--state-unavailable-color, #5d6a80\)\);/,
  );
  // The words on a filled button are the theme's own text for its primary color.
  assert.match(
    STYLES,
    /--status-on-ac: var\(--instrument-on-ac, var\(--text-primary-color, #0a0d14\)\);/,
  );
});

test("the panels follow another theme's second surface", () => {
  // Under a theme that is not Instrument, a built-in near-black panel on that theme's
  // card would look like a hole.
  assert.match(
    STYLES,
    /--status-inset: var\(--instrument-inset, var\(--secondary-background-color, #0c1119\)\);/,
  );
  assert.match(
    STYLES,
    /--status-raised: var\(--instrument-raised, var\(--secondary-background-color, #151c29\)\);/,
  );
});

test("every color the card defines is one it draws with", () => {
  for (const key of Object.keys(BUILT_IN.dark)) {
    assert.ok(rules.includes(`var(--status-${key})`), `--status-${key} is used`);
  }
});

test("the card's own rules use no raw color", () => {
  assert.ok(rules, "the card rules follow a /* card */ marker");
  assert.equal(/#[0-9a-f]{3,8}\b/i.test(rules), false);
  assert.equal(/\brgba?\(|\bhsla?\(/.test(rules), false);
});

test("dark and light define the same keys", () => {
  assert.deepEqual(Object.keys(BUILT_IN.dark).sort(), Object.keys(BUILT_IN.light).sort());
});

test("a tone sets a color for marks and one for words, and a forced card ignores the theme", () => {
  assert.equal(
    rule('[data-tone="attention"]', rules),
    '[data-tone="attention"] { --sc-tone: var(--status-warn); --sc-word: var(--status-warn-text); }',
  );
  for (const tone of ["active", "idle", "attention", "done", "fail", "off"]) {
    assert.match(rule(`[data-tone="${tone}"]`, rules), /--sc-tone: [^;]+; --sc-word: [^;]+;/);
  }
  assert.match(STYLES, /:host\(:not\(\[data-forced\]\)\)/);
});

test("a device with no reading is gray, not red", () => {
  assert.equal(
    rule('[data-tone="off"]', rules),
    '[data-tone="off"] { --sc-tone: var(--status-off); --sc-word: var(--status-muted); }',
  );
  assert.match(
    rules,
    /\.sc-pill\[data-tone="idle"\], \.sc-pill\[data-tone="off"\] \{ background: var\(--status-raised\); \}/,
  );
  assert.match(rule(".sc-offline", rules), /color: var\(--status-soft\);/);
});

test("the frame is Home Assistant's ha-card, and the card paints none of its own", () => {
  const inner = rule(".sc", rules);
  for (const property of ["background", "border", "border-radius", "box-shadow"]) {
    assert.equal(new RegExp(`[ ;]${property}:`).test(inner), false, `.sc sets no ${property}`);
  }
  assert.match(rule("ha-card", rules), /height: 100%;/);
});

test("on a page without ha-card the frame is drawn from the variables ha-card reads", () => {
  const bare = rule("ha-card:not(:defined)", rules);
  for (const line of [
    "background: var(--ha-card-background, var(--status-card));",
    "border: var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--status-line));",
    "border-radius: var(--ha-card-border-radius, var(--ha-border-radius-lg, 12px));",
    "box-shadow: var(--ha-card-box-shadow, none);",
    "backdrop-filter: var(--ha-card-backdrop-filter, none);",
  ]) {
    assert.ok(bare.includes(line), line);
  }
});

test("a state that needs a look colors the frame's line, and the notch sits on that line", () => {
  // Through the variable ha-card reads, so the frame stays ha-card's own.
  assert.equal(
    rule('ha-card[data-tone="attention"]', rules),
    'ha-card[data-tone="attention"] { --ha-card-border-color: var(--status-ask-line); }',
  );
  const notch = rule(".sc-notch", rules);
  // Over the frame's line, however wide the theme draws it.
  assert.match(notch, /position: absolute; top: calc\(var\(--ha-card-border-width, 1px\) \* -1\);/);
  assert.match(notch, /background: var\(--sc-tone\);/);
});

test("another theme's warning color is softened for the frame's line", () => {
  // At full strength around a whole card it shouts. The Instrument theme's own quiet
  // color, and the built-in one of a forced card, are used as they are.
  assert.match(
    STYLES,
    /--status-ask-line: var\(--instrument-ask-line, color-mix\(in srgb, var\(--warning-color, #f5b453\) 45%, transparent\)\);/,
  );
  assert.match(STYLES, /:host \{[^}]*--status-ask-line: #3a3120;/);
});

test("a forced card hands ha-card the built-in frame, and light mode its shadow", () => {
  const forced = rule(":host([data-forced])");
  for (const line of [
    "--ha-card-background: var(--status-card);",
    "--ha-card-border-color: var(--status-line);",
    "--ha-card-border-width: 1px;",
    "--ha-card-box-shadow: none;",
    "--ha-card-backdrop-filter: none;",
  ]) {
    assert.ok(forced.includes(line), line);
  }
  assert.match(
    STYLES,
    /:host\(\[data-forced\]\[data-mode="light"\]\) \{[^}]*--ha-card-box-shadow: 0 1px 2px/,
  );
  // A card that follows the theme sets none of ha-card's variables.
  assert.equal(rule(":host(:not([data-forced]))").includes("--ha-card-"), false);
});

test("under a glass theme the panels are a see-through wash", () => {
  // A solid panel on a glass card is a dark block: what is behind the card must show
  // through the panel too. The element marks the host when the theme's card is glass.
  const dark = rule(":host([data-glass]:not([data-forced]))");
  const light = rule(':host([data-glass][data-mode="light"]:not([data-forced]))');
  // A theme may set the wash itself; the built-in one is behind it.
  for (const block of [dark, light]) {
    assert.match(block, /--status-inset: var\(--instrument-inset-glass, rgb\(0 0 0 \/ 0\.\d+\)\);/);
    assert.match(
      block,
      /--status-raised: var\(--instrument-raised-glass, rgb\([\d ]+ \/ 0\.\d+\)\);/,
    );
  }
  // The glass rules come after the theme's, or the theme's solid color would win.
  const themed = STYLES.indexOf("--status-inset: var(--instrument-inset,");
  assert.ok(themed !== -1 && STYLES.indexOf(dark) > themed);
  assert.ok(STYLES.indexOf(light) > STYLES.indexOf(dark));
});

test("the card fills the cell a layout gives it", () => {
  // A grid stretches the cell to the row's height. Every box from the element down to
  // the card must pass that height on, or cards in one row end at different heights.
  assert.match(rule(":host", rules), /display: block; height: 100%;/);
  assert.match(rule(".sc-mount", rules), /height: 100%;/);
  assert.match(rule(".sc", rules), /height: 100%;[^}]*flex-direction: column;/);
});

test("sizes, spacing, corners and fonts read Home Assistant's tokens", () => {
  // Each token carries its own default, for a Home Assistant that does not have it.
  assert.match(rule(".sc", rules), /gap: var\(--ha-space-3, 12px\);/);
  // A print's name is often long: at 16 pixels two lines hold about 60 characters on a
  // card half a section wide, which 20 pixels cut short.
  assert.match(rule(".sc-title", rules), /font-size: var\(--ha-font-size-l, 16px\);/);
  assert.match(rule(".sc-alert", rules), /border-radius: var\(--ha-border-radius-md, 8px\);/);
  assert.match(rule(".sc-stats", rules), /border-top: var\(--ha-border-width-sm, 1px\) dashed/);
  assert.match(STYLES, /--status-mono: var\(--ha-font-family-code, /);
  assert.match(STYLES, /--status-sans: var\(--ha-font-family-body, /);
  // No font size is a bare value, and no font is named in a rule.
  assert.equal(/font-size: [\d.]+(px|rem|em)/.test(rules), false);
  assert.equal(/font-family: (?!var\(--status-(mono|sans)\))/.test(rules), false);
});

test("the card reads right to left as well as left to right", () => {
  // Logical properties follow the reader's direction; left and right do not.
  assert.equal(
    /(^|[ ;{])(left|right|margin-left|margin-right|padding-left|padding-right): /.test(rules),
    false,
  );
  assert.equal(/text-align: (left|right)/.test(rules), false);
  assert.match(rule(".sc-notch", rules), /inset-inline-start: /);
});

test("a part that opens its entity can be reached by key and by finger", () => {
  assert.match(rule("[data-entity]", rules), /cursor: pointer;/);
  assert.match(
    rule("[data-entity]:focus-visible", rules),
    /outline: 2px solid var\(--ha-color-focus, var\(--status-ac\)\);/,
  );
  assert.match(rule("[data-entity]:active", rules), /opacity: 0\.7;/);
  assert.match(
    rules,
    /@media \(pointer: coarse\) \{\s*\[data-entity\] \{ min-height: 44px; \}\s*\}/,
  );
});

test("a button is 44 pixels each way, for every pointer", () => {
  const button = rule(".sc-btn", rules);
  assert.match(button, /min-height: 44px; min-width: 44px;/);
  // Outside any media query: a mouse gets the same size a finger does.
  const before = rules.slice(0, rules.indexOf(".sc-btn {"));
  assert.equal(before.lastIndexOf("@media") > before.lastIndexOf("\n}\n"), false);
});

test("hover is never alone: each part with a hover state has a pressed and a focused one", () => {
  const hovers = [...rules.matchAll(/([^\s{},][^{},]*):hover\b[^{]*\{/g)].map((match) =>
    match[1].trim(),
  );
  assert.deepEqual(hovers, [".sc-btn"]);
  for (const selector of hovers) {
    assert.ok(rules.includes(`${selector}:active {`), `${selector} has a pressed state`);
    assert.ok(rules.includes(`${selector}:focus-visible {`), `${selector} has a focus ring`);
  }
  // A hover rule applies only where a pointer can hover, so it does not stick on a
  // touch screen after a tap.
  const outside = rules.replace(/@media \(hover: hover\) \{[\s\S]*?\n\}/g, "");
  assert.equal(outside.includes(":hover"), false);
  // And it only decorates: it shows and hides nothing.
  const inside = rules.match(/@media \(hover: hover\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.equal(/display|visibility|opacity|content/.test(inside), false);
});

test("a button says what state it is in without color alone", () => {
  assert.match(rule(".sc-btn:focus-visible", rules), /outline: 2px solid var\(--ha-color-focus,/);
  assert.match(rule('.sc-btn[aria-disabled="true"]', rules), /opacity: 0\.6; cursor: progress;/);
  assert.match(
    rule(".sc-btn[data-armed]", rules),
    /border-color: var\(--status-warn\); color: var\(--status-warn-text\);/,
  );
  assert.match(
    rule(".sc-btn[data-primary]", rules),
    /background: var\(--status-ac\);[^}]*color: var\(--status-on-ac\);/,
  );
});

test("a reader who asked for less motion gets none", () => {
  assert.match(
    rules,
    /@media \(prefers-reduced-motion: reduce\) \{\s*\.sc-fill, \.sc-btn \{ transition: none; \}\s*\}/,
  );
});

test("a state too long for the header's line moves under the name", () => {
  // The name's parts stay together; the state wraps before any word is cut short.
  const head = rule(".sc-head", rules);
  assert.match(head, /flex-wrap: wrap;[^}]*justify-content: space-between;/);
  assert.match(rule(".sc-name", rules), /min-width: 0; max-width: 100%;/);
  assert.match(rule(".sc-pill", rules), /flex: none;/);
});

test("a narrow card tightens up", () => {
  const narrow = rules.match(/@container sc \(max-width: 300px\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(narrow, /\.sc-stats \{ grid-template-columns: repeat\(2, /);
  // The title keeps its size: it is already the size the narrow card had.
  assert.equal(narrow.includes(".sc-title"), false);
  // The name is smaller, so a short name keeps its state beside it.
  assert.match(narrow, /\.sc-label, \.sc-sep \{ font-size: var\(--ha-font-size-xs, 10px\); \}/);
  // A wide card keeps the larger name.
  assert.match(rule(".sc-label", rules), /font-size: var\(--ha-font-size-s, 12px\);/);
  assert.match(rule(".sc-mount", rules), /container: sc \/ inline-size;/);
});
