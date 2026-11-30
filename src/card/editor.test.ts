import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LABELS, LABEL_KEYS, parseConfig, type RawConfig } from "./config";
import { configForm, type FormSchema, SCHEMA } from "./editor";

/** Every named field of the form, however deep in a row or a section. */
function fields(schema: FormSchema[], path = ""): string[] {
  return schema.flatMap((item) => {
    const name = String(item.name ?? "");
    const here = name ? `${path}${name}` : path.replace(/\.$/, "");
    const inner = Array.isArray(item.schema)
      ? fields(item.schema as FormSchema[], name ? `${here}.` : path)
      : [];
    return item.selector ? [here, ...inner] : inner;
  });
}

/** Every field itself, however deep. */
function items(schema: FormSchema[]): FormSchema[] {
  return schema.flatMap((item) =>
    Array.isArray(item.schema) ? items(item.schema as FormSchema[]) : [item],
  );
}

/** The fields of one entry of a list option. */
function entryFields(name: string): Record<string, { required?: boolean }> {
  const found = items(SCHEMA).find((item) => item.name === name);
  const selector = found?.selector as {
    object: { fields: Record<string, { required?: boolean }> };
  };
  return selector.object.fields;
}

/** The values a dropdown offers, wherever it is in the form. */
function choices(selector: unknown): string[] {
  const { select } = selector as { select: { options: { value: string }[] } };
  return select.options.map((option) => option.value);
}

test("the form's fields are options the card reads", () => {
  assert.deepEqual(fields(SCHEMA), [
    "entity",
    "name",
    "scope",
    "states",
    "title",
    "caption",
    "picture",
    "image",
    "image_entity",
    "state_image",
    "progress.percent",
    "progress.remaining",
    "progress.start",
    "progress.end",
    "progress.remaining_unit",
    "progress.show",
    "stats",
    "alerts",
    "offline.entity",
    "offline.state",
    "offline.message",
    "buttons",
    "labels.done",
    "labels.left",
    "labels.done_at",
    "labels.paused_at",
    "labels.offline",
    "labels.unavailable",
    "labels.offline_message",
    "labels.unavailable_message",
    "labels.confirm",
    "labels.confirm_again",
    "attribute",
    "color_scheme",
    "tap_action",
  ]);
});

test("the form offers every word the card has", () => {
  const offered = fields(SCHEMA)
    .filter((path) => path.startsWith("labels."))
    .map((path) => path.slice("labels.".length));
  assert.deepEqual(offered.sort(), Object.values(LABEL_KEYS).sort());
  assert.equal(offered.length, Object.keys(DEFAULT_LABELS).length);
});

test("what the form writes is a config the card accepts", () => {
  // One value per field, as Home Assistant's controls would write them.
  const written: RawConfig = {
    entity: "lawn_mower.clover",
    name: "Clover",
    scope: "Garden",
    states: { mowing: { label: "Mowing", tone: "active" } },
    title: { entity: "sensor.clover_mode", map: { lawn: "Whole lawn" } },
    caption: "Back lawn",
    picture: "image.clover_map",
    image: "/local/clover.jpg",
    image_entity: "sun.sun",
    state_image: { above_horizon: "/local/day.jpg" },
    progress: {
      percent: "sensor.clover_progress",
      remaining: "sensor.clover_time_left",
      start: "sensor.clover_started",
      end: "sensor.clover_ends",
      remaining_unit: "min",
      show: ["mowing"],
    },
    stats: [
      {
        name: "Runs",
        entity: "sensor.clover_runs",
        format: "number",
        decimals: 0,
        of: "sensor.clover_runs_planned",
        show: ["mowing", "docked"],
        map: { "0": "None" },
      },
    ],
    alerts: [
      {
        entity: "sensor.clover_blades",
        state: ["worn"],
        message: "Change the blades",
        tone: "attention",
        pill: "Blades worn",
        button: { name: "Reset timer", entity: "button.clover_reset_blade_timer" },
      },
    ],
    offline: { entity: "binary_sensor.clover_base_connection", state: ["off"], message: "Gone" },
    buttons: [
      {
        name: "Stop",
        icon: "stop",
        action: "lawn_mower.pause",
        target: "lawn_mower.clover",
        data: {},
        show: ["mowing"],
        primary: false,
        confirm: true,
        confirm_text: "Stop mowing?",
      },
      { name: "Reset", entity: "button.clover_reset_blade_timer" },
    ],
    labels: { done: "fertig", confirm_again: "Nochmal" },
    attribute: "activity",
    color_scheme: "dark",
    tap_action: { action: "none" },
  };
  const { assertConfig } = configForm();
  assert.doesNotThrow(() => assertConfig(written));
  const config = parseConfig(written);
  assert.equal(config.stats.length, 1);
  assert.equal(config.buttons[0].confirmText, "Stop mowing?");
  assert.equal(config.tap, "none");
  assert.equal(config.colorScheme, "dark");
  // Every key written above is a field of the form or of one of its lists.
  const top = new Set(fields(SCHEMA).map((path) => path.split(".")[0]));
  for (const key of Object.keys(written)) assert.ok(top.has(key), `${key} is in the form`);
  for (const [list, entry] of [
    ["stats", written.stats],
    ["alerts", written.alerts],
    ["buttons", written.buttons],
  ] as const) {
    for (const key of Object.keys((entry as object[])[0])) {
      assert.ok(key in entryFields(list), `${list} has a field for ${key}`);
    }
  }
});

test("every choice a dropdown offers is one the card knows", () => {
  const top = (name: string) => items(SCHEMA).find((item) => item.name === name)?.selector;
  for (const color_scheme of choices(top("color_scheme"))) {
    assert.doesNotThrow(() => parseConfig({ entity: "sensor.a", color_scheme }));
  }
  assert.deepEqual(choices(top("color_scheme")).sort(), ["auto", "dark", "light"]);
  for (const remaining_unit of choices(top("remaining_unit"))) {
    const progress = { remaining: "sensor.b", remaining_unit };
    assert.doesNotThrow(() => parseConfig({ entity: "sensor.a", progress }));
  }
  const selectorOf = (list: string, key: string) =>
    (entryFields(list)[key] as { selector: unknown }).selector;
  for (const icon of choices(selectorOf("buttons", "icon"))) {
    const buttons = [{ name: "Go", action: "script.turn_on", icon }];
    assert.doesNotThrow(() => parseConfig({ entity: "sensor.a", buttons }));
  }
  assert.equal(choices(selectorOf("buttons", "icon")).length, 5);
  for (const format of choices(selectorOf("stats", "format"))) {
    const stats = [{ name: "N", entity: "sensor.b", format }];
    assert.doesNotThrow(() => parseConfig({ entity: "sensor.a", stats }));
  }
  for (const tone of choices(selectorOf("alerts", "tone"))) {
    const alerts = [{ entity: "sensor.b", state: "x", message: "m", tone }];
    assert.doesNotThrow(() => parseConfig({ entity: "sensor.a", alerts }));
  }
  assert.deepEqual(choices(selectorOf("alerts", "tone")).sort(), ["attention", "fail"]);
});

test("a list's entry asks for what the card cannot do without", () => {
  const required = (list: string) =>
    Object.entries(entryFields(list))
      .filter(([, value]) => value.required)
      .map(([key]) => key);
  assert.deepEqual(required("stats"), ["name"]);
  assert.deepEqual(required("alerts"), ["entity", "message"]);
  assert.deepEqual(required("buttons"), ["name"]);
});

test("a config the form cannot show turns the form off", () => {
  const { assertConfig } = configForm();
  const base = { entity: "lawn_mower.clover" };
  // A list that is not a list of entries.
  assert.throws(() => assertConfig({ ...base, stats: ["sensor.a"] }), /stats/);
  assert.throws(() => assertConfig({ ...base, buttons: { name: "Go" } }), /buttons/);
  assert.throws(() => assertConfig({ ...base, alerts: "sensor.a" }), /alerts/);
  // A group that is not a group.
  assert.throws(() => assertConfig({ ...base, progress: "sensor.a" }), /progress/);
  assert.throws(() => assertConfig({ ...base, labels: [] }), /labels/);
  // A reading from an attribute, where the form has an entity picker.
  const fromAttribute = { entity: "sensor.a", attribute: "ends_at" };
  assert.throws(
    () => assertConfig({ ...base, progress: { end: fromAttribute } }),
    /The form cannot show progress.end read from an attribute\.$/,
  );
  assert.throws(
    () => assertConfig({ ...base, stats: [{ name: "N", entity: "sensor.b", of: fromAttribute }] }),
    /second reading/,
  );
  assert.throws(
    () => assertConfig({ ...base, alerts: [{ entity: fromAttribute, state: "x", message: "m" }] }),
    /alert/,
  );
  // What the form shows as YAML, or does not show at all, is left alone.
  assert.doesNotThrow(() => assertConfig(base));
  assert.doesNotThrow(() =>
    assertConfig({
      ...base,
      title: [{ entity: "sensor.a", attribute: "mode" }, "text"],
      states: { mowing: "Mowing" },
      progress: { percent: "sensor.a" },
      stats: [{ name: "N", entity: "sensor.b", attribute: "count" }],
      offline: null,
    }),
  );
});

test("every field carries a label, and the ones that need it carry help", () => {
  const { computeLabel, computeHelper } = configForm();
  for (const item of items(SCHEMA)) {
    const asked = item as { name: string; label?: string; helper?: string };
    assert.ok(computeLabel(asked), `${asked.name} has a label`);
  }
  const named = (name: string) =>
    items(SCHEMA).find((item) => item.name === name) as { name: string };
  assert.match(computeHelper(named("states")) ?? "", /tone/);
  assert.match(computeHelper(named("color_scheme")) ?? "", /built-in colors/);
  // No help is undefined, so Home Assistant draws none.
  assert.equal(computeHelper(named("name")), undefined);
  // The same option name in two places has each place's own label.
  const entities = items(SCHEMA).filter((item) => item.name === "entity");
  assert.equal(entities.length, 2);
  assert.notEqual(entities[0].label, entities[1].label);
});

test("the entity is the one field the form will not go without", () => {
  const required = items(SCHEMA).filter((item) => item.required);
  assert.deepEqual(
    required.map((item) => item.name),
    ["entity"],
  );
});
