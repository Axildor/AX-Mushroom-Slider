[![GitHub Release](https://img.shields.io/github/v/release/Axildor/AX-Mushroom-Slider?style=flat-square)](https://github.com/Axildor/AX-Mushroom-Slider/releases)
[![HACS Status](https://img.shields.io/badge/HACS-Custom-orange.svg?style=flat-square)](https://github.com/hacs/integration)
[![Build](https://img.shields.io/github/actions/workflow/status/Axildor/AX-Mushroom-Slider/build.yml?branch=main&label=Build&style=flat-square)](https://github.com/Axildor/AX-Mushroom-Slider/actions/workflows/build.yml)
[![Mushroom](https://img.shields.io/badge/mushroom-5.3.0-blue?style=flat-square)](https://github.com/piitaya/lovelace-mushroom)
[![Buy me a tea](https://img.shields.io/badge/Buy_me_a_tea-☕-FF5E5B?style=flat-square&logo=ko-fi&logoColor=white)](https://ko-fi.com/axildor)

# 🍄 AX Mushroom Slider

Sliders you can **grab anywhere and slide**.

A fork of [Mushroom](https://github.com/piitaya/lovelace-mushroom) where the shared slider
behaves like a physical fader instead of a jump-to-tap bar: touch down anywhere on the
track, the value stays where it is, and moving your finger trims it. Built for wall
tablets, phones, and anyone who has tried to set a volume to 20% on a touch screen and
got 100% instead.

Everything else is Mushroom, unchanged — same cards, same editors, same element names,
same look.

| | |
|---|---|
| **Base** | Mushroom 5.3.0 |
| **This release** | 5.3.0.2 |
| **Licence** | Apache-2.0, inherited from Mushroom |
| **Install** | [HACS](https://hacs.xyz) custom repository, or manual (`mushroom.js`) |

---

## Table of Contents

- [What is different](#what-is-different)
- [Installation](#installation)
- [Tuning the slider](#tuning-the-slider)
- [Usage](#usage)
- [Versioning](#versioning)
- [Development](#development)
- [Troubleshooting](#troubleshooting)
- [Credits](#credits)
- [Support the Project](#-support-the-project)
- [License](#license)

---

## What is different

Only the slider component. `src/shared/slider.ts` and three theme variables — the whole
diff against upstream 5.3.0 is four files.

### Hold and slide

- **Pan is relative.** Touch down records the current value and where the finger landed.
  Moving applies the finger's *delta* to that value. Grabbing the middle of a slider no
  longer throws a light to 50% or a volume to half.
- **Tap is absolute.** A clean tap still jumps to the tapped position — that is the fast
  way to cross a large distance on purpose.
- **The value moves while you drag.** It is pushed to the card as you go (throttled to
  130 ms), so the volume or the bulb follows your finger instead of waiting for you to
  let go, and it is committed from what the drag produced rather than re-read from the
  release event, so nothing snaps on lift.
- **Both ends are always reachable.** The track that is left in the direction of travel
  is mapped onto the range that is left in that direction, so dragging to either end of
  the track always lands on min or max, wherever the gesture started. With a fixed rate
  anchored at the grab point, a drag started 40% along the track could only ever reach
  40% of the remaining range, which is what made a slider feel stuck.

### Fixes that came with it

- **Zoomed cards no longer overshoot to 100%.** The pointer position is measured against
  the track's own box (`rect.width`) instead of `e.target.clientWidth`. `e.target` can
  resolve to a descendant, whose box is not the track, and `clientWidth` is reported in
  unzoomed layout pixels — so any card using CSS `zoom` measured the ratio wrong by
  exactly the zoom factor.
- **A bad measurement cannot teleport a slider.** One pointer move cannot cross more than
  60% of the range, and a track that cannot be measured (zero width, card hidden
  mid-gesture) holds the last value instead of dividing by zero.

### Deliberately unchanged

Card layouts, editors, icons, colours, theme variables, all 18 cards and the template
badge. If a Mushroom configuration works upstream, it works here.

---

## Installation

**This fork replaces Mushroom.** It registers the same custom elements
(`mushroom-light-card`, `mushroom-slider`, …) from the same `mushroom.js` filename, so it
must not be installed alongside upstream Mushroom — one or the other, never both.

If upstream Mushroom is installed, remove it first: HACS → Mushroom → ⋮ → **Remove**. The
dashboards are not touched, because the card types keep their names.

### HACS (Recommended)

1. HACS → ⋮ (top right) → **Custom repositories**
2. Repository: `https://github.com/Axildor/AX-Mushroom-Slider`
3. Category: **Dashboard** (Lovelace)
4. Add it, open the new entry, **Download**

[![Open your Home Assistant instance and add this repository to HACS.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Axildor&repository=AX-Mushroom-Slider&category=plugin)

### Manual

1. Download `mushroom.js` from the [latest release](https://github.com/Axildor/AX-Mushroom-Slider/releases).
2. Put it in `config/www/`.
3. Add the resource:
   - **UI:** _Settings_ → _Dashboards_ → ⋮ → _Resources_ → _Add resource_ →
     URL `/local/mushroom.js`, type **JavaScript module**. (Enable _Advanced Mode_ in your
     user profile if the menu is hidden.)
   - **YAML:**
     ```yaml
     resources:
       - url: /local/mushroom.js
         type: module
     ```

### Updating

HACS → the repository → ⋮ → **Redownload**. The version scheme is below; `5.3.0.2` sorts
above `5.3.0.1`, so ordinary updates just work.

---

## Tuning the slider

Three theme variables, declared in the theme layer, so they reach **every card that
renders a slider** — brightness, colour temperature, volume, cover position, cover tilt,
fan percentage, number and humidifier.

Set them once in your theme's `variables:` block (Home Assistant adds the `--`):

```yaml
your_theme:
  variables:
    mush-slider-speed: 1
```

| variable | default | effect |
|---|---|---|
| `--mush-slider-speed` | `1` | `1` maps the remaining track onto the remaining range. Below `1` is a precision mode — the value moves slower than the finger, and cannot cross the whole span in one gesture. Above `1` is faster than the finger. |
| `--mush-slider-tap` | `on` | `none` disables the absolute tap everywhere. Useful where an accidental edge tap is expensive — a volume slider, for example. |
| `--mush-slider-threshold` | `10` | Pixels of movement before a drag starts (upstream). |

### Per card

Override a single card by setting the component variables, **not** the `--mush-*` names —
those are resolved once on the card host, while `--slider-*` is read by the slider itself:

```yaml
type: custom:mushroom-media-player-card
entity: media_player.office
card_mod:
  style: |
    mushroom-slider {
      --slider-speed: 0.5;
      --slider-tap: none;
    }
```

---

## Usage

Cards are configured in the dashboard editor like any other card: _Edit Dashboard_ → add
a card → pick one of the **Custom: Mushroom** entries.

### Cards

- 🚨 [Alarm card](docs/cards/alarm-control-panel.md)
- 🔔 [Chips card](docs/cards/chips.md)
- 🌡 [Climate card](docs/cards/climate.md)
- 🪟 [Cover card](docs/cards/cover.md)
- 🪄 [Entity card](docs/cards/entity.md)
- 🕳 [Empty card](docs/cards/empty.md)
- 💨 [Fan card](docs/cards/fan.md)
- 💧 [Humidifier card](docs/cards/humidifier.md)
- 💡 [Light card](docs/cards/light.md)
- 🔒 [Lock card](docs/cards/lock.md)
- 📺 [Media card](docs/cards/media-player.md)
- 🔢 [Number card](docs/cards/number.md)
- 🙋 [Person card](docs/cards/person.md)
- 📑 [Select card](docs/cards/select.md)
- 🛠 [Template card](docs/cards/template.md)
- ✏️ [Title card](docs/cards/title.md)
- 📦 [Update card](docs/cards/update.md)
- 🧹 [Vacuum card](docs/cards/vacuum.md)

Legacy, not in the picker but still usable:
[Legacy Template card](docs/cards/legacy-template.md).

A [template badge](docs/badges/template.md) is available on Home Assistant 2024.8 and
later.

### Themes

Mushroom works without a theme. [Mushroom
Themes](https://github.com/piitaya/lovelace-mushroom-themes) is the usual companion; the
[Home Assistant theme
documentation](https://www.home-assistant.io/integrations/frontend/#defining-themes)
covers the rest.

---

## Versioning

The fork tracks the Mushroom version and puts its own revision after it:

| tag | meaning |
|---|---|
| `5.3.0.1` | Mushroom 5.3.0, fork revision 1 |
| `5.3.0.2` | Mushroom 5.3.0, fork revision 2 |
| `5.3.1.1` | Mushroom 5.3.1, fork revision 1 |

The first three parts always match the upstream release this build is based on, so it is
obvious at a glance how far behind upstream a given fork release is.

---

## Development

```sh
npm install
npm start          # dev server on :4000, watch build
npm run build      # dist/mushroom.js
npm run start:hass # throwaway Home Assistant in docker on :8123
```

`npm ci && npx tsc --noEmit && npm run build` is the sequence CI runs, if you want to
check a change before opening a PR.

---

## Troubleshooting

### I don't see the latest changes

1. HACS → the repository → ⋮ → **Redownload**, and make sure the version shown is the one
   you expect.
2. Hard-refresh the browser (the resource is cached hard): Ctrl/Cmd+Shift+R, or clear site
   data for Home Assistant.
3. Confirm in the browser console that only one `mushroom.js` is loaded. Two copies — the
   fork and upstream — produce unpredictable card behaviour.

### The slider still jumps, or cannot reach the end

Check, in this order:

- `--mush-slider-speed` is not below `1` on that card — below `1` is a precision mode,
  and a single gesture cannot cross the whole span.
- `--slider-tap: none` is set on cards where an edge tap is expensive.
- Nothing else defines `--slider-speed` on an ancestor that would win over your theme.

### My card-mod configuration doesn't work

Card-mod support is best-effort in both this fork and upstream. Upstream's [state of card
mod support](https://github.com/piitaya/lovelace-mushroom/issues/1366) explains the
constraints.

---

## Credits

This project is a thin layer of changes on top of other people's work, and it would not
exist without them.

- **[Mushroom](https://github.com/piitaya/lovelace-mushroom)** by
  [piitaya](https://github.com/piitaya) — the entire card collection, the design language,
  the editors, the theme system. This fork is 5.3.0 plus one component. If you find this
  useful, support belongs upstream too: [piitaya on GitHub
  Sponsors](https://github.com/sponsors/piitaya).
- **[lovelace-mushroom-better-sliders](https://github.com/phischdev/lovelace-mushroom-better-sliders)**
  by [phischdev](https://github.com/phischdev) — the original "hold and slide" idea for
  Mushroom sliders, which this fork grew out of.
- Design inspiration: [7ahang's work](https://www.behance.net/gallery/88433905/Redesign-Smart-Home)
  on Behance and [UI Lovelace
  Minimalist](https://ui-lovelace-minimalist.github.io/UI/).
- Translations ship unmodified from Mushroom.

If something is broken in a card that is not a slider,
[upstream's issue tracker](https://github.com/piitaya/lovelace-mushroom/issues) is the
right place, not this one.

---

## ☕ Support the Project

If AX Mushroom Slider saves you from one more accidental 100% volume, you can buy me a
tea:

[![Buy me a tea](https://img.shields.io/badge/Buy_me_a_tea-☕-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white)](https://ko-fi.com/axildor)

---

## License

Apache License 2.0 — inherited unchanged from
[Mushroom](https://github.com/piitaya/lovelace-mushroom), which is Apache-2.0. The full
text is in [LICENSE](LICENSE); keep the licence and attribution intact if you
redistribute this.
