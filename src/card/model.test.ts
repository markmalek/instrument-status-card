import assert from "node:assert/strict";
import { test } from "node:test";
import { parseConfig } from "./config";
import {
  actionFor,
  buildModel,
  buttonFor,
  MAX_BROKEN,
  pictureFor,
  rememberBroken,
  shownPicture,
} from "./model";
import type { States } from "./values";

// A robot mower, set up the way the README's first example is.
const mower = parseConfig({
  entity: "lawn_mower.clover",
  name: "Clover",
  scope: "Garden",
  states: {
    mowing: { label: "Mowing", tone: "active" },
    docked: { label: "Idle", title: "Ready on its base" },
    error: { label: "Error", tone: "fail" },
  },
  title: { entity: "sensor.clover_mode", map: { lawn: "Whole lawn", edge: "Edge cut" } },
  progress: {
    remaining: "sensor.clover_time_left",
    start: { entity: "sensor.clover_time_left", attribute: "started_at" },
    end: { entity: "sensor.clover_time_left", attribute: "ends_at" },
  },
  stats: [
    {
      name: "Started",
      entity: "sensor.clover_time_left",
      attribute: "started_at",
      format: "time",
      show: ["mowing"],
    },
    { name: "Runs", entity: "sensor.clover_runs" },
  ],
  alerts: [
    {
      entity: "sensor.clover_blades",
      state: "worn",
      message: "Clover's blades are worn. Change them, then reset the blade timer.",
      pill: "Blades worn",
      button: { name: "Reset timer", entity: "button.clover_reset_blade_timer" },
    },
    { entity: "sensor.clover_error", not: ["0"], message: "Mower error {state}", tone: "fail" },
  ],
  offline: {
    entity: "binary_sensor.clover_base_connection",
    state: "off",
    message: "Clover's base isn't on the network.",
  },
  buttons: [
    { name: "Stop", icon: "stop", action: "lawn_mower.pause", show: ["mowing"], confirm: true },
    { name: "Dock", icon: "up", action: "lawn_mower.dock" },
    {
      name: "Start",
      icon: "play",
      action: "lawn_mower.start_mowing",
      show: ["docked"],
      primary: true,
    },
  ],
});

const mowing = (over: Partial<States> = {}): States => ({
  "lawn_mower.clover": { state: "mowing", attributes: { friendly_name: "Clover" } },
  "sensor.clover_mode": { state: "lawn" },
  "sensor.clover_time_left": {
    state: "368",
    attributes: {
      unit_of_measurement: "s",
      started_at: "2026-03-14T09:05:36",
      ends_at: "2026-03-14T11:05:36",
    },
  },
  "sensor.clover_runs": { state: "212" },
  "sensor.clover_blades": { state: "ok" },
  "sensor.clover_error": { state: "0" },
  "binary_sensor.clover_base_connection": { state: "on" },
  ...over,
});

const at = new Date("2026-03-14T10:59:28");

test("a mower at work: its mode, time left, the end and its stop and dock buttons", () => {
  const model = buildModel(mower, mowing(), at, "en-US");
  assert.equal(model.tone, "active");
  assert.deepEqual(model.pill, { text: "Mowing", tone: "active" });
  assert.equal(model.title, "Whole lawn");
  assert.equal(model.progress?.pct, 95);
  assert.equal(model.progress?.left, "95% done");
  assert.equal(model.progress?.right, "6m left · done 11:05 AM");
  assert.deepEqual(model.stats, [
    { name: "Started", value: "9:05 AM", entity: "sensor.clover_time_left" },
    { name: "Runs", value: "212", entity: "sensor.clover_runs" },
  ]);
  assert.deepEqual(
    model.buttons.map((b) => b.id),
    ["b0", "b1"],
  );
  assert.equal(model.alert, null);
});

test("a docked mower rests: its own title, no bar, Start and Dock", () => {
  const model = buildModel(
    mower,
    mowing({
      "lawn_mower.clover": { state: "docked" },
      "sensor.clover_time_left": {
        state: "0",
        attributes: { started_at: "1970-01-01T00:00:00", ends_at: "1970-01-01T02:00:00" },
      },
    }),
    at,
    "en-US",
  );
  assert.equal(model.tone, "idle");
  assert.equal(model.title, "Ready on its base");
  assert.equal(model.progress, null);
  assert.deepEqual(
    model.stats.map((s) => s.name),
    ["Runs"],
  );
  assert.deepEqual(
    model.buttons.map((b) => [b.name, b.primary]),
    [
      ["Dock", false],
      ["Start", true],
    ],
  );
});

test("worn blades take over the header and bring their own button", () => {
  const states = mowing({ "sensor.clover_blades": { state: "worn" } });
  const model = buildModel(mower, states, at, "en-US");
  assert.equal(model.tone, "attention");
  assert.deepEqual(model.pill, { text: "Blades worn", tone: "attention" });
  assert.equal(
    model.alert?.text,
    "Clover's blades are worn. Change them, then reset the blade timer.",
  );
  assert.equal(model.alert?.button?.id, "a0");
  assert.equal(buttonFor(mower, "a0")?.entity, "button.clover_reset_blade_timer");
});

test("a tap runs the alert button that was drawn, though another alert took over", () => {
  const twoAlerts = parseConfig({
    entity: "lawn_mower.clover",
    alerts: [
      {
        entity: "sensor.clover_blades",
        state: "worn",
        message: "Blades worn",
        button: { name: "Reset timer", entity: "button.reset_timer" },
      },
      {
        entity: "sensor.clover_error",
        not: ["0"],
        message: "Mower error",
        button: { name: "Clear error", entity: "button.clear_error" },
      },
    ],
  });
  // Drawn while only the error shows: its button is the second alert's.
  const drawn = buildModel(twoAlerts, mowing({ "sensor.clover_error": { state: "71" } }), at);
  assert.equal(drawn.alert?.button?.id, "a1");
  // The blades wear out before the tap and now head the list; the tap still clears the error.
  assert.equal(buttonFor(twoAlerts, "a1")?.entity, "button.clear_error");
  assert.equal(buttonFor(twoAlerts, "a0")?.entity, "button.reset_timer");
});

test("buttonFor names buttons by list and place, and nothing else", () => {
  assert.equal(buttonFor(mower, "b1")?.name, "Dock");
  assert.equal(buttonFor(mower, "b9"), null);
  assert.equal(buttonFor(mower, "a5"), null);
  assert.equal(buttonFor(mower, "a1"), null, "the second alert has no button");
  assert.equal(buttonFor(mower, "alert"), null);
  assert.equal(buttonFor(mower, "b"), null);
});

test("an error code shows in its own words, and a reading above a limit is an alert", () => {
  const model = buildModel(mower, mowing({ "sensor.clover_error": { state: "71" } }), at);
  assert.equal(model.alert?.text, "Mower error 71");
  assert.equal(model.tone, "fail");
  // No pill of its own: the header keeps the state's word.
  assert.equal(model.pill.text, "Mowing");

  const hot = parseConfig({
    entity: "lawn_mower.clover",
    alerts: [{ entity: "sensor.clover_motor", above: 70, message: "Motor hot" }],
  });
  const reading = (value: string) =>
    buildModel(hot, mowing({ "sensor.clover_motor": { state: value } }), at).alert;
  assert.equal(reading("71")?.text, "Motor hot");
  assert.equal(reading("70"), null);
  assert.equal(reading("unavailable"), null);
});

test("offline is gray, and shows one sentence in place of everything else", () => {
  const off = buildModel(
    mower,
    mowing({ "binary_sensor.clover_base_connection": { state: "off" } }),
    at,
  );
  assert.equal(off.offline, "Clover's base isn't on the network.");
  // Gray, not red: a device that is switched off has not failed.
  assert.equal(off.tone, "off");
  assert.deepEqual(off.pill, { text: "Offline", tone: "off" });
  assert.deepEqual(off.buttons, []);
  assert.equal(off.progress, null);
  assert.equal(off.alert, null);
  // What the mower last said is stale: no "Whole lawn" while it is offline.
  assert.equal(off.title, "");
  assert.deepEqual(off.stats, []);
  assert.equal(off.picture, null);
});

test("an entity with no reading is unavailable, in gray, and says so", () => {
  const bare = parseConfig({ entity: "lawn_mower.clover" });
  for (const state of ["unavailable", "unknown"]) {
    const model = buildModel(bare, { "lawn_mower.clover": { state } }, at);
    assert.equal(model.tone, "off");
    assert.deepEqual(model.pill, { text: "Unavailable", tone: "off" });
    assert.match(model.offline ?? "", /^No reading\. /);
  }
  // An entity that was renamed or removed is not in the states at all.
  const gone = buildModel(bare, {}, at);
  assert.deepEqual(gone.pill, { text: "Unavailable", tone: "off" });
  assert.equal(gone.name, "lawn_mower.clover");
  // The config's own sentence serves for both, and the words can be replaced.
  const unavailable = buildModel(
    mower,
    mowing({ "lawn_mower.clover": { state: "unavailable" } }),
    at,
  );
  assert.equal(unavailable.pill.text, "Unavailable");
  assert.equal(unavailable.offline, "Clover's base isn't on the network.");
  const worded = parseConfig({
    entity: "lawn_mower.clover",
    offline: { entity: "binary_sensor.clover_base_connection", state: "off" },
    labels: { unavailable: "Nicht verfügbar", offline: "Getrennt", offline_message: "Aus." },
  });
  assert.equal(buildModel(worded, {}, at).pill.text, "Nicht verfügbar");
  const cut = buildModel(
    worded,
    mowing({ "binary_sensor.clover_base_connection": { state: "off" } }),
    at,
  );
  assert.equal(cut.pill.text, "Getrennt");
  assert.equal(cut.offline, "Aus.");
});

test("the header and each stat open their entity, unless taps are off", () => {
  const on = buildModel(mower, mowing(), at);
  assert.equal(on.entity, "lawn_mower.clover");
  assert.deepEqual(
    on.stats.map((s) => s.entity),
    ["sensor.clover_time_left", "sensor.clover_runs"],
  );
  const off = buildModel(
    parseConfig({
      entity: "lawn_mower.clover",
      stats: [{ name: "Runs", entity: "sensor.clover_runs" }],
      tap_action: { action: "none" },
    }),
    mowing(),
    at,
  );
  assert.equal(off.entity, null);
  assert.deepEqual(off.stats, [{ name: "Runs", value: "212", entity: null }]);
  // A stat of fixed text reads no entity, and an entity that is gone has no dialog.
  const fixed = buildModel(
    parseConfig({ entity: "lawn_mower.clover", stats: [{ name: "Deck", text: "22 cm" }] }),
    mowing(),
    at,
  );
  assert.deepEqual(fixed.stats, [{ name: "Deck", value: "22 cm", entity: null }]);
  assert.equal(buildModel(mower, {}, at).entity, null);
  // An offline device still has its dialog.
  const cut = mowing({ "binary_sensor.clover_base_connection": { state: "off" } });
  assert.equal(buildModel(mower, cut, at).entity, "lawn_mower.clover");
});

// A 3D printer, set up the way the README's second example is.
const printer = parseConfig({
  entity: "sensor.workshop_printer_status",
  name: "Print",
  scope: "Workshop",
  picture: "image.workshop_printer_cover",
  states: {
    printing: { label: "Printing", tone: "active" },
    paused: { label: "Paused", tone: "attention" },
    finished: { label: "Finished", tone: "done" },
  },
  title: { entity: "sensor.workshop_printer_job", format: "words" },
  caption: ["Plate 2", { entity: "sensor.workshop_printer_layers", suffix: " layers" }],
  progress: {
    percent: "sensor.workshop_printer_progress",
    remaining: "sensor.workshop_printer_time_left",
  },
  stats: [
    {
      name: "Layer",
      entity: "sensor.workshop_printer_layer",
      of: "sensor.workshop_printer_layers",
    },
    { name: "Weight", entity: "sensor.workshop_printer_weight", decimals: 1 },
  ],
  offline: { entity: "binary_sensor.workshop_printer_online", state: "off" },
});

const printing = (status: string): States => ({
  "sensor.workshop_printer_status": { state: status },
  "sensor.workshop_printer_job": { state: "Hinge_bracket_v2_plate_2" },
  "sensor.workshop_printer_progress": { state: "62", attributes: { unit_of_measurement: "%" } },
  "sensor.workshop_printer_time_left": { state: "0.8", attributes: { unit_of_measurement: "h" } },
  "sensor.workshop_printer_layer": { state: "40" },
  "sensor.workshop_printer_layers": { state: "64" },
  "sensor.workshop_printer_weight": { state: "48.84", attributes: { unit_of_measurement: "g" } },
  "image.workshop_printer_cover": {
    state: "2026-03-14T10:50:12",
    attributes: { entity_picture: "/api/image_proxy/image.workshop_printer_cover?token=t" },
  },
  "binary_sensor.workshop_printer_online": { state: "on" },
});

test("a printing printer: its cover, percent and time left from the printer", () => {
  const model = buildModel(printer, printing("printing"), at, "en-US");
  assert.equal(model.title, "Hinge bracket v2 plate 2");
  assert.equal(model.caption, "Plate 2 · 64 layers");
  assert.equal(model.picture, "/api/image_proxy/image.workshop_printer_cover?token=t");
  assert.equal(model.progress?.pct, 62);
  assert.equal(model.progress?.right, "48m left · done 11:47 AM");
  assert.deepEqual(
    model.stats.map((s) => [s.name, s.value]),
    [
      ["Layer", "40 / 64"],
      ["Weight", "48.8 g"],
    ],
  );
});

test("a stat's second reading is written as a number, as the first is", () => {
  // A helper reports a whole number as "64.0".
  const states = { ...printing("printing"), "sensor.workshop_printer_layers": { state: "64.0" } };
  const layer = (model: ReturnType<typeof buildModel>) => model.stats[0].value;
  assert.equal(layer(buildModel(printer, states, at, "en-US")), "40 / 64");
  // Something that is not a number is written as it is.
  const named = { ...states, "sensor.workshop_printer_layers": { state: "many" } };
  assert.equal(layer(buildModel(printer, named, at, "en-US")), "40 / many");
  // And no second reading leaves the first alone.
  const none = { ...states, "sensor.workshop_printer_layers": { state: "unavailable" } };
  assert.equal(layer(buildModel(printer, none, at, "en-US")), "40");
});

test("a paused print draws its bar in caution and leaves out the end time", () => {
  const model = buildModel(printer, printing("paused"), at, "en-US");
  assert.equal(model.progress?.paused, true);
  assert.equal(model.progress?.left, "Paused at 62%");
  assert.equal(model.progress?.right, "48m left");
});

test("a finished print rests: no bar, unless the config shows it there", () => {
  const model = buildModel(printer, printing("finished"), at);
  assert.equal(model.tone, "done");
  assert.equal(model.progress, null);
  const shown = parseConfig({
    entity: "sensor.workshop_printer_status",
    progress: { percent: "sensor.workshop_printer_progress", show: ["finished"] },
  });
  assert.equal(buildModel(shown, printing("finished"), at).progress?.pct, 62);
  assert.equal(buildModel(shown, printing("printing"), at).progress, null);
});

test("a bar with nothing to measure is not drawn", () => {
  const config = parseConfig({
    entity: "sensor.workshop_printer_status",
    states: { printing: { tone: "active" } },
    progress: { remaining: "sensor.workshop_printer_time_left", remaining_unit: "min" },
  });
  // Time left alone gives an end but no start, so no share of the way.
  assert.equal(buildModel(config, printing("printing"), at).progress, null);
});

test("a state the config does not name takes Home Assistant's word, else its own in words", () => {
  const plain = buildModel(printer, printing("slicing"), at);
  assert.deepEqual(plain.pill, { text: "Slicing", tone: "idle" });
  // Home Assistant's word is in the reader's language.
  const word = (entity: string) =>
    entity === "sensor.workshop_printer_status" ? "Découpe" : undefined;
  assert.equal(buildModel(printer, printing("slicing"), at, "fr", word).pill.text, "Découpe");
  // A state the config names keeps the config's label.
  assert.equal(buildModel(printer, printing("printing"), at, "fr", word).pill.text, "Printing");
  // Home Assistant has no word for an attribute's value.
  const byAttribute = parseConfig({ entity: "sensor.workshop_printer_status", attribute: "stage" });
  const states = {
    "sensor.workshop_printer_status": { state: "x", attributes: { stage: "bed_leveling" } },
  };
  assert.equal(buildModel(byAttribute, states, at, "fr", () => "Mot").pill.text, "Bed leveling");
  // And where it has none to give, the card's own stands.
  assert.equal(
    buildModel(printer, printing("slicing"), at, "fr", () => undefined).pill.text,
    "Slicing",
  );
});

test("pictureFor: a state's picture, then the entity's own, then the fixed one", () => {
  const config = parseConfig({
    entity: "lawn_mower.clover",
    image_entity: "sun.sun",
    state_image: { above_horizon: "/local/day.jpg" },
    image: "/local/fallback.jpg",
  });
  assert.equal(pictureFor(config, { "sun.sun": { state: "above_horizon" } }), "/local/day.jpg");
  assert.equal(
    pictureFor(config, { "sun.sun": { state: "below_horizon" } }),
    "/local/fallback.jpg",
  );
  assert.equal(
    pictureFor(config, {
      "sun.sun": { state: "below_horizon", attributes: { entity_picture: "/local/night.jpg" } },
    }),
    "/local/night.jpg",
  );
  assert.equal(pictureFor(parseConfig({ entity: "lawn_mower.clover" }), {}), null);
});

test("actionFor: an action targets the main entity of its domain; a button entity is pressed", () => {
  assert.deepEqual(actionFor({ name: "Stop", action: "lawn_mower.pause" }, "lawn_mower.clover"), {
    domain: "lawn_mower",
    service: "pause",
    data: {},
    target: "lawn_mower.clover",
  });
  assert.deepEqual(actionFor({ name: "Reset", entity: "button.reset" }, "lawn_mower.clover"), {
    domain: "button",
    service: "press",
    data: {},
    target: "button.reset",
  });
  assert.deepEqual(
    actionFor(
      { name: "Fan", action: "fan.set_percentage", data: { percentage: 40 }, target: "fan.shed" },
      "lawn_mower.clover",
    ),
    {
      domain: "fan",
      service: "set_percentage",
      data: { percentage: 40 },
      target: "fan.shed",
    },
  );
  assert.equal(
    actionFor({ name: "Scene", entity: "scene.garden" }, "lawn_mower.clover").service,
    "turn_on",
  );
  assert.equal(
    actionFor({ name: "Note", action: "notify.phone" }, "lawn_mower.clover").target,
    undefined,
  );
});

test("a picture that failed to load is left out; a new address is tried again", () => {
  const broken = new Set<string>();
  const old = "/api/image_proxy/image.cover?token=old";
  const fresh = "/api/image_proxy/image.cover?token=new";
  assert.equal(shownPicture(old, broken), old);
  rememberBroken(broken, old);
  assert.equal(shownPicture(old, broken), null);
  assert.equal(shownPicture(fresh, broken), fresh);
  assert.equal(shownPicture(null, broken), null);
});

test("the list of failed pictures stays short, dropping the oldest", () => {
  const broken = new Set<string>();
  for (let i = 0; i <= MAX_BROKEN; i++) rememberBroken(broken, `/p${i}`);
  assert.equal(broken.size, MAX_BROKEN);
  assert.equal(broken.has("/p0"), false);
  assert.equal(broken.has(`/p${MAX_BROKEN}`), true);
});
