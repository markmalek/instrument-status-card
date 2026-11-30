// The model as the card's HTML. Everything here returns text: the element writes it
// into its shadow root. Colors are never written here; parts carry classes and tones,
// and styles.ts colors them.
//
// Every string that came from the YAML or from Home Assistant goes through esc().

import type { Icon } from "./config";
import type { ButtonView, StatusModel } from "./model";
import { esc } from "./values";

const svg = (body: string, filled: boolean) =>
  filled
    ? `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${body}</svg>`
    : `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICONS: Record<Icon, string> = {
  stop: svg('<rect x="5" y="5" width="14" height="14" rx="2"/>', true),
  pause: svg(
    '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    true,
  ),
  play: svg('<path d="M7 4v16l13-8Z"/>', true),
  up: svg('<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>', false),
  reset: svg('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>', false),
};

/** Text for a button the element is waiting on a second press for. */
export interface Armed {
  id: string;
  label: string;
}

/** No button's action is on its way. */
const NONE: ReadonlySet<string> = new Set();

/**
 * What makes a part open its entity on a tap: the entity's id for the element, and a
 * button's role, place in the tab order and name for the keyboard and a screen reader.
 * Empty when the part opens nothing.
 */
function tap(entity: string | null, label: string): string {
  return entity
    ? ` data-entity="${esc(entity)}" role="button" tabindex="0" aria-label="${esc(label)}"`
    : "";
}

/**
 * A button whose action is on its way says so and takes no press. It is not turned
 * off, which would take the keyboard's focus from it.
 */
function button(view: ButtonView, armed: Armed | null, busy: ReadonlySet<string>): string {
  const isArmed = armed?.id === view.id;
  const icon = view.icon ? ICONS[view.icon] : "";
  const words = isArmed && armed ? armed.label : view.name;
  const flags = `${view.primary ? " data-primary" : ""}${isArmed ? " data-armed" : ""}${busy.has(view.id) ? ' aria-disabled="true"' : ""}`;
  return `<button type="button" class="sc-btn" data-button="${esc(view.id)}"${flags}>${icon}<span>${esc(words)}</span></button>`;
}

/**
 * The name and the state. The name's parts are one group, so on a card too narrow for
 * both the state moves to a line of its own before any word is cut short.
 */
function head(model: StatusModel): string {
  const scope = model.scope
    ? `<span class="sc-sep" aria-hidden="true">/</span><span class="sc-scope">${esc(model.scope)}</span>`
    : "";
  return `<div class="sc-head"><span class="sc-name"><span class="sc-dot" data-tone="${model.tone}" aria-hidden="true"></span><span class="sc-label">${esc(model.name)}</span>${scope}</span><span class="sc-pill" data-tone="${model.pill.tone}">${esc(model.pill.text)}</span></div>`;
}

function words(model: StatusModel): string {
  const title = model.title ? `<span class="sc-title">${esc(model.title)}</span>` : "";
  const caption = model.caption ? `<span class="sc-caption">${esc(model.caption)}</span>` : "";
  if (!title && !caption) return "";
  const block = `<div class="sc-words">${title}${caption}</div>`;
  if (!model.picture) return block;
  return `<div class="sc-media"><div class="sc-pic"><img src="${esc(model.picture)}" alt="" loading="lazy"></div>${block}</div>`;
}

/** "Mower Garden, Mowing, Edge cut": what a screen reader says for the header. */
function spoken(model: StatusModel): string {
  const name = model.scope ? `${model.name} ${model.scope}` : model.name;
  return [name, model.pill.text, model.title].filter(Boolean).join(", ");
}

/** The header and the title: together they are the part that opens the main entity. */
function main(model: StatusModel): string {
  return `<div class="sc-main"${tap(model.entity, spoken(model))}>${head(model)}${words(model)}</div>`;
}

function progress(model: StatusModel): string {
  const p = model.progress;
  if (!p) return "";
  const paused = p.paused ? " data-paused" : "";
  return `<div class="sc-progress"><div class="sc-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.pct}" aria-label="${p.pct} percent"><div class="sc-fill"${paused} style="width: ${p.pct}%"></div></div><div class="sc-meta"><span>${esc(p.left)}</span>${p.right ? `<span>${esc(p.right)}</span>` : ""}</div></div>`;
}

function stats(model: StatusModel): string {
  if (!model.stats.length) return "";
  const cells = model.stats
    .map(
      (s) =>
        `<div class="sc-stat"${tap(s.entity, `${s.name} ${s.value}`)}><span class="sc-stat-name">${esc(s.name)}</span><span class="sc-stat-value">${esc(s.value)}</span></div>`,
    )
    .join("");
  return `<div class="sc-stats">${cells}</div>`;
}

/** The whole card for one model. `armed` is a button waiting on its second press. */
export function renderCard(
  model: StatusModel,
  armed: Armed | null = null,
  busy: ReadonlySet<string> = NONE,
): string {
  const parts = [
    `<div class="sc-notch" data-tone="${model.tone}" aria-hidden="true"></div>`,
    main(model),
  ];
  if (model.offline) {
    parts.push(`<p class="sc-offline">${esc(model.offline)}</p>`);
  } else {
    parts.push(progress(model), stats(model));
    if (model.alert) {
      const action = model.alert.button ? button(model.alert.button, armed, busy) : "";
      parts.push(
        `<div class="sc-alert" data-tone="${model.alert.tone}"><p class="sc-alert-text">${esc(model.alert.text)}</p>${action}</div>`,
      );
    }
    if (model.buttons.length) {
      parts.push(
        `<div class="sc-buttons">${model.buttons.map((b) => button(b, armed, busy)).join("")}</div>`,
      );
    }
  }
  return `<div class="sc" data-tone="${model.tone}">${parts.join("")}</div>`;
}
