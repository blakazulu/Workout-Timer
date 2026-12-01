/**
 * Run view - the parts of the running screen that are derived from timer state:
 * phase label, ring progress, "Next:" line, and the page-level state classes
 * (workout-active, is-paused, is-resting) the Pulse styles key off.
 *
 * Pure helpers are exported for tests; `updateRunView(timer)` is called from Timer.updateDisplay().
 */

import {getSegmentType, SEGMENT_CATEGORIES} from "../modules/plans/segment-types.js";
import {formatClock} from "./steppers.js";

/** Short labels for each segment category */
const CATEGORY_LABELS = {
  [SEGMENT_CATEGORIES.PREPARATION]: "Warm-up",
  [SEGMENT_CATEGORIES.WORK]: "Work",
  [SEGMENT_CATEGORIES.REST]: "Rest",
  [SEGMENT_CATEGORIES.ROUNDS]: "Round",
  [SEGMENT_CATEGORIES.TRAINING_SPECIFIC]: "Work",
  [SEGMENT_CATEGORIES.COMPLETION]: "Cool-down"
};

/**
 * Is this the Quick Start plan (work/rest rounds built from the setup screen)?
 * Its segments are generated as "hiit-work" / "complete-rest" pairs.
 * @param {Object} t - timer
 * @returns {boolean}
 */
export function isQuickStartRun(t) {
  if (!t.isSegmentMode || !t.planSegments) return true;
  return t.planSegments.every((s) => s.type === "hiit-work" || s.type === "complete-rest");
}

/**
 * Is a plan segment a rest/recovery block?
 * @param {Object|null} segment
 * @returns {boolean}
 */
export function isRestSegment(segment) {
  if (!segment) return false;
  return getSegmentType(segment.type)?.category === SEGMENT_CATEGORIES.REST;
}

/**
 * Length in seconds of the phase that is currently counting down
 * @param {Object} t - timer
 * @returns {number}
 */
export function getPhaseLength(t) {
  if (t.isSegmentMode && t.planSegments) {
    const seg = t.getCurrentSegment?.();
    return seg ? Number(seg.duration) || 0 : 0;
  }
  return Number(t.isResting ? t.restTime : t.duration) || 0;
}

/**
 * Fraction of the current phase already elapsed, 0..1
 * @param {number} remaining
 * @param {number} length
 * @returns {number}
 */
export function getElapsedFraction(remaining, length) {
  if (!(length > 0)) return 0;
  const f = 1 - remaining / length;
  return Math.min(1, Math.max(0, f));
}

/**
 * Phase label shown above the dial
 * @param {Object} t - timer
 * @returns {string}
 */
export function getPhaseLabel(t) {
  if (t.isSegmentMode && t.planSegments) {
    const seg = t.getCurrentSegment?.();
    if (!seg) return "Workout";
    return CATEGORY_LABELS[getSegmentType(seg.type)?.category] ?? seg.name ?? "Workout";
  }
  return t.isResting ? "Rest" : "Work";
}

/**
 * Progress text on the right of the run header: "Round 2 / 8" or "Block 3 / 9"
 * @param {Object} t - timer
 * @returns {string}
 */
export function getProgressLabel(t) {
  if (t.isSegmentMode && t.planSegments) {
    const i = Math.max(0, t.currentSegmentIndex);
    if (isQuickStartRun(t)) {
      const isWork = (s) => s.type === "hiit-work";
      const total = t.planSegments.filter(isWork).length;
      // Rounds finished so far, plus the one in progress (a rest belongs to the round before it)
      const done = t.planSegments.slice(0, i + 1).filter(isWork).length;
      return `Round ${Math.max(1, done)} / ${total}`;
    }
    return `Block ${i + 1} / ${t.planSegments.length}`;
  }
  return `Round ${t.currentRep} / ${t.repetitions}`;
}

/**
 * Whether the screen should use the rest color
 * @param {Object} t - timer
 * @returns {boolean}
 */
export function isRestPhase(t) {
  if (t.isSegmentMode && t.planSegments) return isRestSegment(t.getCurrentSegment?.());
  return !!t.isResting;
}

/**
 * "Next:" text, or "" when there is nothing to say
 * @param {Object} t - timer
 * @returns {string}
 */
export function getNextLabel(t) {
  if (t.isSegmentMode && t.planSegments) {
    const next = t.planSegments[t.currentSegmentIndex + 1];
    if (!next) return "Finish";
    // Quick Start names ("Rest - Round 1") repeat the round shown above; use the short label there
    const label = isQuickStartRun(t)
      ? (CATEGORY_LABELS[getSegmentType(next.type)?.category] ?? next.name)
      : next.name;
    return `${label} ${formatClock(next.duration)}`;
  }
  if (t.isResting) {
    return `Round ${t.currentRep + 1} - Work ${formatClock(t.duration)}`;
  }
  if (t.currentRep >= t.repetitions) return "Finish";
  return t.restTime > 0 ? `Rest ${formatClock(t.restTime)}` : `Round ${t.currentRep + 1}`;
}

/**
 * Render the running screen from timer state
 * @param {Object} t - timer instance
 */
export function updateRunView(t) {
  const display = t.timerDisplay ?? document.getElementById("timerDisplay");
  if (!display) return;

  const body = document.body;
  const active = !display.classList.contains("hidden");
  body.classList.toggle("workout-active", active);
  body.classList.toggle("is-paused", active && !t.isRunning);
  body.classList.toggle("is-resting", active && isRestPhase(t));

  const phaseTag = document.getElementById("phaseTag");
  if (phaseTag) phaseTag.textContent = getPhaseLabel(t);

  const progress = document.getElementById("runProgress");
  if (progress) progress.textContent = active ? getProgressLabel(t) : "";

  // Built plans show their segment list; Quick Start just shows "Next:"
  display.classList.toggle("is-plan-run", active && !isQuickStartRun(t));

  const nextEl = document.getElementById("timerNext");
  if (nextEl) {
    const next = active ? getNextLabel(t) : "";
    nextEl.textContent = "";
    if (next) {
      nextEl.append("Next: ");
      const b = document.createElement("b");
      b.textContent = next;
      nextEl.append(b);
    }
  }

  const ring = document.getElementById("timerRing");
  if (ring) {
    const fraction = getElapsedFraction(t.currentTime, getPhaseLength(t));
    // A new phase jumps back to a full ring; don't animate that jump backwards
    const previous = Number(ring.dataset.fraction ?? 0);
    ring.classList.toggle("no-transition", fraction < previous);
    ring.dataset.fraction = String(fraction);
    ring.style.setProperty("--dial-progress", String(fraction));
  }
}
