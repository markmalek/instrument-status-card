// The status card's custom element: one device's state, progress and controls.
//
// The card has no dependencies. It builds its HTML as text (render.ts) and, when what
// it shows changes, makes the nodes in its shadow root match that text (morph.ts): a
// part that did not change stays the node it was, so a finger that is down on a button
// still has its button when it lifts, and a button that holds the keyboard keeps it.
// It loads nothing from the network: fonts come from the theme, with system fonts
// behind them.

import { morphInto } from "../shared/morph";
import { readThemeColors, SchemeWatch } from "../shared/scheme";
import { touched, watching } from "../shared/watch";
import { type ButtonConfig, parseConfig, type RawConfig, type StatusConfig, TAG } from "./config";
import { configForm } from "./editor";
import { actionFor, buildModel, buttonFor, rememberBroken, shownPicture } from "./model";
import { type Armed, renderCard } from "./render";
import { STYLES } from "./styles";
import type { HaState } from "./values";

export { TAG };

/** Set by the bundler to the release's version; absent when the source runs unbundled. */
declare const __CARD_VERSION__: string | undefined;

/** The part of Home Assistant's `hass` object this card uses. */
interface Hass {
  states: Record<string, HaState>;
  themes?: { darkMode?: boolean; theme?: string };
  locale?: { language?: string };
  language?: string;
  hassUrl?: (path: string) => string;
  /** An entity's state in Home Assistant's own words, in the reader's language. */
  formatEntityState?: (state: HaState) => string;
  /** Home Assistant shows its own message when the action fails. */
  callService: (
    domain: string,
    service: string,
    data?: Record<string, unknown>,
    target?: { entity_id: string },
  ) => Promise<unknown>;
}

/** What Home Assistant's confirmation dialog takes; it answers true for yes. */
type ConfirmDialog = (
  element: HTMLElement,
  params: { title: string; text: string; confirmText: string; destructive: boolean },
) => Promise<boolean>;

/** The helpers Home Assistant hands a custom card once a dashboard has loaded. */
type HelpersWindow = Window & {
  loadCardHelpers?: () => Promise<{ showConfirmationDialog?: ConfirmDialog }>;
};

/**
 * Home Assistant's app: the element at the top of the page that opens the dialogs its
 * cards ask for. The demo site's app goes by its own name.
 */
const APP = "home-assistant, ha-demo";

/**
 * Home Assistant's own confirmation dialog, or null where nothing would open it. A
 * page can hand over the helper and still have no app to answer it (Home Assistant's
 * embedded demo is one): the question would then never be asked and never answered,
 * and the button would be dead. So the dialog is used only inside the app.
 */
async function confirmDialog(): Promise<ConfirmDialog | null> {
  try {
    if (!document.querySelector(APP)) return null;
    const helpers = await (window as HelpersWindow).loadCardHelpers?.();
    const dialog = helpers?.showConfirmationDialog;
    return typeof dialog === "function" ? dialog : null;
  } catch {
    return null;
  }
}

/** How long a button asked in place waits for the press that confirms it. */
const ARM_MS = 4000;
/**
 * How soon after the first press a second one is still the same press. A double tap
 * lands inside it, so a double tap never confirms.
 */
const ARM_GUARD_MS = 700;
/** How often the card looks at the clock: time left and the bar move with it. */
const TICK_MS = 30_000;
/**
 * The attributes that say which part a node is: its class, the button it is, and the
 * entity a tap on it opens. A node is kept across a redraw only for the same part, so
 * a press that began on one part never ends on another.
 */
const PARTS = ["class", "data-button", "data-entity"];

/** What the last drawing was made from. */
interface Built {
  config: StatusConfig;
  locale: string | undefined;
  /** The states it was handed, and the entities it read from them. */
  states: Hass["states"];
  read: Set<string>;
}

class InstrumentStatusCard extends HTMLElement {
  #config?: StatusConfig;
  #hass?: Hass;
  #frame?: HTMLElement;
  #mount?: HTMLDivElement;
  /** A hidden element the theme's colors are read from. */
  #probe?: HTMLSpanElement;
  #drawn = "";
  #built: Built | null = null;
  /** The button asked in place, and when it was first pressed. */
  #armed: (Armed & { at: number }) | null = null;
  #armTimer?: ReturnType<typeof setTimeout>;
  #tick?: ReturnType<typeof setInterval>;
  /** Buttons whose action is on its way, so a second press does not send it twice. */
  readonly #busy = new Set<string>();
  /** Buttons whose question is on the screen, so a second press does not ask twice. */
  readonly #asking = new Set<string>();
  /** Picture addresses that failed to load; the card is drawn without them. */
  readonly #broken = new Set<string>();
  /** Keeps dark or light current from the theme's own colors (scheme.ts). */
  readonly #watch = new SchemeWatch(
    () => (this.#probe && this.isConnected ? readThemeColors(this.#probe) : null),
    (fn) => requestAnimationFrame(fn),
    () => this.#paintTheme(),
  );

  setConfig(raw: RawConfig) {
    this.#config = parseConfig(raw);
    // A card forced to dark or light keeps its built-in colors instead of the theme's.
    this.toggleAttribute("data-forced", this.#config.colorScheme !== "auto");
    this.#disarm();
    this.#drawn = "";
    this.#render();
  }

  set hass(hass: Hass) {
    this.#hass = hass;
    this.#render(true);
  }

  connectedCallback() {
    if (!this.shadowRoot) {
      const shadow = this.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = STYLES;
      // Home Assistant's own card frame. On a page without it, the stylesheet draws one.
      this.#frame = document.createElement("ha-card");
      this.#mount = document.createElement("div");
      this.#mount.className = "sc-mount";
      this.#mount.addEventListener("click", (event) => this.#onClick(event));
      // A button answers Enter and Space by itself. A part that opens its entity is
      // not a button element, so the keys are read here.
      this.#mount.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const pressed = event.target as Element | null;
        if (pressed?.closest("[data-button]")) return;
        // Space would scroll the page; the key is a press on the part instead.
        if (this.#open(event)) event.preventDefault();
      });
      // A picture's error does not bubble, so it is caught on the way down.
      this.#mount.addEventListener("error", (event) => this.#onPictureError(event), true);
      this.#frame.append(this.#mount);
      this.#probe = document.createElement("span");
      this.#probe.hidden = true;
      shadow.append(style, this.#frame, this.#probe);
    }
    this.#tick = setInterval(() => this.#render(), TICK_MS);
    this.#drawn = "";
    // A card can come back under another view's theme: read the colors again.
    this.#watch.reset();
    this.#render();
  }

  disconnectedCallback() {
    clearInterval(this.#tick);
    this.#disarm();
  }

  /** The card's height for a masonry view, in rows of about 50 pixels. */
  getCardSize() {
    const config = this.#config;
    if (!config) return 4;
    return (
      3 +
      (config.progress ? 1 : 0) +
      (config.stats.length ? 1 : 0) +
      (config.buttons.length ? 1 : 0)
    );
  }

  /**
   * The card's place in a sections view: half a section, which is also the least it
   * can be. A section may be 320 pixels wide, and less than half of that has no room
   * for the header and a button. The height follows the content, which changes with
   * the device's state.
   */
  getGridOptions() {
    return { columns: 6, rows: "auto", min_columns: 6 };
  }

  /**
   * The card the picker shows before any config: a device with states of its own if
   * the house has one, else a sensor whose state is a word, else any sensor.
   */
  static getStubConfig(hass: Hass): RawConfig {
    const ids = Object.keys(hass.states);
    const worded = (id: string) => {
      const state = hass.states[id].state;
      return id.startsWith("sensor.") && state !== "" && Number.isNaN(Number(state));
    };
    const id =
      ids.find((k) => k.startsWith("vacuum.")) ??
      ids.find((k) => k.startsWith("lawn_mower.")) ??
      ids.find((k) => worded(k) && !["unavailable", "unknown"].includes(hass.states[k].state)) ??
      ids.find((k) => k.startsWith("sensor.")) ??
      "sensor.status";
    return { entity: id };
  }

  /** The card's visual editor: a form Home Assistant draws (editor.ts). */
  static getConfigForm() {
    return configForm();
  }

  /**
   * Dark or light, set on the host for the CSS. A forced card is what its config says.
   * A glass theme's card is see-through; the stylesheet then thins the panels too.
   */
  #paintTheme() {
    if (!this.isConnected) return;
    const pick = this.#config?.colorScheme ?? "auto";
    const mode = pick === "auto" ? this.#watch.current(this.#hass?.themes) : pick;
    if (this.dataset.mode !== mode) this.dataset.mode = mode;
    this.toggleAttribute("data-glass", pick === "auto" && this.#watch.glass);
  }

  /**
   * Draw the card. `onUpdate` says Home Assistant asked, by handing over its states:
   * it does that on every change anywhere in the house, so the drawing is made again
   * only when an entity the last one read has changed. The card's own reasons to draw
   * (its clock, a press, an action that has finished) always go ahead.
   */
  #render(onUpdate = false) {
    const config = this.#config;
    const hass = this.#hass;
    const mount = this.#mount;
    const frame = this.#frame;
    if (!this.isConnected || !config || !hass || !mount || !frame) return;
    this.#paintTheme();
    const locale = hass.locale?.language ?? hass.language;
    const last = this.#built;
    if (
      onUpdate &&
      last &&
      last.config === config &&
      last.locale === locale &&
      !touched(last.read, last.states, hass.states)
    ) {
      return;
    }
    const seen = watching(hass.states);
    this.#built = { config, locale, states: hass.states, read: seen.read };
    const model = buildModel(config, seen.states, new Date(), locale, (id) =>
      this.#stateWord(hass, seen.states[id]),
    );
    if (model.picture?.startsWith("/") && hass.hassUrl) model.picture = hass.hassUrl(model.picture);
    model.picture = shownPicture(model.picture, this.#broken);
    // The model is all the drawing depends on, so it is the key that says to draw again.
    const key = JSON.stringify([model, this.#armed?.id, [...this.#busy]]);
    if (key === this.#drawn) return;
    this.#drawn = key;
    // The frame takes the card's tone, for the line a state that needs a look colors.
    if (frame.dataset.tone !== model.tone) frame.dataset.tone = model.tone;
    const held = this.shadowRoot?.activeElement;
    // renderCard escapes every string that came from the config or from Home Assistant.
    morphInto(mount, renderCard(model, this.#armed, this.#busy), PARTS);
    // A button that leaves the card while the keyboard is on it (Stop, once the device
    // has stopped) hands the keyboard to the next thing to press, so it is not sent
    // back to the top of the page.
    if (held && !held.isConnected) {
      const next =
        mount.querySelector<HTMLElement>("[data-button]") ??
        mount.querySelector<HTMLElement>("[data-entity]");
      next?.focus();
    }
  }

  /** Home Assistant's word for a state, when this Home Assistant has one to give. */
  #stateWord(hass: Hass, state: HaState | undefined): string | undefined {
    if (!state || typeof hass.formatEntityState !== "function") return undefined;
    try {
      return hass.formatEntityState(state) || undefined;
    } catch {
      return undefined;
    }
  }

  /** A picture that cannot load leaves the card: the title then takes its place. */
  #onPictureError(event: Event) {
    const img = event.target;
    if (!(img instanceof HTMLImageElement) || !img.closest(".sc-pic")) return;
    const src = img.getAttribute("src");
    if (!src) return;
    rememberBroken(this.#broken, src);
    this.#render();
  }

  /**
   * A press on a part that names an entity: ask Home Assistant to open that entity's
   * dialog. True when the event landed on such a part.
   */
  #open(event: Event): boolean {
    // What was pressed is an element inside the card: a word or the part itself.
    const pressed = event.target as Element | null;
    const entityId = pressed?.closest<HTMLElement>("[data-entity]")?.dataset.entity;
    if (!entityId) return false;
    this.dispatchEvent(
      new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }),
    );
    return true;
  }

  #disarm() {
    clearTimeout(this.#armTimer);
    this.#armed = null;
  }

  #onClick(event: Event) {
    const pressed = event.target as Element | null;
    const el = pressed?.closest<HTMLElement>("[data-button]");
    if (!el) {
      this.#open(event);
      return;
    }
    const config = this.#config;
    const hass = this.#hass;
    if (!config || !hass) return;
    const id = el.dataset.button ?? "";
    const button = buttonFor(config, id);
    if (!button || this.#busy.has(id) || this.#asking.has(id)) return;
    if (!button.confirm) {
      void this.#run(id, button, hass);
      return;
    }
    const armed = this.#armed;
    if (armed?.id === id) {
      // The press that confirms, unless it is the tail of the press that asked.
      if (Date.now() - armed.at < ARM_GUARD_MS) return;
      this.#disarm();
      void this.#run(id, button, hass);
      return;
    }
    void this.#ask(id, button, config);
  }

  /**
   * Ask before acting, in Home Assistant's own dialog: it opens on Cancel, so neither
   * a second tap nor a stray Enter goes through. Where nothing would open that dialog
   * the button itself asks for a second press.
   */
  async #ask(id: string, button: ButtonConfig, config: StatusConfig) {
    this.#asking.add(id);
    let yes = false;
    let asked = false;
    try {
      const dialog = await confirmDialog();
      if (dialog) {
        asked = true;
        yes = await dialog(this, {
          title: button.name,
          text: button.confirmText ?? config.labels.confirm,
          confirmText: button.name,
          destructive: true,
        });
      }
    } catch (error) {
      console.error(`${TAG}: the confirmation dialog failed`, error);
    } finally {
      this.#asking.delete(id);
    }
    // A config that changed while the question was up is no longer the one asked about.
    const hass = this.#hass;
    if (this.#config !== config || !hass) return;
    if (yes) await this.#run(id, button, hass);
    else if (!asked) this.#arm(id, config);
  }

  /** Ask in place: the button's words become the question until it lapses. */
  #arm(id: string, config: StatusConfig) {
    this.#disarm();
    this.#armed = { id, label: config.labels.confirmAgain, at: Date.now() };
    this.#armTimer = setTimeout(() => {
      this.#armed = null;
      this.#render();
    }, ARM_MS);
    this.#render();
  }

  async #run(id: string, button: ButtonConfig, hass: Hass) {
    const config = this.#config;
    if (!config) return;
    const { domain, service, data, target } = actionFor(button, config.entity);
    this.#busy.add(id);
    this.#render();
    try {
      await hass.callService(domain, service, data, target ? { entity_id: target } : undefined);
    } catch (error) {
      console.error(`${TAG}: ${domain}.${service} failed`, error);
    } finally {
      this.#busy.delete(id);
      this.#render();
    }
  }
}

if (!customElements.get(TAG)) {
  customElements.define(TAG, InstrumentStatusCard);
  const w = window as Window & { customCards?: Record<string, unknown>[] };
  w.customCards ??= [];
  w.customCards.push({
    type: TAG,
    name: "Instrument Status",
    description: "A device's state, progress and controls.",
    preview: true,
    documentationURL: "https://github.com/markmalek/instrument-status-card",
  });
  const version = typeof __CARD_VERSION__ === "string" ? __CARD_VERSION__ : "dev";
  console.info(`${TAG} ${version}`);
}
