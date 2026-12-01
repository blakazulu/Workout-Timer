/**
 * Steppers - the +/- controls on the setup screen.
 *
 * Each `.stepper-row[data-stepper="<inputId>"]` wraps a hidden number input that the rest
 * of the app (storage, timer, settings panel) keeps reading and writing as before.
 * The row shows a formatted value and two buttons; holding a button repeats.
 * Programmatic writes to `input.value` (e.g. loadSettings) are picked up automatically.
 */

const REPEAT_DELAY_MS = 450;
const REPEAT_INTERVAL_MS = 90;

/** Inputs that hold a duration in seconds (shown as m:ss) */
const TIME_INPUTS = new Set(["duration", "restTime"]);
/** Inputs that hold the countdown beep length (shown as "3s") */
const BEEP_INPUTS = new Set(["alertTime", "alertTimePreset", "alertTimeCustom"]);

/**
 * Format seconds as m:ss
 * @param {number} totalSeconds
 * @returns {string}
 */
export function formatClock(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/**
 * Text shown for an input's value
 * @param {string} inputId
 * @param {number} value
 * @returns {string}
 */
export function formatStepperValue(inputId, value) {
  if (TIME_INPUTS.has(inputId)) return formatClock(value);
  if (BEEP_INPUTS.has(inputId)) return `${value}s`;
  return String(value);
}

/**
 * Step size for an input at a given value. Durations take bigger steps as they grow,
 * so going from 0:30 to 5:00 is a few taps, not fifty.
 * @param {string} inputId
 * @param {number} value - current value
 * @param {number} direction - 1 or -1
 * @returns {number}
 */
export function getStepSize(inputId, value, direction) {
  if (inputId === "duration") {
    // Decide by the value we are stepping away from in the given direction,
    // so 60 -> down goes to 55 and 55 -> up goes to 60 (symmetric).
    const ref = direction > 0 ? value : value - 1;
    if (ref < 60) return 5;
    if (ref < 300) return 15;
    return 30;
  }
  if (inputId === "restTime") return 5;
  return 1;
}

/**
 * Clamp and step a value within an input's min/max
 * @param {string} inputId
 * @param {number} value
 * @param {number} direction
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function stepValue(inputId, value, direction, min, max) {
  const current = Number.isFinite(value) ? value : min;
  const next = current + getStepSize(inputId, current, direction) * direction;
  return Math.min(max, Math.max(min, next));
}

/**
 * Total length of a simple workout: work on every round, rest between rounds only.
 * @param {number} work - seconds
 * @param {number} rest - seconds
 * @param {number} rounds
 * @returns {number} seconds
 */
export function computeWorkoutTotal(work, rest, rounds) {
  const w = Math.max(0, Number(work) || 0);
  const r = Math.max(0, Number(rest) || 0);
  const n = Math.max(1, Math.floor(Number(rounds) || 1));
  return w * n + r * (n - 1);
}

const valueDescriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");

/**
 * Re-render a row whenever its input's value is set from code
 * @param {HTMLInputElement} input
 * @param {Function} onChange
 */
function watchValue(input, onChange) {
  Object.defineProperty(input, "value", {
    configurable: true,
    get() {
      return valueDescriptor.get.call(this);
    },
    set(v) {
      valueDescriptor.set.call(this, v);
      onChange();
    }
  });
}

function readInt(input) {
  return parseInt(valueDescriptor.get.call(input), 10);
}

/**
 * Wire one stepper row
 * @param {HTMLElement} row
 * @param {Function} onAnyChange - called after any value change
 */
function initRow(row, onAnyChange) {
  const inputId = row.dataset.stepper;
  const input = document.getElementById(inputId);
  const display = row.querySelector("[data-stepper-display]");
  const buttons = row.querySelectorAll("[data-step-dir]");
  if (!input || !display) return;

  const min = Number(input.min);
  const max = Number(input.max);

  const render = () => {
    const raw = readInt(input);
    const value = Number.isFinite(raw) ? Math.min(max, Math.max(min, raw)) : min;
    display.textContent = formatStepperValue(inputId, value);
    buttons.forEach((btn) => {
      const dir = Number(btn.dataset.stepDir);
      btn.disabled = dir < 0 ? value <= min : value >= max;
    });
    onAnyChange();
  };

  const step = (direction) => {
    const next = stepValue(inputId, readInt(input), direction, min, max);
    if (next === readInt(input)) return false;
    input.value = String(next);
    input.dispatchEvent(new Event("input", {bubbles: true}));
    input.dispatchEvent(new Event("change", {bubbles: true}));
    return true;
  };

  buttons.forEach((btn) => {
    const direction = Number(btn.dataset.stepDir);
    let delayTimer = null;
    let repeatTimer = null;
    let firedByPointer = false;

    const stopRepeat = () => {
      clearTimeout(delayTimer);
      clearInterval(repeatTimer);
      delayTimer = null;
      repeatTimer = null;
    };

    btn.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      firedByPointer = true;
      step(direction);
      stopRepeat();
      delayTimer = setTimeout(() => {
        repeatTimer = setInterval(() => {
          if (!step(direction)) stopRepeat();
        }, REPEAT_INTERVAL_MS);
      }, REPEAT_DELAY_MS);
    });

    ["pointerup", "pointerleave", "pointercancel"].forEach((type) => btn.addEventListener(type, stopRepeat));

    // Keyboard (Enter/Space) produces a click without a pointerdown
    btn.addEventListener("click", () => {
      if (firedByPointer) {
        firedByPointer = false;
        return;
      }
      step(direction);
    });
  });

  watchValue(input, render);
  input.addEventListener("input", render);
  render();
}

/**
 * Update the "Total workout" figure and which quick preset chip is lit
 */
function renderSummary() {
  const duration = document.getElementById("duration");
  const rest = document.getElementById("restTime");
  const reps = document.getElementById("repetitions");
  const total = document.getElementById("workoutTotal");
  if (!duration || !rest || !reps) return;

  const work = readInt(duration);
  const restS = readInt(rest);
  const rounds = readInt(reps);
  if (total) total.textContent = formatClock(computeWorkoutTotal(work, restS, rounds));

  const key = `${work},${restS},${rounds}`;
  document.querySelectorAll("[data-quick-preset]").forEach((chip) => {
    const on = chip.dataset.quickPreset === key;
    chip.classList.toggle("is-on", on);
    chip.setAttribute("aria-pressed", String(on));
  });
}

/**
 * Apply a "work,rest,rounds" quick preset to the simple inputs
 * @param {string} spec
 */
function applyQuickPreset(spec) {
  const [work, rest, rounds] = spec.split(",").map(Number);
  const pairs = [["duration", work], ["restTime", rest], ["repetitions", rounds]];
  pairs.forEach(([id, value]) => {
    const input = document.getElementById(id);
    if (!input || !Number.isFinite(value)) return;
    input.value = String(value);
    input.dispatchEvent(new Event("input", {bubbles: true}));
    input.dispatchEvent(new Event("change", {bubbles: true}));
  });
}

/**
 * Initialise every stepper row and the quick preset chips on the page
 */
export function initSteppers() {
  document.querySelectorAll(".stepper-row[data-stepper]").forEach((row) => initRow(row, renderSummary));
  document.querySelectorAll("[data-quick-preset]").forEach((chip) => {
    chip.addEventListener("click", () => applyQuickPreset(chip.dataset.quickPreset));
  });
  renderSummary();
}
