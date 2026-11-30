import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LABELS, LABEL_KEYS, parseConfig } from "./config";

const MOWER = "lawn_mower.clover";

test("an entity alone is a whole config", () => {
  const config = parseConfig({ entity: MOWER });
  assert.equal(config.entity, MOWER);
  assert.deepEqual(config.states, {});
  assert.deepEqual(config.title, []);
  assert.deepEqual(config.stats, []);
  assert.deepEqual(config.buttons, []);
  assert.deepEqual(config.labels, DEFAULT_LABELS);
  assert.equal(config.colorScheme, "auto");
  assert.equal(config.tap, "more-info");
  assert.equal(config.progress, undefined);
});

test("a missing or malformed entity is an error Home Assistant can show", () => {
  assert.throws(() => parseConfig({}), /instrument-status-card: needs an entity/);
  assert.throws(() => parseConfig({ entity: "Clover" }), /entity id/);
  assert.throws(() => parseConfig(undefined), /needs a config/);
});

test("a state can be a label alone or a label with a tone", () => {
  const config = parseConfig({
    entity: MOWER,
    states: {
      docked: "Idle",
      mowing: { label: "Mowing", tone: "active", title: "At work", caption: ["a", "b"] },
    },
  });
  assert.deepEqual(config.states.docked, { label: "Idle" });
  assert.deepEqual(config.states.mowing, {
    label: "Mowing",
    tone: "active",
    title: [{ text: "At work" }],
    caption: [{ text: "a" }, { text: "b" }],
  });
  assert.throws(
    () => parseConfig({ entity: MOWER, states: { mowing: { tone: "busy" } } }),
    /tone must be one of/,
  );
  assert.throws(() => parseConfig({ entity: MOWER, states: { mowing: 5 } }), /states.mowing/);
  assert.throws(() => parseConfig({ entity: MOWER, states: ["mowing"] }), /states must be/);
});

test("title and caption take text, an entity, or a list of both", () => {
  const config = parseConfig({
    entity: "sensor.workshop_printer_status",
    title: { entity: "sensor.workshop_printer_job", format: "words" },
    caption: ["Plate 2", { entity: "sensor.workshop_printer_layers", suffix: " layers" }, 3],
  });
  assert.deepEqual(config.title, [{ entity: "sensor.workshop_printer_job", format: "words" }]);
  assert.deepEqual(config.caption, [
    { text: "Plate 2" },
    { entity: "sensor.workshop_printer_layers", suffix: " layers" },
    { text: "3" },
  ]);
  assert.throws(
    () => parseConfig({ entity: MOWER, title: { prefix: "x" } }),
    /needs text or an entity/,
  );
  assert.throws(() => parseConfig({ entity: MOWER, title: true }), /must be text or/);
  assert.throws(
    () => parseConfig({ entity: MOWER, title: { text: "x", format: "date" } }),
    /format/,
  );
  assert.throws(
    () => parseConfig({ entity: MOWER, title: { text: "x", decimals: 9 } }),
    /decimals/,
  );
  assert.throws(() => parseConfig({ entity: MOWER, title: { text: "x", map: "y" } }), /map/);
  assert.throws(() => parseConfig({ entity: MOWER, title: { text: {} } }), /must be text/);
});

test("progress needs something to measure", () => {
  assert.throws(
    () => parseConfig({ entity: MOWER, progress: { show: "mowing" } }),
    /progress needs/,
  );
  assert.throws(
    () => parseConfig({ entity: MOWER, progress: { start: "sensor.clover_start" } }),
    /progress needs/,
  );
  assert.throws(() => parseConfig({ entity: MOWER, progress: "sensor.x" }), /progress must be/);
  assert.throws(() => parseConfig({ entity: MOWER, progress: { percent: 5 } }), /entity id or/);
  const config = parseConfig({
    entity: MOWER,
    progress: {
      start: { entity: "sensor.clover_time_left", attribute: "started_at" },
      end: { entity: "sensor.clover_time_left", attribute: "ends_at" },
      remaining: "sensor.clover_time_left",
      remaining_unit: "min",
      show: ["mowing", "returning"],
    },
  });
  assert.deepEqual(config.progress?.start, {
    entity: "sensor.clover_time_left",
    attribute: "started_at",
  });
  assert.deepEqual(config.progress?.remaining, { entity: "sensor.clover_time_left" });
  assert.equal(config.progress?.remainingUnit, "min");
  assert.deepEqual(config.progress?.show, ["mowing", "returning"]);
});

test("an empty progress group, as the visual editor first writes it, is no bar", () => {
  assert.equal(parseConfig({ entity: MOWER, progress: {} }).progress, undefined);
  assert.equal(parseConfig({ entity: MOWER, progress: { percent: null } }).progress, undefined);
});

test("a card shows at most three stats, each with a name", () => {
  const stat = { name: "Runs", entity: "sensor.clover_runs" };
  assert.throws(
    () => parseConfig({ entity: MOWER, stats: [stat, stat, stat, stat] }),
    /at most 3 stats/,
  );
  assert.throws(
    () => parseConfig({ entity: MOWER, stats: [{ entity: "sensor.clover_runs" }] }),
    /needs a name/,
  );
  assert.throws(
    () => parseConfig({ entity: MOWER, stats: ["sensor.clover_runs"] }),
    /stats 1 must be/,
  );
  assert.throws(() => parseConfig({ entity: MOWER, stats: stat }), /stats must be a list/);
  const config = parseConfig({
    entity: MOWER,
    stats: [{ name: "Layer", entity: "sensor.layer", of: "sensor.layers", unit: "", decimals: 0 }],
  });
  assert.deepEqual(config.stats[0].of, { entity: "sensor.layers" });
});

test("a button presses a button entity or runs an action", () => {
  const config = parseConfig({
    entity: MOWER,
    buttons: [
      { name: "Stop", action: "lawn_mower.pause", show: ["mowing"], icon: "stop", confirm: true },
      { name: "Reset", entity: "button.clover_reset_blade_timer" },
      {
        name: "Fan",
        action: "fan.turn_on",
        target: "fan.shed",
        data: { percentage: 40 },
        primary: true,
      },
    ],
  });
  assert.deepEqual(config.buttons[0], {
    name: "Stop",
    icon: "stop",
    action: "lawn_mower.pause",
    show: ["mowing"],
    confirm: true,
  });
  assert.deepEqual(config.buttons[2], {
    name: "Fan",
    action: "fan.turn_on",
    data: { percentage: 40 },
    target: "fan.shed",
    primary: true,
  });
  const bad = (button: Record<string, unknown>) => () =>
    parseConfig({ entity: MOWER, buttons: [button] });
  assert.throws(bad({ name: "Go", entity: MOWER }), /give an action/);
  assert.throws(bad({ name: "Go" }), /needs an entity to press or an action/);
  assert.throws(bad({ name: "Go", action: "start" }), /must look like vacuum.start/);
  assert.throws(bad({ action: "lawn_mower.dock" }), /needs a name/);
  assert.throws(
    bad({ name: "Go", action: "lawn_mower.dock", icon: "rocket" }),
    /icon must be one of/,
  );
  assert.throws(bad({ name: "Go", action: "lawn_mower.dock", data: [1] }), /data must be/);
  assert.throws(bad({ name: "Go", action: "lawn_mower.dock", target: "the shed" }), /target/);
  assert.throws(() => parseConfig({ entity: MOWER, buttons: ["Go"] }), /buttons 1 must be/);
});

test("a button asks first with confirm, and with a question of its own", () => {
  const button = (extra: Record<string, unknown>) =>
    parseConfig({
      entity: MOWER,
      buttons: [{ name: "Stop", action: "lawn_mower.pause", ...extra }],
    }).buttons[0];
  assert.equal(button({}).confirm, undefined);
  assert.equal(button({ confirm: false }).confirm, undefined);
  assert.equal(button({ confirm: true }).confirm, true);
  // A question to ask is a wish to be asked.
  assert.deepEqual(
    [
      button({ confirm_text: "Stop mowing?" }).confirm,
      button({ confirm_text: "Stop mowing?" }).confirmText,
    ],
    [true, "Stop mowing?"],
  );
  // Unless confirm says no: the question is then kept out of the way.
  assert.equal(button({ confirm: false, confirm_text: "Stop mowing?" }).confirm, undefined);
  assert.equal(button({ confirm: false, confirm_text: "Stop mowing?" }).confirmText, undefined);
  assert.throws(() => button({ confirm: "Stop mowing?" }), /confirm_text/);
});

test("an alert needs a condition and a message", () => {
  const config = parseConfig({
    entity: MOWER,
    alerts: [
      { entity: "sensor.clover_blades", state: "worn", message: "Change them" },
      {
        entity: { entity: "sensor.clover_motor", attribute: "temperature" },
        above: 70,
        message: "Hot",
        tone: "fail",
        pill: "Hot",
        button: { name: "Dock", action: "lawn_mower.dock" },
      },
      { entity: "sensor.clover_error", attribute: "code", not: 0, message: "Error {state}" },
    ],
  });
  assert.deepEqual(config.alerts[0].state, ["worn"]);
  assert.equal(config.alerts[0].tone, "attention");
  assert.equal(config.alerts[1].attribute, "temperature");
  assert.equal(config.alerts[1].button?.name, "Dock");
  assert.deepEqual(config.alerts[2].not, ["0"]);
  assert.equal(config.alerts[2].attribute, "code");
  const bad = (alert: unknown) => () => parseConfig({ entity: MOWER, alerts: [alert] });
  assert.throws(
    bad({ entity: "sensor.clover_blades", message: "Change them" }),
    /needs state, not or above/,
  );
  assert.throws(bad({ entity: "sensor.clover_blades", state: "worn" }), /needs a message/);
  assert.throws(
    bad({ entity: "sensor.clover_blades", above: "70", message: "x" }),
    /must be a number/,
  );
  assert.throws(
    bad({ entity: "sensor.clover_blades", state: [{}], message: "x" }),
    /state or a list of states/,
  );
  assert.throws(bad("sensor.clover_blades"), /alerts 1 must be/);
});

test("offline names an entity and the state that means offline", () => {
  const config = parseConfig({
    entity: MOWER,
    offline: { entity: "binary_sensor.clover_base_connection", state: "off", message: "Gone" },
  });
  assert.deepEqual(config.offline, {
    entity: "binary_sensor.clover_base_connection",
    state: ["off"],
    message: "Gone",
  });
  // A sentence alone replaces the card's own for a device with no reading.
  assert.deepEqual(parseConfig({ entity: MOWER, offline: { message: "Gone" } }).offline, {
    message: "Gone",
  });
  assert.throws(
    () => parseConfig({ entity: MOWER, offline: { entity: "binary_sensor.x" } }),
    /the state that means offline/,
  );
  assert.throws(
    () => parseConfig({ entity: MOWER, offline: "binary_sensor.x" }),
    /offline must be/,
  );
});

test("YAML's unquoted on and off are read as the states they name", () => {
  // YAML 1.1 reads `state: off` as false. No entity's state is "false".
  const config = parseConfig({
    entity: MOWER,
    offline: { entity: "binary_sensor.clover_base_connection", state: false },
    alerts: [{ entity: "binary_sensor.clover_lifted", state: [true, "tilted"], message: "Lifted" }],
  });
  assert.deepEqual(config.offline?.state, ["off"]);
  assert.deepEqual(config.alerts[0].state, ["on", "tilted"]);
});

test("labels take their YAML names", () => {
  const config = parseConfig({
    entity: MOWER,
    labels: { paused_at: "En pause à", offline_message: "Hors ligne.", confirm_again: "Encore" },
  });
  assert.equal(config.labels.pausedAt, "En pause à");
  assert.equal(config.labels.offlineMessage, "Hors ligne.");
  assert.equal(config.labels.confirmAgain, "Encore");
  assert.equal(config.labels.done, DEFAULT_LABELS.done);
  assert.deepEqual(Object.keys(LABEL_KEYS).sort(), Object.keys(DEFAULT_LABELS).sort());
  assert.throws(() => parseConfig({ entity: MOWER, labels: "none" }), /labels must be/);
});

test("color_scheme and tap_action take the values the card knows", () => {
  assert.equal(parseConfig({ entity: MOWER, color_scheme: "light" }).colorScheme, "light");
  assert.throws(
    () => parseConfig({ entity: MOWER, color_scheme: "sepia" }),
    /color_scheme must be one of/,
  );
  assert.equal(parseConfig({ entity: MOWER, tap_action: { action: "none" } }).tap, "none");
  assert.throws(
    () => parseConfig({ entity: MOWER, tap_action: { action: "toggle" } }),
    /tap_action must be \{ action: more-info \| none \}/,
  );
  assert.throws(() => parseConfig({ entity: MOWER, tap_action: "none" }), /tap_action/);
});

test("pictures: an entity's own, one for each state, or a fixed one", () => {
  const config = parseConfig({
    entity: MOWER,
    picture: "image.clover_map",
    image: "/local/clover.jpg",
    image_entity: "sun.sun",
    state_image: { above_horizon: "/local/day.jpg", below_horizon: 5 },
  });
  assert.equal(config.picture, "image.clover_map");
  assert.equal(config.imageEntity, "sun.sun");
  assert.deepEqual(config.stateImage, { above_horizon: "/local/day.jpg", below_horizon: "5" });
  assert.throws(
    () => parseConfig({ entity: MOWER, picture: "a picture" }),
    /picture must be an entity id/,
  );
});
