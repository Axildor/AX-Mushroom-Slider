import {
  css,
  CSSResultGroup,
  html,
  LitElement,
  nothing,
  PropertyValues,
  TemplateResult,
} from "lit";
import { customElement, property, query, state } from "lit/decorators.js";
import { classMap } from "lit/directives/class-map.js";
import { styleMap } from "lit/directives/style-map.js";
import "hammerjs";

export const DEFAULT_SLIDER_THRESHOLD = 10;

/**
 * How far the value travels per unit of finger travel along the track.
 * 1 = 1:1 (a full sweep of the track moves the value across the whole range),
 * 0.8 = slightly finer than 1:1. Overridable per slider from card_mod with
 * `--slider-speed`.
 */
export const DEFAULT_SLIDER_SPEED = 0.8;

/**
 * A single pointer move may never shift the value by more than this fraction of the
 * range. Guards against a bad measurement (zero-width track, hidden card, a stray
 * synthetic event) teleporting the value to max - which on a volume slider is loud.
 * Real drags produce a few percent per event, nowhere near this.
 */
const MAX_STEP_FRACTION = 0.6;

const getCssNumber = (element: any, name: string, fallback: number): number => {
  if (!element) return fallback;
  const raw = window.getComputedStyle(element).getPropertyValue(name);
  const parsed = parseFloat(raw);
  return isNaN(parsed) ? fallback : parsed;
};

export const getSliderThreshold = (element: any): number =>
  getCssNumber(element, "--slider-threshold", DEFAULT_SLIDER_THRESHOLD);

export const getSliderSpeed = (element: any): number =>
  getCssNumber(element, "--slider-speed", DEFAULT_SLIDER_SPEED);

/**
 * Pointer position as a fraction of the track, clamped to 0..1, or undefined when the
 * track cannot be measured.
 *
 * Measured against the track element's own box (`rect.width`) rather than
 * `e.target.clientWidth`:
 *  - `e.target` can be a descendant (Hammer resolves it from the source event), and a
 *    descendant's box is not the track;
 *  - `clientWidth` is reported in unzoomed layout pixels, so any card using CSS `zoom`
 *    made the ratio wrong by exactly the zoom factor. `rect.width` follows the zoom.
 */
const getRatioFromEvent = (
  e: HammerInput,
  element: HTMLElement | undefined
): number | undefined => {
  if (!element) return undefined;
  const rect = element.getBoundingClientRect();
  if (!isFinite(rect.width) || rect.width < 1) return undefined;
  const ratio = (e.center.x - rect.left) / rect.width;
  if (!isFinite(ratio)) return undefined;
  return Math.min(Math.max(ratio, 0), 1);
};

const isTapEnabled = (element: any): boolean => {
  if (!element) return true;
  const raw = window
    .getComputedStyle(element)
    .getPropertyValue("--slider-tap")
    .trim()
    .toLowerCase();
  return raw !== "none" && raw !== "off" && raw !== "0";
};

@customElement("mushroom-slider")
export class SliderItem extends LitElement {
  @property({ type: Boolean }) public disabled: boolean = false;

  @property({ type: Boolean }) public inactive: boolean = false;

  @property({ type: Boolean, attribute: "show-active" })
  public showActive?: boolean;

  @property({ type: Boolean, attribute: "show-indicator" })
  public showIndicator?: boolean;

  @property({ attribute: false, type: Number, reflect: true })
  public value?: number;

  @property({ type: Number })
  public step: number = 1;

  @property({ type: Number })
  public min: number = 0;

  @property({ type: Number })
  public max: number = 100;

  private _mc?: HammerManager;

  @state() controlled: boolean = false;

  /**
   * Value shown while a gesture is in progress. Keeps the fill under the finger even
   * when the entity's state (and therefore `value`) lags behind the service call.
   */
  @state() controlValue: number = 0;

  private gestureStartValue: number = 0;

  private gestureStartRatio: number = 0;

  valueToPercentage(value: number) {
    return (value - this.min) / (this.max - this.min);
  }

  percentageToValue(value: number) {
    return (this.max - this.min) * value + this.min;
  }

  protected firstUpdated(changedProperties: PropertyValues): void {
    super.firstUpdated(changedProperties);
    this.setupListeners();
  }

  connectedCallback(): void {
    super.connectedCallback();
    this.setupListeners();
  }

  disconnectedCallback(): void {
    super.disconnectedCallback();
    this.destroyListeners();
  }

  @query("#slider")
  private slider;

  /**
   * Keep the value inside min..max.
   *
   * No artificial floor above min: the light brightness control already passes
   * `min=1` so dragging to the bottom dims the bulb instead of switching it off, while
   * a volume slider needs to be able to reach 0 by dragging or by tapping the start of
   * the track.
   */
  private clampToRange(value: number): number {
    return Math.min(Math.max(value, this.min), this.max);
  }

  /** Value the current pointer position moves the slider to, or undefined if unmeasurable. */
  private valueFromGesture(e: HammerInput): number | undefined {
    const ratio = getRatioFromEvent(e, this.slider);
    if (ratio === undefined) return undefined;

    const range = this.max - this.min;
    const speed = getSliderSpeed(this.slider);
    const current = this.value ?? this.min;
    let next =
      this.gestureStartValue + range * (ratio - this.gestureStartRatio) * speed;

    // No single move may cross more than MAX_STEP_FRACTION of the range.
    const guard = range * MAX_STEP_FRACTION;
    if (next > current + guard) next = current + guard;
    if (next < current - guard) next = current - guard;

    return this.clampToRange(next);
  }

  setupListeners() {
    if (this.slider && !this._mc) {
      const threshold = getSliderThreshold(this.slider);
      this._mc = new Hammer.Manager(this.slider, { touchAction: "pan-y" });
      this._mc.add(
        new Hammer.Pan({
          threshold,
          direction: Hammer.DIRECTION_ALL,
          enable: true,
        })
      );

      this._mc.add(new Hammer.Tap({ event: "singletap" }));

      this._mc.on("panstart", (e) => {
        if (this.disabled) return;
        this.controlled = true;
        this.gestureStartValue = this.value ?? this.min;
        this.controlValue = this.gestureStartValue;
        // Anchor the gesture where the finger landed. If the track cannot be measured
        // at this instant, anchor it at the current value instead of at 0, so the first
        // move cannot produce a huge delta.
        this.gestureStartRatio =
          getRatioFromEvent(e, this.slider) ??
          this.valueToPercentage(this.gestureStartValue);
      });
      this._mc.on("pancancel", () => {
        this.controlled = false;
        if (!this.disabled) {
          this.value = this.gestureStartValue;
          this.controlValue = this.gestureStartValue;
        }
        this.dispatchEvent(
          new CustomEvent("current-change", {
            detail: {
              value: undefined,
            },
          })
        );
      });
      this._mc.on("panmove", (e) => {
        if (this.disabled) return;
        const next = this.valueFromGesture(e);
        // Unmeasurable track: hold the last value rather than jumping anywhere.
        if (next === undefined) return;
        this.value = next;
        this.controlValue = next;
        this.dispatchEvent(
          new CustomEvent("current-change", {
            detail: {
              value: Math.round(next / this.step) * this.step,
            },
          })
        );
      });
      this._mc.on("panend", () => {
        this.controlled = false;
        if (!this.disabled) {
          // Commit what the drag actually produced. Re-reading the pointer on release is
          // what makes a slider jump on lift.
          this.value =
            Math.round(this.controlValue / this.step) * this.step;
          this.value = this.clampToRange(this.value);
          this.controlValue = this.value;
        }
        this.dispatchEvent(
          new CustomEvent("current-change", {
            detail: {
              value: undefined,
            },
          })
        );
        if (this.disabled) return;
        this.dispatchEvent(
          new CustomEvent("change", {
            detail: {
              value: this.value,
            },
          })
        );
      });

      this._mc.on("singletap", (e) => {
        if (this.disabled) return;
        // Absolute jump to the tapped position. Disable per slider with
        // `--slider-tap: none` where an accidental edge tap is unacceptable
        // (a volume slider, for example).
        if (!isTapEnabled(this.slider)) return;
        const ratio = getRatioFromEvent(e, this.slider);
        if (ratio === undefined) return;
        this.value = Math.round(
          this.clampToRange(this.percentageToValue(ratio)) / this.step
        ) * this.step;
        this.value = this.clampToRange(this.value);
        this.controlValue = this.value;
        this.dispatchEvent(
          new CustomEvent("change", {
            detail: {
              value: this.value,
            },
          })
        );
      });
    }
  }

  destroyListeners() {
    if (this._mc) {
      this._mc.destroy();
      this._mc = undefined;
    }
  }

  protected render(): TemplateResult {
    return html`
      <div
        class=${classMap({
          container: true,
          inactive: this.inactive || this.disabled,
          controlled: this.controlled,
        })}
      >
        <div
          id="slider"
          class="slider"
          style=${styleMap({
            "--value": `${this.valueToPercentage(
              this.controlled ? this.controlValue : this.value ?? 0
            )}`,
          })}
        >
          <div class="slider-track-background"></div>
          ${this.showActive
            ? html`<div class="slider-track-active"></div>`
            : nothing}
          ${this.showIndicator
            ? html`<div class="slider-track-indicator"></div>`
            : nothing}
        </div>
      </div>
    `;
  }

  static get styles(): CSSResultGroup {
    return css`
      :host {
        --main-color: rgba(var(--rgb-secondary-text-color), 1);
        --bg-gradient: none;
        --bg-color: rgba(var(--rgb-secondary-text-color), 0.2);
        --main-color-inactive: rgb(var(--rgb-disabled));
        --bg-color-inactive: rgba(var(--rgb-disabled), 0.2);
      }
      .container {
        display: flex;
        flex-direction: row;
        height: var(--control-height);
      }
      .slider {
        position: relative;
        height: 100%;
        width: 100%;
        border-radius: var(--control-border-radius);
        transform: translateZ(0);
        overflow: hidden;
        cursor: pointer;
      }
      .slider * {
        pointer-events: none;
      }
      .slider .slider-track-background {
        position: absolute;
        top: 0;
        left: 0;
        height: 100%;
        width: 100%;
        background-color: var(--bg-color);
        background-image: var(--gradient);
      }
      .slider .slider-track-active {
        position: absolute;
        top: 0;
        left: 0;
        height: 100%;
        width: 100%;
        transform: scale3d(var(--value, 0), 1, 1);
        transform-origin: left;
        background-color: var(--main-color);
        transition: transform 180ms ease-in-out;
      }
      .slider .slider-track-indicator {
        position: absolute;
        top: 0;
        bottom: 0;
        left: calc(var(--value, 0) * (100% - 10px));
        width: 10px;
        border-radius: 3px;
        background-color: white;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
        transition: left 180ms ease-in-out;
      }
      .slider .slider-track-indicator:after {
        display: block;
        content: "";
        background-color: var(--main-color);
        position: absolute;
        top: 0;
        left: 0;
        bottom: 0;
        right: 0;
        margin: auto;
        height: 20px;
        width: 2px;
        border-radius: 1px;
      }
      .inactive .slider .slider-track-background {
        background-color: var(--bg-color-inactive);
        background-image: none;
      }
      .inactive .slider .slider-track-indicator:after {
        background-color: var(--main-color-inactive);
      }
      .inactive .slider .slider-track-active {
        background-color: var(--main-color-inactive);
      }
      .controlled .slider .slider-track-active {
        transition: none;
      }
      .controlled .slider .slider-track-indicator {
        transition: none;
      }
    `;
  }
}
