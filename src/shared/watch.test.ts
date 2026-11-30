import assert from "node:assert/strict";
import { test } from "node:test";
import { touched, watching } from "./watch";

type States = Record<string, { state: string } | undefined>;

test("a view of the states remembers each entity that was asked for", () => {
  const states: States = { "sensor.a": { state: "1" }, "sensor.b": { state: "2" } };
  const seen = watching(states);
  assert.equal(seen.states["sensor.a"]?.state, "1");
  assert.equal(seen.states["sensor.gone"], undefined);
  assert.equal("sensor.c" in seen.states, false);
  assert.deepEqual([...seen.read].sort(), ["sensor.a", "sensor.c", "sensor.gone"]);
});

test("an update touches a drawing only through an entity the drawing read", () => {
  const a = { state: "1" };
  const b = { state: "2" };
  const before: States = { "sensor.a": a, "sensor.b": b };
  const read = ["sensor.a", "sensor.gone"];
  assert.equal(touched(read, before, { "sensor.a": a, "sensor.b": { state: "3" } }), false);
  assert.equal(touched(read, before, { "sensor.a": { state: "1" }, "sensor.b": b }), true);
  // An entity that was missing and has arrived is a change, and so is one that has gone.
  assert.equal(touched(read, before, { ...before, "sensor.gone": { state: "x" } }), true);
  assert.equal(touched(read, before, { "sensor.b": b }), true);
  assert.equal(touched([], before, {}), false);
});
