# Instrument Status Card

A Home Assistant dashboard card that shows one device at a glance and lets you act on
it: what it is doing, how far along it is, a few figures, anything that needs a look,
and its buttons. It suits anything that runs a job: a robot mower or vacuum, a 3D
printer, a washing machine, a kiln.

- A state with a word and a color you choose, a title, a picture, a progress bar with
  the time left, up to three small figures, and alerts that take over when something
  needs a look.
- Buttons that run any Home Assistant action, each shown only in the states it applies
  to. A button can ask before it acts.
- A device with no reading says so, in gray.
- Follows your theme in light and dark, and sits in the same frame as the built-in cards.
- A visual editor, so you can set it up without YAML.
- One JavaScript file with no dependencies. It makes no network request of its own.

[![Open your Home Assistant instance and open this repository inside the Marketplace or HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=markmalek&repository=instrument-status-card&category=plugin)

## Screenshots

<img width="49%" alt="Six status cards in dark mode: a mower at work, a mower with worn blades, a finished kiln, an unavailable pump, a print with its picture and a paused washer" src="https://raw.githubusercontent.com/markmalek/instrument-status-card/main/assets/states-dark.png" /> <img width="49%" alt="The same cards in light mode" src="https://raw.githubusercontent.com/markmalek/instrument-status-card/main/assets/states-light.png" />

These are the card under Home Assistant's default theme, on a made-up home. Try it in
your browser, buttons and all: [live demo](https://markmalek.github.io/instrument-status-card/).

## What it needs

- **Home Assistant 2026.5 or later.** It is tested on 2026.5 and 2026.11; the
  Marketplace and HACS do not offer it to an older version.
- **Entities:** one entity whose state says what the device is doing, such as a
  `vacuum`, a `lawn_mower` or a status `sensor`. Everything else on the card is
  optional and reads any entity or attribute you point it at.
- **No integration** and no other card.

## Install

### With the Marketplace or HACS

1. Click the button above, or add the repository by hand:
   - **Home Assistant 2026.11 and later (Marketplace):** Marketplace → **Add from
     link**, and paste `https://github.com/markmalek/instrument-status-card`.
   - **HACS:** ⋮ menu → **Custom repositories**, add the same link with the type
     **Dashboard**.
2. Open **Instrument Status Card** and install it. The dashboard resource is added for
   you.
3. Reload the browser tab.

### By hand

1. Download `instrument-status-card.js` from the
   [latest release](https://github.com/markmalek/instrument-status-card/releases/latest).
2. Copy it to the `www` folder next to your `configuration.yaml`.
3. Add a dashboard resource (Settings → Dashboards → ⋮ → Resources) with the URL
   `/local/instrument-status-card.js` and the type **JavaScript module**.

## Add it to a dashboard

Edit a dashboard, choose **Add card** and search for **Instrument Status**. The form
covers every option; **Show code editor** takes the same options as YAML.

<img width="60%" alt="The card's visual editor: the entity, the name, a section for each part of the card with the list of buttons open, and a live preview beside the form" src="https://raw.githubusercontent.com/markmalek/instrument-status-card/main/assets/editor.png" />

In the form, the lists (`stats`, `alerts`, `buttons`) have a field for each of their
options. `states`, `title`, `caption` and `state_image` are small YAML boxes inside the
form, because they are maps or a mix of text and entities.

The form turns itself off, and Home Assistant shows the code editor, for a config it
cannot show: a `progress` reading, a stat's `of` or an alert's `entity` written as
`{ entity, attribute }`. The form picks an entity, and has no place for the attribute.

## Examples

### A robot mower

```yaml
type: custom:instrument-status-card
entity: lawn_mower.clover
name: Clover
scope: Back lawn
states:
  mowing: { label: Mowing, tone: active }
  paused: { label: Paused, tone: attention }
  docked: { label: Idle, title: Ready on its base }
  error: { label: Error, tone: fail }
title:
  entity: sensor.clover_mode
  map: { lawn: Whole lawn, edge: Edge cut }
progress:
  remaining: sensor.clover_time_left
  start: { entity: sensor.clover_time_left, attribute: started_at }
  end: { entity: sensor.clover_time_left, attribute: ends_at }
stats:
  - { name: Started, entity: sensor.clover_time_left, attribute: started_at, format: time, show: mowing }
  - { name: Runs, entity: sensor.clover_runs }
alerts:
  - entity: sensor.clover_blades
    state: worn
    pill: Blades worn
    message: Clover's blades are worn. Change them, then reset the blade timer.
    button: { name: Reset timer, icon: reset, entity: button.clover_reset_blade_timer }
offline:
  entity: binary_sensor.clover_base_connection
  state: "off"
  message: Clover's base isn't on the network. Check its plug and the Wi-Fi.
buttons:
  - { name: Stop, icon: stop, action: lawn_mower.pause, show: mowing, confirm: true }
  - { name: Dock, icon: up, action: lawn_mower.dock, show: [mowing, paused] }
  - { name: Start, icon: play, action: lawn_mower.start_mowing, show: [docked, paused], primary: true }
```

### A 3D printer

```yaml
type: custom:instrument-status-card
entity: sensor.workshop_printer_status
name: Print
scope: Workshop
picture: image.workshop_printer_cover
states:
  printing: { label: Printing, tone: active }
  paused: { label: Paused, tone: attention }
  finished: { label: Finished, tone: done }
  failed: { label: Failed, tone: fail }
title: { entity: sensor.workshop_printer_job, format: words }
progress:
  percent: sensor.workshop_printer_progress
  remaining: sensor.workshop_printer_time_left
  end: sensor.workshop_printer_end_time
stats:
  - { name: Layer, entity: sensor.workshop_printer_layer, of: sensor.workshop_printer_layers }
  - { name: Weight, entity: sensor.workshop_printer_weight, decimals: 1 }
offline:
  entity: binary_sensor.workshop_printer_online
  state: "off"
```

The state names (`mowing`, `printing`) are whatever your entity reports. Look them up
under Developer tools → States.

## Options

| Option | Default | What it does |
|---|---|---|
| `entity` | | The entity whose state the card is about. Required |
| `attribute` | | Read this attribute of `entity` in place of its state |
| `name` | the entity's name | The header's label |
| `scope` | | Words after the label: a room, a device |
| `states` | | Each state's `label`, `tone` and its own `title` or `caption` (below) |
| `title`, `caption` | | Text (below). The caption's parts are joined with " · " |
| `picture` | | An entity whose own picture shows beside the title, such as an `image` or a `camera` |
| `image_entity`, `state_image` | | A picture for each state of an entity: `state_image` is a list of `state: address` pairs |
| `image` | | A fixed picture, by its address |
| `progress` | | The bar (below) |
| `stats` | | Up to three small figures under the bar |
| `alerts` | | Conditions that need a look (below). The first that holds shows |
| `offline` | | When the device is off the network (below) |
| `buttons` | | The card's buttons (below) |
| `labels` | English | Replaces the card's own words (below) |
| `color_scheme` | `auto` | `auto` follows the theme. `dark` or `light` uses the card's built-in colors |
| `tap_action` | `{ action: more-info }` | What a tap on the header or a stat does: `more-info` opens the entity's dialog, `none` does nothing |

A state the config does not list is written in Home Assistant's own words for it, in
your language, and rests in gray.

### Tones

A tone says what a state means. It is a color and, in the header, always a word too.

| Tone | Color | Means |
|---|---|---|
| `active` | accent | Running. The bar shows |
| `idle` | gray | Resting. The default |
| `attention` | caution | Paused or needs a look. The bar shows, in caution, and the frame's line takes the color |
| `done` | green | Finished |
| `fail` | red | Failed |

### Text

A text value (`title`, `caption`, a stat) is plain text, one part, or a list of parts.
A part is `{ text }` or `{ entity, attribute }` with any of:

- `map`: words for raw values, `{ lawn: Whole lawn }`
- `format`: `words` (underscores as spaces), `number`, `duration` (a length of time in
  the entity's unit, as "1h 12m") or `time` (a clock time, as "4:05 PM")
- `unit`, `decimals`, `prefix`, `suffix`
- `show`: the states of `entity` the part shows in

A number with a unit is written with it: `48.8 g`. A stat is a part with a `name`, and
`of` writes a second reading after it: `40 / 64`.

### Progress

`progress` holds any of `percent`, `remaining`, `start`, `end`, `remaining_unit` and
`show`:

- `percent` reads 0 to 100. Without it the bar runs from `start` to `end`.
- `remaining` is a length of time in the entity's unit (s, min, h or d), or in
  `remaining_unit`. Without it the time left comes from `end`.
- `start` and `end` are timestamps. A time before 2000 counts as no time, since
  integrations leave 1970 there when nothing runs.
- The bar shows in `active` and `attention` states, or in the states `show` lists.

Each of the four readings is an entity id, or `{ entity, attribute }` to read an
attribute.

### Alerts

An alert is `{ entity, attribute, state, not, above, message, tone, pill, button }`. It
shows when the value is one of `state`, is anything but `not` (and has a reading), or is
a number `above` a limit. `{state}` in the `message` is the value in words. `tone` is
`attention` (the default) or `fail`. While the alert shows, the header takes its tone
and, with `pill`, its words. `button` is one button of its own, written as below.

### Offline and unavailable

When `entity` is unavailable, unknown or gone, the card shows "Unavailable" and one
sentence, in gray, and nothing else: what the device last said is stale, and its
buttons would act on nothing. Gray, not red, because a device that is switched off has
not failed.

`offline` adds a second way to say so, for a device whose entities stay available
after it drops off the network: `{ entity, state, message }`. When `entity` is in
`state`, the card shows "Offline" and `message`. `offline: { message }` alone replaces
the card's sentence for both cases.

### Buttons

A button is `{ name, icon, action, target, data, entity, show, primary, confirm, confirm_text }`:

- `action`: any Home Assistant action, `lawn_mower.dock`. It acts on `target`, else on
  the card's `entity` when the domains match. `data` is the action's data
- `entity`: in place of an action, a `button`, `input_button`, `script` or `scene` to
  press or run
- `icon`: `stop`, `pause`, `play`, `up` or `reset`
- `show`: the states it shows in
- `primary`: the one filled button
- `confirm`: ask before acting. `confirm_text` is a question of your own, in place of
  "Are you sure?"

A button that asks opens Home Assistant's own confirmation dialog, which starts on
Cancel: a double tap or a stray Enter does not go through. On a page with no Home
Assistant dialog (the live demo is one) the button asks for a second press instead,
for four seconds, and ignores the second tap of a double tap.

While an action is on its way the button takes no second press. If the action fails,
Home Assistant shows its own message.

Quote `"on"` and `"off"` in YAML where a state is one of them. Unquoted, some YAML
readers hand the card true and false, which it reads as `on` and `off`.

## Taps and the keyboard

A tap on the header or on a stat opens that entity's more-info dialog. Each is a
button: Tab reaches it, and Enter or Space opens it. `tap_action: { action: none }`
turns this off for the whole card.

The card's own buttons are real buttons: Tab reaches each, Enter or Space presses it,
and the one the keyboard is on has an outline. Each is at least 44 pixels high and
wide, for a finger as for a mouse. Under a mouse a button's line lightens; pressed, it
dims. Nothing on the card shows only on hover.

## Size

- **Sections view:** half a section wide, which is also the least it can be. Its
  height follows its content, which changes with the device's state.
- **Masonry view:** the card reports a height that fits its bar, stats and buttons.
- On a card too narrow for the name and the state on one line, the state moves under
  the name.

## Colors and themes

The card's frame is Home Assistant's own, so its background, border, corners and shadow
come from your theme as they do for the built-in cards. Spacing, text sizes, corners
and fonts read Home Assistant's design tokens.

Each color the card draws with reads, in order:

1. an `--instrument-*` variable, if your theme sets it (the
   [Instrument](https://github.com/markmalek/ha-instrument-theme) theme sets them all);
2. a standard Home Assistant theme variable;
3. a built-in value for dark or light.

| The card's color | `--instrument-*` | Home Assistant variable |
|---|---|---|
| Text, the title and figures | `text`, `strong` | `--primary-text-color` |
| Soft text, labels | `soft`, `muted`, `faint` | `--secondary-text-color` |
| Lines and the empty bar | `line`, `line-2`, `hair`, `track` | `--divider-color` |
| The alert's panel, a resting button | `inset`, `raised` | `--secondary-background-color` |
| Accent: the bar, an active state, the filled button | `ac`, `hi` | `--primary-color` |
| The words on the filled button | `on-ac` | `--text-primary-color` |
| Idle | `idle` | `--secondary-text-color` |
| Done | `live`, `up` | `--success-color` |
| Attention | `warn`, `warn-text`, `ask-line` | `--warning-color` |
| Failed | `danger`, `down` | `--error-color` |
| Unavailable | `off` | `--state-unavailable-color` |
| The `/` in the label | `sep` | `--disabled-text-color` |
| The keyboard focus ring | none | `--ha-color-focus`, then the accent |

Two of these are not the theme's color as it is, under a theme that does not set the
`--instrument-*` name:

- **Words in a tone** (`hi`, `up`, `warn-text`, `down`) are the theme's color mixed
  half and half with its text color. A theme's status colors are picked for marks; as
  the color of a sentence they are often too faint in light mode.
- **The frame's line in an attention state** (`ask-line`) is the warning color at 45%.

To point the card at a color of your own, set the `--instrument-*` name in your theme
(without the leading dashes, as themes write variables):

```yaml
My theme:
  instrument-danger: "#b91c1c"
  instrument-warn-text: var(--orange-color)
```

This is also how to use a theme that sets only Home Assistant's newer `--ha-color-*`
tokens for status colors, which the card does not read by itself:

```yaml
  instrument-danger: var(--ha-color-fill-danger-loud-resting)
```

Dark or light is judged from the theme's own colors: text lighter than the card means
dark. Home Assistant reports a dark mode only for themes that declare one, and many
community themes are one fixed palette, so its answer is only the fallback.

Under a glass theme, one whose `ha-card-background` is see-through, the alert's panel
and the resting buttons are a see-through wash too. A theme can set those washes with
`instrument-inset-glass` and `instrument-raised-glass`.

`color_scheme: dark` or `color_scheme: light` on a card skips the theme's colors and
uses the built-in ones.

## Words

`labels` replaces any of the card's words, for another language or other wording:

```yaml
labels:
  done: fertig
  left: übrig
  done_at: fertig um
  paused_at: Pausiert bei
  offline: Offline
  offline_message: Keine Antwort. Das Gerät ist aus oder nicht im Netz.
  unavailable: Nicht verfügbar
  unavailable_message: Kein Messwert. Das Gerät ist aus, oder die Entität wurde umbenannt.
  confirm: Sicher?
  confirm_again: Nochmal drücken
```

- `done`, `left`, `done_at` and `paused_at` are the words around the bar's numbers:
  "62% done", "48m left", "done 4:05 PM", "Paused at 62%".
- `offline` and `unavailable` are the header's word for a device with no reading, and
  `offline_message` and `unavailable_message` the sentence under it.
- `confirm` is the question a button asks, and `confirm_again` is what a button says
  while it waits for a second press.

Numbers and clock times are written for Home Assistant's language.

## Help

- Something looks wrong, or an idea:
  [open an issue](https://github.com/markmalek/instrument-status-card/issues/new/choose).
- A question, or a dashboard to show:
  [Discussions](https://github.com/markmalek/instrument-status-card/discussions).
- After an update the card looks unchanged: reload the browser tab, or clear the
  companion app's frontend cache (Settings → Companion app → Debugging).

<!-- ha-marketplace:exclude-start -->

## Contributing

See [CONTRIBUTING.md](https://github.com/markmalek/instrument-status-card/blob/main/CONTRIBUTING.md)
for how to build the card, run it against a local Home Assistant and send a change, and
[CHANGELOG.md](https://github.com/markmalek/instrument-status-card/blob/main/CHANGELOG.md)
for what each release changed.

<!-- ha-marketplace:exclude-end -->

## License

[MIT](https://github.com/markmalek/instrument-status-card/blob/main/LICENSE)
