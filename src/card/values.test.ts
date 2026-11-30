import assert from "node:assert/strict";
import { test } from "node:test";
import {
  esc,
  formatClock,
  formatDuration,
  formatNumber,
  humanize,
  numberOf,
  partText,
  rawValue,
  secondsOf,
  timeOf,
  unitOf,
  words,
} from "./values";

const states = {
  "sensor.job": { state: "Hinge_bracket_v2_plate_2" },
  "sensor.weight": { state: "48.84", attributes: { unit_of_measurement: "g" } },
  "sensor.left": { state: "0.8", attributes: { unit_of_measurement: "h" } },
  "sensor.mode": { state: "lawn" },
  "sensor.gone": { state: "unavailable" },
  "sensor.run": {
    state: "368",
    attributes: { started_at: "2026-03-14T09:05:36", ends_at: "1970-01-01T02:00:00" },
  },
};

test("rawValue reads a state or an attribute, and no reading is null", () => {
  assert.equal(rawValue(states, { entity: "sensor.mode" }), "lawn");
  assert.equal(
    rawValue(states, { entity: "sensor.run", attribute: "started_at" }),
    "2026-03-14T09:05:36",
  );
  assert.equal(rawValue(states, { entity: "sensor.gone" }), null);
  assert.equal(rawValue(states, { entity: "sensor.missing" }), null);
  assert.equal(rawValue(states, { entity: "sensor.run", attribute: "nope" }), null);
});

test("a value that is not a number is no number", () => {
  assert.equal(numberOf("12.5"), 12.5);
  assert.equal(numberOf("lawn"), null);
  assert.equal(numberOf(""), null);
  assert.equal(numberOf(null), null);
});

test("lengths of time read their unit and are written to the minute", () => {
  assert.equal(secondsOf(2, "h"), 7200);
  assert.equal(secondsOf(120, "min"), 7200);
  assert.equal(secondsOf(368, "s"), 368);
  // No unit, or one the card does not know, is seconds.
  assert.equal(secondsOf(368, undefined), 368);
  assert.equal(secondsOf(368, "fortnights"), 368);
  assert.equal(formatDuration(368), "6m");
  assert.equal(formatDuration(4320), "1h 12m");
  assert.equal(formatDuration(7200), "2h");
  assert.equal(formatDuration(-5), "0m");
});

test("an entity's unit is its own, when it has one", () => {
  assert.equal(unitOf(states, "sensor.weight"), "g");
  assert.equal(unitOf(states, "sensor.mode"), undefined);
  assert.equal(unitOf(states, "sensor.missing"), undefined);
});

test("a time before 2000 is a placeholder, not a time", () => {
  assert.equal(timeOf("1970-01-01T02:00:00"), null);
  assert.equal(timeOf("not a time"), null);
  assert.equal(timeOf(null), null);
  const date = timeOf("2026-03-14T16:05:36");
  assert.ok(date);
  assert.equal(formatClock(date, "en-US"), "4:05 PM");
});

test("a language the browser does not know falls back to the browser's own", () => {
  const date = new Date("2026-03-14T16:05:36");
  assert.equal(formatClock(date, "not a language"), formatClock(date));
  assert.equal(formatNumber(1234.5, 1, "not a language"), formatNumber(1234.5, 1));
  assert.equal(formatNumber(48.84, undefined, "en-US"), "48.8");
  assert.equal(formatNumber(48, 2, "en-US"), "48.00");
});

test("humanize and words", () => {
  assert.equal(humanize("blades_worn"), "Blades worn");
  assert.equal(humanize("LOW_BATTERY_RETURN"), "Low battery return");
  assert.equal(humanize("Already a sentence."), "Already a sentence.");
  assert.equal(humanize("71"), "71");
  assert.equal(words("Hinge_bracket_v2_plate_2"), "Hinge bracket v2 plate 2");
});

test("partText writes a part the way it asks", () => {
  const main = "printing";
  assert.equal(partText({ text: "Plate 2" }, states, main), "Plate 2");
  assert.equal(
    partText({ entity: "sensor.job", format: "words" }, states, main),
    "Hinge bracket v2 plate 2",
  );
  assert.equal(partText({ entity: "sensor.weight", decimals: 1 }, states, main, "en-US"), "48.8 g");
  assert.equal(
    partText({ entity: "sensor.weight", unit: "grams", format: "number" }, states, main, "en-US"),
    "48.8 grams",
  );
  assert.equal(partText({ entity: "sensor.left", format: "duration" }, states, main), "48m");
  assert.equal(
    partText({ entity: "sensor.mode", map: { lawn: "Whole lawn" } }, states, main),
    "Whole lawn",
  );
  assert.equal(
    partText(
      { entity: "sensor.run", attribute: "started_at", format: "time" },
      states,
      main,
      "en-US",
    ),
    "9:05 AM",
  );
  assert.equal(partText({ entity: "sensor.mode", prefix: "Mode " }, states, main), "Mode lawn");
  assert.equal(partText({ text: "Only then", show: ["printing"] }, states, main), "Only then");
});

test("a part with nothing to say is empty, prefix and all", () => {
  const main = "printing";
  assert.equal(partText({ entity: "sensor.gone", prefix: "x" }, states, main), "");
  assert.equal(partText({ text: "Only idle", show: ["idle"] }, states, main), "");
  // A value that is not what the format reads: no time, no length of time.
  assert.equal(
    partText({ entity: "sensor.mode", format: "time", prefix: "at " }, states, main),
    "",
  );
  assert.equal(partText({ entity: "sensor.mode", format: "duration" }, states, main), "");
  assert.equal(partText({}, states, main), "");
});

test("esc makes text safe for HTML", () => {
  assert.equal(esc(`<b a="1">'&'</b>`), "&lt;b a=&quot;1&quot;&gt;&#39;&amp;&#39;&lt;/b&gt;");
});
