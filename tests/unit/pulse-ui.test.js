/**
 * Unit tests for the Pulse UI helpers:
 * steppers (formatting, step sizes, totals), run view (phase, ring, next-up),
 * music pill (player state mirroring) and the hold-to-confirm button.
 */

import {expect, test} from "@playwright/test";

test.describe("Steppers - pure helpers", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
    await page.evaluate(async () => {
      window.__steppers = await import("/src/js/ui/steppers.js");
    });
  });

  test("formats durations as m:ss and beeps as seconds", async ({page}) => {
    const r = await page.evaluate(() => {
      const {formatClock, formatStepperValue} = window.__steppers;
      return {
        zero: formatClock(0),
        thirty: formatClock(30),
        ninety: formatClock(90),
        hour: formatClock(3600),
        negative: formatClock(-5),
        nan: formatClock("abc"),
        work: formatStepperValue("duration", 45),
        rest: formatStepperValue("restTime", 0),
        rounds: formatStepperValue("repetitions", 8),
        beeps: formatStepperValue("alertTimePreset", 3)
      };
    });
    expect(r).toEqual({
      zero: "0:00", thirty: "0:30", ninety: "1:30", hour: "60:00", negative: "0:00", nan: "0:00",
      work: "0:45", rest: "0:00", rounds: "8", beeps: "3s"
    });
  });

  test("duration steps grow with the value and are symmetric at the boundaries", async ({page}) => {
    const r = await page.evaluate(() => {
      const {stepValue} = window.__steppers;
      return {
        up55: stepValue("duration", 55, 1, 5, 3600),
        down60: stepValue("duration", 60, -1, 5, 3600),
        up60: stepValue("duration", 60, 1, 5, 3600),
        down75: stepValue("duration", 75, -1, 5, 3600),
        up300: stepValue("duration", 300, 1, 5, 3600),
        down300: stepValue("duration", 300, -1, 5, 3600),
        floor: stepValue("duration", 5, -1, 5, 3600),
        ceiling: stepValue("duration", 3590, 1, 5, 3600),
        rest: stepValue("restTime", 10, -1, 0, 300),
        restFloor: stepValue("restTime", 0, -1, 0, 300),
        rounds: stepValue("repetitions", 99, 1, 1, 99),
        nan: stepValue("repetitions", NaN, 1, 1, 99)
      };
    });
    expect(r).toEqual({
      up55: 60, down60: 55, up60: 75, down75: 60, up300: 330, down300: 285,
      floor: 5, ceiling: 3600, rest: 5, restFloor: 0, rounds: 99, nan: 2
    });
  });

  test("workout total has no rest after the last round", async ({page}) => {
    const r = await page.evaluate(() => {
      const {computeWorkoutTotal} = window.__steppers;
      return [
        computeWorkoutTotal(30, 10, 8),
        computeWorkoutTotal(30, 10, 1),
        computeWorkoutTotal(60, 0, 10),
        computeWorkoutTotal("x", 10, 0)
      ];
    });
    expect(r).toEqual([310, 30, 600, 0]);
  });
});

test.describe("Steppers - on the setup screen", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForSelector("#app-loader.hidden", {state: "attached", timeout: 10000}).catch(() => {});
  });

  test("plus and minus change the hidden input and the shown value", async ({page}) => {
    const row = page.locator('.stepper-row[data-stepper="repetitions"]');
    const before = Number(await page.locator("#repetitions").inputValue());
    await row.locator('[data-step-dir="1"]').click();
    await expect(page.locator("#repetitions")).toHaveValue(String(before + 1));
    await expect(row.locator("[data-stepper-display]")).toHaveText(String(before + 1));
    await row.locator('[data-step-dir="-1"]').click();
    await expect(page.locator("#repetitions")).toHaveValue(String(before));
  });

  test("values set from code are shown, and the total follows", async ({page}) => {
    await page.evaluate(() => {
      document.getElementById("duration").value = "90";
      document.getElementById("restTime").value = "15";
      document.getElementById("repetitions").value = "4";
    });
    await expect(page.locator('.stepper-row[data-stepper="duration"] [data-stepper-display]')).toHaveText("1:30");
    await expect(page.locator("#workoutTotal")).toHaveText("6:45");
  });

  test("quick preset fills work, rest and rounds and lights its chip", async ({page}) => {
    const chip = page.locator('[data-quick-preset="20,10,8"]');
    await chip.click();
    await expect(page.locator("#duration")).toHaveValue("20");
    await expect(page.locator("#restTime")).toHaveValue("10");
    await expect(page.locator("#repetitions")).toHaveValue("8");
    await expect(chip).toHaveClass(/is-on/);
    await expect(page.locator("#workoutTotal")).toHaveText("3:50");
  });

  test("minus is disabled at the minimum", async ({page}) => {
    await page.evaluate(() => {
      document.getElementById("restTime").value = "0";
    });
    await expect(page.locator('.stepper-row[data-stepper="restTime"] [data-step-dir="-1"]')).toBeDisabled();
  });
});

test.describe("Run view - pure helpers", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
    await page.evaluate(async () => {
      window.__runView = await import("/src/js/ui/run-view.js");
    });
  });

  test("simple mode: phase label, length, next-up", async ({page}) => {
    const r = await page.evaluate(() => {
      const {getPhaseLabel, getPhaseLength, getNextLabel, isRestPhase} = window.__runView;
      const base = {isSegmentMode: false, duration: 30, restTime: 10, repetitions: 3};
      const work1 = {...base, isResting: false, currentRep: 1};
      const rest1 = {...base, isResting: true, currentRep: 1};
      const last = {...base, isResting: false, currentRep: 3};
      const noRest = {...base, restTime: 0, isResting: false, currentRep: 1};
      return {
        work: [getPhaseLabel(work1), getPhaseLength(work1), getNextLabel(work1), isRestPhase(work1)],
        rest: [getPhaseLabel(rest1), getPhaseLength(rest1), getNextLabel(rest1), isRestPhase(rest1)],
        last: getNextLabel(last),
        noRest: getNextLabel(noRest)
      };
    });
    expect(r.work).toEqual(["Work", 30, "Rest 0:10", false]);
    expect(r.rest).toEqual(["Rest", 10, "Round 2 - Work 0:30", true]);
    expect(r.last).toBe("Finish");
    expect(r.noRest).toBe("Round 2");
  });

  test("plan mode uses the current segment and its category", async ({page}) => {
    const r = await page.evaluate(() => {
      const {getPhaseLabel, getPhaseLength, getNextLabel, isRestPhase} = window.__runView;
      const planSegments = [
        {type: "warmup", name: "Warm Up", duration: 120},
        {type: "complete-rest", name: "Rest", duration: 45}
      ];
      const mk = (i) => ({
        isSegmentMode: true, planSegments, currentSegmentIndex: i,
        getCurrentSegment() { return planSegments[this.currentSegmentIndex]; }
      });
      return {
        first: [getPhaseLabel(mk(0)), getPhaseLength(mk(0)), getNextLabel(mk(0)), isRestPhase(mk(0))],
        second: [getPhaseLabel(mk(1)), getNextLabel(mk(1)), isRestPhase(mk(1))]
      };
    });
    expect(r.first).toEqual(["Warm-up", 120, "Rest 0:45", false]);
    expect(r.second).toEqual(["Rest", "Finish", true]);
  });

  test("Quick Start runs count rounds and use short next-up labels", async ({page}) => {
    const r = await page.evaluate(() => {
      const {getProgressLabel, getNextLabel, isQuickStartRun} = window.__runView;
      const planSegments = [
        {type: "hiit-work", name: "Work - Round 1", duration: 30},
        {type: "complete-rest", name: "Rest - Round 1", duration: 10},
        {type: "hiit-work", name: "Work - Round 2", duration: 30}
      ];
      const mk = (i) => ({
        isSegmentMode: true, planSegments, currentSegmentIndex: i,
        getCurrentSegment() { return planSegments[this.currentSegmentIndex]; }
      });
      return {
        quick: isQuickStartRun(mk(0)),
        progress: [getProgressLabel(mk(0)), getProgressLabel(mk(1)), getProgressLabel(mk(2))],
        next: [getNextLabel(mk(0)), getNextLabel(mk(1)), getNextLabel(mk(2))]
      };
    });
    expect(r.quick).toBe(true);
    expect(r.progress).toEqual(["Round 1 / 2", "Round 1 / 2", "Round 2 / 2"]);
    expect(r.next).toEqual(["Rest 0:10", "Work 0:30", "Finish"]);
  });

  test("built plans count blocks", async ({page}) => {
    const label = await page.evaluate(() => {
      const {getProgressLabel} = window.__runView;
      const planSegments = [{type: "warmup", duration: 60}, {type: "tabata-work", duration: 20}, {type: "complete-rest", duration: 10}];
      return getProgressLabel({isSegmentMode: true, planSegments, currentSegmentIndex: 1});
    });
    expect(label).toBe("Block 2 / 3");
  });

  test("elapsed fraction is clamped and safe for zero-length phases", async ({page}) => {
    const r = await page.evaluate(() => {
      const {getElapsedFraction} = window.__runView;
      return [getElapsedFraction(30, 30), getElapsedFraction(15, 30), getElapsedFraction(0, 30),
        getElapsedFraction(40, 30), getElapsedFraction(5, 0)];
    });
    expect(r).toEqual([0, 0.5, 1, 0, 0]);
  });
});

test.describe("Music pill", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
    await page.evaluate(async () => {
      window.__pill = await import("/src/js/ui/music-pill.js");
    });
  });

  test("shows Add music when nothing is loaded", async ({page}) => {
    await expect(page.locator("#musicPillTitle")).toHaveText("Add music");
  });

  test("mirrors the song title and play state of the player", async ({page}) => {
    await page.evaluate(() => {
      document.getElementById("musicTitle").textContent = "Beast Mode Mix";
      document.getElementById("musicControls").classList.remove("hidden");
      document.querySelector("#musicPlayPauseBtn .pause-icon").classList.remove("hidden");
      window.__pill.renderMusicPill();
    });
    await expect(page.locator("#musicPillTitle")).toHaveText("Beast Mode Mix");
    await expect(page.locator("#musicPill")).toHaveClass(/is-playing/);
  });
});

test.describe("Hold button", () => {
  test("fires only after a full hold, not on a tap", async ({page}) => {
    await page.goto("/");
    const r = await page.evaluate(async () => {
      const {initHoldButton} = await import("/src/js/ui/hold-button.js");
      const btn = document.createElement("button");
      document.body.append(btn);
      let fired = 0;
      initHoldButton(btn, () => fired++, {duration: 150});
      const down = () => btn.dispatchEvent(new PointerEvent("pointerdown", {button: 0, bubbles: true}));
      const up = () => btn.dispatchEvent(new PointerEvent("pointerup", {bubbles: true}));
      const wait = (ms) => new Promise((res) => setTimeout(res, ms));

      down(); await wait(50); up(); await wait(200);
      const afterTap = fired;
      down(); await wait(250); up();
      const afterHold = fired;
      btn.click();
      return {afterTap, afterHold, afterClick: fired};
    });
    expect(r).toEqual({afterTap: 0, afterHold: 1, afterClick: 1});
  });
});

test.describe("Install banner", () => {
  test("is not forced open on phones when the browser offers no install prompt", async ({page}) => {
    await page.setViewportSize({width: 390, height: 844});
    // Simulate a browser that never offers installation (e.g. iOS Safari)
    await page.addInitScript(() => {
      window.addEventListener("beforeinstallprompt", (e) => e.stopImmediatePropagation(), true);
    });
    await page.goto("/");
    await page.waitForTimeout(3600);
    await expect(page.locator("#installBanner")).not.toHaveClass(/\bshow\b/);
  });
});
