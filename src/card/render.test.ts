import assert from "node:assert/strict";
import { test } from "node:test";
import type { StatusModel } from "./model";
import { renderCard } from "./render";

const base: StatusModel = {
  tone: "active",
  name: "Clover",
  scope: "Garden",
  pill: { text: "Mowing", tone: "active" },
  title: "Whole lawn",
  caption: "",
  picture: null,
  entity: "lawn_mower.clover",
  offline: null,
  progress: { pct: 95, paused: false, left: "95% done", right: "6m left · done 11:05 AM" },
  stats: [{ name: "Runs", value: "212", entity: "sensor.clover_runs" }],
  alert: null,
  buttons: [
    { id: "b0", name: "Stop", icon: "stop", primary: false },
    { id: "b2", name: "Start", icon: "play", primary: true },
  ],
};

test("the card has its header, title, bar, stats and buttons", () => {
  const html = renderCard(base);
  assert.match(html, /^<div class="sc" data-tone="active">/);
  assert.match(html, /<span class="sc-label">Clover<\/span>/);
  assert.match(html, /<span class="sc-scope">Garden<\/span>/);
  assert.match(html, /<span class="sc-pill" data-tone="active">Mowing<\/span>/);
  assert.match(html, /<span class="sc-title">Whole lawn<\/span>/);
  assert.match(html, /aria-valuenow="95"/);
  assert.match(html, /style="width: 95%"/);
  assert.match(html, /6m left · done 11:05 AM/);
  assert.match(html, /<span class="sc-stat-value">212<\/span>/);
  assert.match(html, /data-button="b0"><svg/);
  assert.match(html, /data-button="b2" data-primary>/);
});

test("everything from the config or Home Assistant is escaped", () => {
  const html = renderCard({
    ...base,
    name: "<b>Clover</b>",
    title: '<img src=x onerror="alert(1)">',
    picture: '/x.jpg" onload="alert(1)',
    entity: 'x" onclick="alert(1)',
  });
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<b>Clover/);
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  assert.match(html, /src="\/x.jpg&quot; onload=&quot;alert\(1\)"/);
  assert.match(html, /data-entity="x&quot; onclick=&quot;alert\(1\)"/);
  assert.match(html, /aria-label="&lt;b&gt;Clover&lt;\/b&gt; Garden, /);
});

test("the header and each stat are buttons that open their entity", () => {
  const html = renderCard(base);
  // A button for the keyboard and a screen reader: a role, a place in the tab order
  // and a name that says what the part shows.
  assert.match(
    html,
    /<div class="sc-main" data-entity="lawn_mower.clover" role="button" tabindex="0" aria-label="Clover Garden, Mowing, Whole lawn">/,
  );
  assert.match(
    html,
    /<div class="sc-stat" data-entity="sensor.clover_runs" role="button" tabindex="0" aria-label="Runs 212">/,
  );
  // A real button is not inside either: a press on it is its own.
  const main = html.match(/<div class="sc-main".*?<div class="sc-progress">/)?.[0] ?? "";
  assert.ok(main && !main.includes("<button"));
});

test("with taps off, or no entity to open, a part is not a button", () => {
  const html = renderCard({
    ...base,
    entity: null,
    stats: [{ name: "Deck", value: "22 cm", entity: null }],
  });
  assert.match(html, /<div class="sc-main"><div class="sc-head"><span class="sc-name">/);
  assert.match(html, /<div class="sc-stat"><span class="sc-stat-name">Deck<\/span>/);
  assert.doesNotMatch(html, /data-entity|role="button"|tabindex/);
});

test("marks that only decorate are hidden from a screen reader", () => {
  const html = renderCard(base);
  assert.match(html, /<div class="sc-notch" data-tone="active" aria-hidden="true"><\/div>/);
  assert.match(html, /<span class="sc-dot" data-tone="active" aria-hidden="true"><\/span>/);
  assert.match(html, /<span class="sc-sep" aria-hidden="true">\/<\/span>/);
  assert.match(
    html,
    /role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="95" aria-label="95 percent"/,
  );
});

test("no reading shows one sentence, in gray, and no bar, stats, alert or buttons", () => {
  const html = renderCard({
    ...base,
    tone: "off",
    pill: { text: "Unavailable", tone: "off" },
    title: "",
    offline: "No reading.",
    alert: { text: "Blades worn", tone: "attention", button: null },
  });
  assert.match(html, /^<div class="sc" data-tone="off">/);
  assert.match(html, /<span class="sc-pill" data-tone="off">Unavailable<\/span>/);
  assert.match(html, /<p class="sc-offline">No reading.<\/p>/);
  assert.doesNotMatch(html, /sc-progress|sc-stats|sc-alert|sc-buttons|sc-words/);
  // Its header still opens the entity, and says what a screen reader needs.
  assert.match(html, /aria-label="Clover Garden, Unavailable"/);
});

test("an alert carries its button; a button asked in place asks for the second press", () => {
  const html = renderCard(
    {
      ...base,
      tone: "attention",
      alert: {
        text: "Change the blades",
        tone: "attention",
        button: { id: "a0", name: "Reset timer", icon: "reset", primary: false },
      },
    },
    { id: "b0", label: "Press again" },
  );
  assert.match(html, /class="sc-alert" data-tone="attention"/);
  assert.match(html, /<p class="sc-alert-text">Change the blades<\/p><button[^>]*data-button="a0"/);
  assert.match(html, /data-button="b0" data-armed><svg[\s\S]*?<span>Press again<\/span>/);
  // Only the button that was pressed asks.
  assert.equal(html.match(/data-armed/g)?.length, 1);
});

test("a button whose action is on its way says so and keeps the keyboard", () => {
  const html = renderCard(base, null, new Set(["b2"]));
  assert.match(html, /data-button="b2" data-primary aria-disabled="true">/);
  // Not `disabled`: that would take the focus from a button the keyboard is on.
  assert.doesNotMatch(html, / disabled/);
  assert.doesNotMatch(html, /data-button="b0"[^>]*aria-disabled/);
});

test("a picture sits beside the title; no scope leaves the name alone", () => {
  const html = renderCard({
    ...base,
    scope: undefined,
    caption: "Plate 2",
    picture: "/api/image_proxy/x",
    buttons: [{ id: "b0", name: "Go", primary: false }],
  });
  assert.match(
    html,
    /class="sc-media"><div class="sc-pic"><img src="\/api\/image_proxy\/x" alt=""/,
  );
  assert.match(html, /<span class="sc-caption">Plate 2<\/span>/);
  assert.doesNotMatch(html, /sc-sep|sc-scope/);
  assert.match(html, /aria-label="Clover, Mowing, Whole lawn"/);
  // A button without an icon is its words alone.
  assert.match(html, /data-button="b0"><span>Go<\/span>/);
});

test("a card with no title, bar, stats or buttons is its header alone", () => {
  const html = renderCard({ ...base, title: "", progress: null, stats: [], buttons: [] });
  assert.doesNotMatch(html, /sc-words|sc-progress|sc-stats|sc-buttons/);
  const paused = renderCard({
    ...base,
    progress: { pct: 40, paused: true, left: "Paused at 40%", right: "" },
  });
  assert.match(paused, /class="sc-fill" data-paused style="width: 40%"/);
  assert.match(paused, /<div class="sc-meta"><span>Paused at 40%<\/span><\/div>/);
});
