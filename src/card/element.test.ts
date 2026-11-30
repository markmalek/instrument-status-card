// The card on a page: what an update from Home Assistant changes and what it leaves
// alone, what a press does, and what a press that asks first waits for. A part that is
// left alone is the same node before and after, so a finger that is down on a button
// still has its button when it lifts.

import assert from "node:assert/strict";
import { after, test } from "node:test";
import { JSDOM } from "jsdom";

// The element reads these as globals, as it does in a browser.
const dom = new JSDOM("<!doctype html><body></body>", { pretendToBeVisual: true });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  HTMLImageElement: dom.window.HTMLImageElement,
  customElements: dom.window.customElements,
  // The page's own event class: Node has one too, which a page's node will not carry.
  CustomEvent: dom.window.CustomEvent,
  getComputedStyle: dom.window.getComputedStyle.bind(dom.window),
  requestAnimationFrame: (fn: () => void) => setTimeout(fn, 0),
});

const CONFIG = {
  entity: "lawn_mower.clover",
  name: "Clover",
  states: {
    mowing: { label: "Mowing", tone: "active" },
    docked: { label: "Idle" },
  },
  stats: [{ name: "Runs", entity: "sensor.clover_runs" }],
  buttons: [
    { name: "Stop", icon: "stop", action: "lawn_mower.pause", show: ["mowing"], confirm: true },
    { name: "Dock", icon: "up", action: "lawn_mower.dock" },
  ],
};

interface State {
  state: string;
  attributes?: Record<string, unknown>;
}
type States = Record<string, State>;
type Call = [domain: string, service: string, data: unknown, target: unknown];
interface Hass {
  states: States;
  callService(...call: Call): Promise<void>;
  themes?: { darkMode?: boolean };
  hassUrl?: (path: string) => string;
  formatEntityState?: (state: State) => string;
}
type Card = HTMLElement & {
  setConfig(raw: unknown): void;
  hass: Hass;
  getCardSize(): number;
  getGridOptions(): Record<string, unknown>;
};

/** What a button asked in place says while it waits for the second press. */
const AGAIN = "Press again";

const MOWING: States = {
  "lawn_mower.clover": { state: "mowing", attributes: { friendly_name: "Clover" } },
  "sensor.clover_runs": { state: "212" },
  "sensor.shed_power": { state: "400" },
};

const calls: Call[] = [];
/** What Home Assistant hands the card: the same object for an entity that did not change. */
const hassWith = (states: States, extra: Partial<Hass> = {}): Hass => ({
  states,
  callService: async (...call) => {
    calls.push(call);
  },
  ...extra,
});
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));
/** Lets what a press started run on, without waiting on a clock. */
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const cards: Card[] = [];
after(() => {
  // A card on the page keeps a clock running; off the page it stops.
  for (const card of cards) card.remove();
});

async function mounted(
  config: Record<string, unknown> = CONFIG,
  hass: Hass = hassWith(MOWING),
): Promise<{ card: Card; root: ShadowRoot }> {
  await import("./element");
  const card = document.createElement("instrument-status-card") as Card;
  cards.push(card);
  card.setConfig(config);
  card.hass = hass;
  document.body.append(card);
  const root = card.shadowRoot;
  assert.ok(root, "the card has its shadow root");
  calls.length = 0;
  return { card, root };
}

/** The card's words. The shadow root's own text would include its stylesheet. */
const shown = (root: ShadowRoot) => root.querySelector(".sc-mount")?.textContent ?? "";

const button = (root: ShadowRoot, name: string) => {
  const found = [...root.querySelectorAll<HTMLElement>("[data-button]")].find((b) =>
    b.textContent?.includes(name),
  );
  assert.ok(found, `the ${name} button is drawn`);
  return found;
};

/** Every change made to what the card draws while `during` runs. */
async function changesDuring(root: ShadowRoot, during: () => void) {
  const seen: MutationRecord[] = [];
  const observer = new dom.window.MutationObserver((records) => seen.push(...records));
  // The card draws into its mount; beside it sits a hidden node it reads its theme from.
  const mount = root.querySelector(".sc-mount");
  assert.ok(mount, "the card has its mount");
  observer.observe(mount, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  during();
  await settle();
  seen.push(...observer.takeRecords());
  observer.disconnect();
  return seen;
}

/** Home Assistant's dialogs, as a dashboard hands them to a custom card. */
type Question = { title: string; text: string; confirmText: string; destructive: boolean };
type HelpersWindow = {
  loadCardHelpers?: () => Promise<Record<string, unknown>>;
};
function withDialog(
  answer: (question: Question) => Promise<boolean> | boolean,
  app = "home-assistant",
) {
  const asked: { element: unknown; question: Question }[] = [];
  const page = dom.window as unknown as HelpersWindow;
  page.loadCardHelpers = async () => ({
    showConfirmationDialog: async (element: unknown, question: Question) => {
      asked.push({ element, question });
      return answer(question);
    },
  });
  // Home Assistant's app is on the page: it is what opens a dialog a card asks for.
  const shell = app ? document.body.appendChild(document.createElement(app)) : null;
  return {
    asked,
    remove: () => {
      delete page.loadCardHelpers;
      shell?.remove();
    },
  };
}

test("the card is drawn inside Home Assistant's own frame", async () => {
  const { card, root } = await mounted();
  const frame = root.querySelector("ha-card");
  assert.ok(frame?.querySelector(".sc-mount > .sc"), "the card is inside an ha-card");
  assert.match(frame?.textContent ?? "", /Clover.*Mowing.*Runs.*212.*Stop.*Dock/);
  // The frame takes the card's tone, for the line a state that needs a look colors.
  assert.equal(frame?.getAttribute("data-tone"), "active");
  card.setConfig({
    ...CONFIG,
    alerts: [{ entity: "sensor.clover_runs", above: 200, message: "Service is due" }],
  });
  assert.equal(frame?.getAttribute("data-tone"), "attention");
  card.remove();
});

test("a reading that changes is changed where it is, and every button stays", async () => {
  const { card, root } = await mounted();
  const stop = button(root, "Stop");
  const dock = button(root, "Dock");
  const changes = await changesDuring(root, () => {
    card.hass = hassWith({ ...MOWING, "sensor.clover_runs": { state: "213" } });
  });
  assert.match(shown(root), /213/);
  assert.equal(button(root, "Stop"), stop);
  assert.equal(button(root, "Dock"), dock);
  for (const change of changes) {
    assert.notEqual(change.type, "childList", "no node was taken out or put in for it");
  }
  card.remove();
});

test("a press that an update lands in the middle of still reaches Home Assistant", async () => {
  const { card, root } = await mounted();
  const dock = button(root, "Dock");
  card.hass = hassWith({ ...MOWING, "sensor.clover_runs": { state: "214" } });
  dock.click();
  await settle();
  assert.equal(calls.length, 1);
  // The action acts on the card's entity, whose domain it shares.
  assert.deepEqual(calls[0], ["lawn_mower", "dock", {}, { entity_id: "lawn_mower.clover" }]);
  card.remove();
});

test("a button that asks first opens Home Assistant's own dialog, and acts on a yes", async () => {
  const dialog = withDialog(() => true);
  const { card, root } = await mounted();
  button(root, "Stop").click();
  await settle();
  assert.equal(dialog.asked.length, 1);
  assert.equal(dialog.asked[0].element, card);
  assert.deepEqual(dialog.asked[0].question, {
    // The dialog's button names the action, and it opens on Cancel.
    title: "Stop",
    text: "Are you sure?",
    confirmText: "Stop",
    destructive: true,
  });
  assert.deepEqual(calls[0]?.slice(0, 2), ["lawn_mower", "pause"]);
  // The button never asked in place.
  assert.doesNotMatch(shown(root), new RegExp(AGAIN));
  dialog.remove();
  card.remove();
});

test("a no in the dialog does nothing, and the question can be the config's own", async () => {
  const dialog = withDialog(() => false);
  const { card, root } = await mounted({
    ...CONFIG,
    buttons: [{ name: "Stop", action: "lawn_mower.pause", confirm_text: "Stop mowing the lawn?" }],
    labels: { confirm: "Sicher?" },
  });
  button(root, "Stop").click();
  await settle();
  assert.equal(dialog.asked[0].question.text, "Stop mowing the lawn?");
  assert.equal(calls.length, 0);
  card.setConfig({ ...CONFIG, labels: { confirm: "Sicher?" } });
  button(root, "Stop").click();
  await settle();
  assert.equal(dialog.asked[1].question.text, "Sicher?");
  assert.equal(calls.length, 0);
  dialog.remove();
  card.remove();
});

test("while the dialog is up, a second tap neither asks again nor goes through", async () => {
  let answer = (_yes: boolean) => {};
  const dialog = withDialog(() => new Promise<boolean>((resolve) => (answer = resolve)));
  const { card, root } = await mounted();
  const stop = button(root, "Stop");
  stop.click();
  stop.click();
  await settle();
  stop.click();
  await settle();
  assert.equal(dialog.asked.length, 1, "one question for three taps");
  assert.equal(calls.length, 0, "and nothing sent until it is answered");
  answer(true);
  await settle();
  assert.equal(calls.length, 1);
  dialog.remove();
  card.remove();
});

test("a config that changes while the dialog is up cancels the question", async () => {
  let answer = (_yes: boolean) => {};
  const dialog = withDialog(() => new Promise<boolean>((resolve) => (answer = resolve)));
  const { card, root } = await mounted();
  button(root, "Stop").click();
  await settle();
  card.setConfig({ ...CONFIG, name: "Other" });
  answer(true);
  await settle();
  assert.equal(calls.length, 0, "the yes was to a card that is no longer this one");
  dialog.remove();
  card.remove();
});

test("a dialog that fails is not a yes", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  const dialog = withDialog(() => Promise.reject(new Error("no dialog")));
  const { card, root } = await mounted();
  button(root, "Stop").click();
  await settle();
  assert.equal(calls.length, 0);
  assert.match(String(errors.mock.calls[0]?.arguments[0]), /confirmation dialog failed/);
  dialog.remove();
  card.remove();
});

test("helpers with no app to open the dialog are not asked: the button asks in place", async () => {
  // Home Assistant's embedded demo hands over the dialog helper and never opens the
  // dialog. A question put there would never be answered, and the button would be dead.
  const dialog = withDialog(() => true, "");
  const { card, root } = await mounted();
  const stop = button(root, "Stop");
  stop.click();
  await settle();
  assert.equal(dialog.asked.length, 0);
  assert.equal(calls.length, 0);
  assert.equal(button(root, AGAIN), stop);
  dialog.remove();
  // The demo site's own app does open it.
  const demo = withDialog(() => true, "ha-demo");
  card.setConfig(CONFIG);
  button(root, "Stop").click();
  await settle();
  assert.equal(demo.asked.length, 1);
  assert.equal(calls.length, 1);
  demo.remove();
  card.remove();
});

test("helpers that fail to load, or have no dialog, leave the button to ask in place", async () => {
  const page = dom.window as unknown as HelpersWindow;
  const shell = document.body.appendChild(document.createElement("home-assistant"));
  for (const load of [() => Promise.reject(new Error("offline")), async () => ({})]) {
    page.loadCardHelpers = load;
    const { card, root } = await mounted();
    const stop = button(root, "Stop");
    stop.click();
    await settle();
    assert.equal(calls.length, 0);
    assert.equal(button(root, AGAIN), stop);
    card.remove();
  }
  delete page.loadCardHelpers;
  shell.remove();
});

test("on a page without the dialog the button asks in place, and a double tap does not confirm", async (t) => {
  const { card, root } = await mounted();
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const stop = button(root, "Stop");
  stop.click();
  await flush();
  assert.equal(calls.length, 0, "the first press only asks");
  assert.equal(button(root, AGAIN), stop, "and the button that asks is the one pressed");
  assert.ok(stop.hasAttribute("data-armed"));
  // The second tap of a double tap lands at once: it is the same press, not an answer.
  stop.click();
  await flush();
  assert.equal(calls.length, 0, "a double tap goes nowhere");
  // An update from Home Assistant leaves the asking button where it is.
  card.hass = hassWith({ ...MOWING, "sensor.clover_runs": { state: "215" } });
  assert.ok(stop.isConnected, "the button that asked is still on the card");
  t.mock.timers.tick(800);
  stop.click();
  await flush();
  assert.deepEqual(calls[0]?.slice(0, 2), ["lawn_mower", "pause"]);
  assert.equal(button(root, "Stop"), stop, "and it is the Stop button again");
  card.remove();
});

test("a button asked in place goes back to itself when no second press comes", async (t) => {
  const { card, root } = await mounted();
  t.mock.timers.enable({ apis: ["Date", "setTimeout"] });
  const stop = button(root, "Stop");
  stop.click();
  await flush();
  assert.equal(button(root, AGAIN), stop);
  t.mock.timers.tick(4000);
  assert.equal(button(root, "Stop"), stop);
  assert.equal(stop.hasAttribute("data-armed"), false);
  // Asking one button and then pressing another: the other acts, the first stops asking.
  stop.click();
  await flush();
  button(root, "Dock").click();
  await flush();
  assert.deepEqual(
    calls.map((call) => call[1]),
    ["dock"],
  );
  card.remove();
});

test("an update that brings no new object for what the card reads is not drawn", async () => {
  const { card, root } = await mounted();
  // Home Assistant makes a new object for an entity that changed and keeps the others,
  // so the card goes by the objects. A reading altered inside its old object, which
  // Home Assistant never does, shows that: the card does not look.
  const runs = { state: "212" };
  card.hass = hassWith({ ...MOWING, "sensor.clover_runs": runs });
  runs.state = "900";
  const changes = await changesDuring(root, () => {
    card.hass = hassWith({
      ...MOWING,
      "sensor.clover_runs": runs,
      "sensor.shed_power": { state: "401" },
    });
  });
  assert.equal(changes.length, 0);
  assert.doesNotMatch(shown(root), /900/);
  card.remove();
});

test("the card's own clock still draws, with nothing from Home Assistant", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const { card, root } = await mounted();
  const runs = { state: "212" };
  card.hass = hassWith({ ...MOWING, "sensor.clover_runs": runs });
  runs.state = "901";
  t.mock.timers.tick(30_000);
  assert.match(shown(root), /901/, "the clock's drawing reads the states again");
  // Off the page the clock stops.
  card.remove();
  runs.state = "902";
  t.mock.timers.tick(30_000);
  assert.doesNotMatch(shown(root), /902/);
});

test("a button whose action is on its way takes no second press and keeps the keyboard", async () => {
  const { card, root } = await mounted();
  const dock = button(root, "Dock") as HTMLButtonElement;
  // Home Assistant takes its time over this one.
  let done = () => {};
  let sent = 0;
  const slow = (states: States): Hass => ({
    states,
    callService: () =>
      new Promise<void>((resolve) => {
        sent += 1;
        done = resolve;
      }),
  });
  card.hass = slow(MOWING);
  dock.click();
  assert.equal(dock.getAttribute("aria-disabled"), "true");
  // Not turned off, which would take the keyboard's focus from it.
  assert.equal(dock.disabled, false);
  dock.click();
  assert.equal(sent, 1, "a second press does not send it twice");
  const changes = await changesDuring(root, () => {
    card.hass = slow({ ...MOWING, "sensor.clover_runs": { state: "216" } });
  });
  assert.match(shown(root), /216/);
  assert.deepEqual(
    changes.filter((c) => c.target === dock).map((c) => c.attributeName),
    [],
    "the button was not switched back and forth for the redraw",
  );
  done();
  await settle();
  assert.equal(
    dock.hasAttribute("aria-disabled"),
    false,
    "it takes a press again once the action is through",
  );
  card.remove();
});

test("a button that leaves the card while the keyboard is on it hands the keyboard on", async () => {
  const { card, root } = await mounted();
  const stop = button(root, "Stop");
  stop.focus();
  assert.equal(root.activeElement, stop);
  // The mower docks: Stop is for a mower at work, so it goes.
  card.hass = hassWith({ ...MOWING, "lawn_mower.clover": { state: "docked" } });
  assert.equal(stop.isConnected, false);
  assert.equal(root.activeElement, button(root, "Dock"), "the next button has the keyboard");
  // With no button left, the header takes it.
  card.setConfig({ ...CONFIG, buttons: [CONFIG.buttons[0]] });
  card.hass = hassWith({ ...MOWING });
  const only = button(root, "Stop");
  only.focus();
  card.hass = hassWith({ ...MOWING, "lawn_mower.clover": { state: "docked" } });
  assert.equal(root.activeElement, root.querySelector(".sc-main"));
  // A redraw that keeps the focused button leaves the keyboard where it is.
  card.setConfig(CONFIG);
  const dock = button(root, "Dock");
  dock.focus();
  card.hass = hassWith({ ...MOWING, "sensor.clover_runs": { state: "300" } });
  assert.equal(root.activeElement, dock);
  card.remove();
});

test("an action that fails is logged, and the button comes back", async (t) => {
  const errors = t.mock.method(console, "error", () => {});
  const { card, root } = await mounted(CONFIG, {
    states: MOWING,
    callService: () => Promise.reject(new Error("refused")),
  });
  const dock = button(root, "Dock");
  dock.click();
  await settle();
  assert.match(String(errors.mock.calls[0]?.arguments[0]), /lawn_mower\.dock failed/);
  assert.equal(dock.hasAttribute("aria-disabled"), false);
  card.remove();
});

test("a tap, Enter or Space on the header or a stat asks for that entity's dialog", async () => {
  const { card, root } = await mounted();
  const ids: string[] = [];
  const listen = (event: Event) => ids.push((event as CustomEvent).detail.entityId);
  // On the page, not the card: the request has to leave the card's shadow root.
  document.body.addEventListener("hass-more-info", listen);
  const press = (target: Element | null | undefined, key: string) => {
    const event = new dom.window.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
    target?.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const click = (target: Element | null | undefined) =>
    target?.dispatchEvent(new dom.window.MouseEvent("click", { bubbles: true }));

  const label = root.querySelector(".sc-label");
  const stat = root.querySelector(".sc-stat-value");
  click(label);
  // Space must not also scroll the page; a key that is not a press is left alone.
  assert.deepEqual(
    [press(label, "Enter"), press(label, " "), press(label, "a")],
    [true, true, false],
  );
  click(stat);
  assert.equal(press(stat, "Enter"), true);
  assert.deepEqual(ids, [
    "lawn_mower.clover",
    "lawn_mower.clover",
    "lawn_mower.clover",
    "sensor.clover_runs",
    "sensor.clover_runs",
  ]);

  // A button's key is its own: Enter on it is a press, which the browser makes a click.
  ids.length = 0;
  const dock = button(root, "Dock");
  assert.equal(press(dock, "Enter"), false);
  dock.click();
  await settle();
  assert.deepEqual(ids, [], "a button opens no dialog");
  assert.equal(calls.length, 1);
  // A press on the card where nothing is does nothing.
  click(root.querySelector(".sc-buttons"));
  assert.deepEqual(ids, []);

  card.setConfig({ ...CONFIG, tap_action: { action: "none" } });
  click(root.querySelector(".sc-label"));
  assert.equal(press(root.querySelector(".sc-label"), "Enter"), false);
  assert.deepEqual(ids, [], "tap_action: none turns it off");
  assert.equal(root.querySelector("[data-entity]"), null);
  document.body.removeEventListener("hass-more-info", listen);
  card.remove();
});

test("a state the config does not name is written in Home Assistant's own words", async () => {
  // A new object for the entity each time, as Home Assistant makes for one that changed.
  const returning = (): States => ({ ...MOWING, "lawn_mower.clover": { state: "returning" } });
  const { card, root } = await mounted(
    CONFIG,
    hassWith(returning(), { formatEntityState: (state) => `Rentre (${state.state})` }),
  );
  assert.equal(root.querySelector(".sc-pill")?.textContent, "Rentre (returning)");
  // A Home Assistant with no such word, or one that fails, leaves the card's own.
  card.hass = hassWith(returning());
  assert.equal(root.querySelector(".sc-pill")?.textContent, "Returning");
  card.hass = hassWith(returning(), {
    formatEntityState: () => {
      throw new Error("no words");
    },
  });
  assert.equal(root.querySelector(".sc-pill")?.textContent, "Returning");
  card.remove();
});

test("an entity with no reading is unavailable, in gray", async () => {
  const { card, root } = await mounted(CONFIG, hassWith({}));
  assert.equal(root.querySelector(".sc-pill")?.textContent, "Unavailable");
  assert.equal(root.querySelector(".sc")?.getAttribute("data-tone"), "off");
  assert.equal(root.querySelector("ha-card")?.getAttribute("data-tone"), "off");
  assert.equal(root.querySelectorAll("[data-button]").length, 0);
  card.remove();
});

test("a picture comes from Home Assistant's address, and one that fails leaves the card", async () => {
  const states: States = {
    ...MOWING,
    "image.clover_map": {
      state: "x",
      attributes: { entity_picture: "/api/image_proxy/map?token=a" },
    },
  };
  const { card, root } = await mounted(
    { ...CONFIG, title: "Whole lawn", picture: "image.clover_map" },
    hassWith(states, { hassUrl: (path) => `https://ha.example${path}` }),
  );
  const img = root.querySelector<HTMLImageElement>(".sc-pic img");
  assert.equal(img?.getAttribute("src"), "https://ha.example/api/image_proxy/map?token=a");
  // An error from something that is not the picture changes nothing.
  root.querySelector(".sc-title")?.dispatchEvent(new dom.window.Event("error"));
  assert.ok(root.querySelector(".sc-pic"));
  img?.dispatchEvent(new dom.window.Event("error"));
  assert.equal(root.querySelector(".sc-pic"), null, "the title takes the picture's place");
  assert.match(shown(root), /Whole lawn/);
  // The same address is not tried again; a new one is.
  card.hass = hassWith({ ...states }, { hassUrl: (path) => `https://ha.example${path}` });
  assert.equal(root.querySelector(".sc-pic"), null);
  card.hass = hassWith(
    {
      ...states,
      "image.clover_map": {
        state: "y",
        attributes: { entity_picture: "/api/image_proxy/map?token=b" },
      },
    },
    { hassUrl: (path) => `https://ha.example${path}` },
  );
  assert.ok(root.querySelector(".sc-pic img"));
  card.remove();
});

test("dark or light is set on the card, and a forced card says so", async () => {
  const { card } = await mounted(CONFIG, hassWith(MOWING, { themes: { darkMode: false } }));
  assert.equal(card.dataset.mode, "light");
  assert.equal(card.hasAttribute("data-forced"), false);
  card.setConfig({ ...CONFIG, color_scheme: "dark" });
  assert.equal(card.dataset.mode, "dark");
  assert.equal(card.hasAttribute("data-forced"), true);
  assert.equal(card.hasAttribute("data-glass"), false);
  card.remove();
});

test("a card taken off the page and put back draws again", async () => {
  const { card, root } = await mounted();
  card.remove();
  card.hass = hassWith({ ...MOWING, "sensor.clover_runs": { state: "300" } });
  assert.doesNotMatch(shown(root), /300/, "off the page it draws nothing");
  document.body.append(card);
  assert.match(shown(root), /300/);
  assert.equal(card.shadowRoot, root, "with the shadow root it had");
  card.remove();
});

interface CardClass {
  getStubConfig(hass: { states: States }): Record<string, unknown>;
  getConfigForm(): { schema: unknown[] };
}

test("the views and the card picker get what they ask for", async () => {
  const { card } = await mounted();
  // Header, stats and buttons.
  assert.equal(card.getCardSize(), 5);
  // Every width is a multiple of three columns, and half a section is the least.
  assert.deepEqual(card.getGridOptions(), { columns: 6, rows: "auto", min_columns: 6 });
  card.setConfig({ entity: "sensor.a", progress: { percent: "sensor.b" } });
  assert.equal(card.getCardSize(), 4);
  card.remove();
  const bare = document.createElement("instrument-status-card") as Card;
  assert.equal(bare.getCardSize(), 4, "before its config, a guess");

  const page = dom.window as unknown as { customCards: Record<string, unknown>[] };
  const entry = page.customCards.find((item) => item.type === "instrument-status-card");
  assert.equal(entry?.name, "Instrument Status");
  assert.equal(entry?.preview, true);
  assert.equal(entry?.documentationURL, "https://github.com/markmalek/instrument-status-card");

  const cardClass = customElements.get("instrument-status-card") as unknown as CardClass;
  const stub = (states: Record<string, string>) =>
    cardClass.getStubConfig({
      states: Object.fromEntries(Object.entries(states).map(([id, state]) => [id, { state }])),
    });
  // A device with states of its own first.
  assert.deepEqual(stub({ "sensor.a": "idle", "lawn_mower.b": "docked", "vacuum.c": "docked" }), {
    entity: "vacuum.c",
  });
  assert.deepEqual(stub({ "sensor.a": "idle", "lawn_mower.b": "docked" }), {
    entity: "lawn_mower.b",
  });
  // Then a sensor whose state is a word, which has something to say on this card.
  assert.deepEqual(
    stub({ "sensor.power": "420.0", "sensor.gone": "unavailable", "sensor.washer": "rinsing" }),
    { entity: "sensor.washer" },
  );
  // Then any sensor, and a made-up one when the house has none.
  assert.deepEqual(stub({ "light.a": "on", "sensor.power": "420.0" }), { entity: "sensor.power" });
  assert.deepEqual(stub({}), { entity: "sensor.status" });
  assert.ok(cardClass.getConfigForm().schema.length > 0);
});
