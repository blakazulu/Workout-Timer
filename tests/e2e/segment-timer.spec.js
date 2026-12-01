/**
 * E2E Tests for Segment-Based Timer Execution
 * Tests timer behavior with workout plan segments
 *
 * Notes on the current UI:
 * - #repCounter is visually hidden but still gets the segment text while running
 *   ("<name> (i/n)") and "Ready" when idle, so tests read its textContent.
 * - The countdown is in #timerValue (MM:SS), #timerDisplay is the whole run view.
 * - #resetBtn ("end workout") only fires after a press-and-hold.
 */

import {expect, test} from "@playwright/test";
import {
  clearStorage,
  waitForAppReady,
  wait,
  disablePostHog,
  mockAudioAPI,
  holdButton,
  openPlanSelector
} from "../helpers/test-helpers.js";

/**
 * Save a custom plan with the given segments, make it active and reload.
 * repetitions: 1 so the plan runs exactly once (the default of 3 rounds would
 * repeat the work segments with auto-inserted recovery between rounds).
 */
async function setupPlan(page, name, segments) {
  await page.evaluate(async ({name, segments}) => {
    const {savePlan, setActivePlan} = await import("/src/js/modules/plans/storage.js");
    const result = savePlan({name, mode: "custom", repetitions: 1, segments});
    if (!result.success) throw new Error(result.errors.join(", "));
    setActivePlan(result.planId);
  }, {name, segments});

  await page.reload();
  await waitForAppReady(page);
  await expect(page.locator("#customSettings")).toBeVisible();
  await expect(page.locator("#repetitionsCustom")).toHaveValue("1");
}

/** Click START and read the countdown in the same task (before the first tick) */
async function startAndReadTime(page) {
  return await page.evaluate(() => {
    document.getElementById("startBtn").click();
    return document.getElementById("timerValue").textContent;
  });
}

const beforeEachBase = async ({page}) => {
  await disablePostHog(page);
  await mockAudioAPI(page);
  await page.goto("/");
  await waitForAppReady(page);
  await clearStorage(page);
};

test.describe("Segment Timer - Basic Execution", () => {
  test.beforeEach(async ({page}) => {
    await beforeEachBase({page});
    await setupPlan(page, "Test Segment Plan", [
      {type: "hiit-work", duration: 5, intensity: "hard", name: "Work", soundCue: "alert"},
      {type: "complete-rest", duration: 3, intensity: "light", name: "Rest", soundCue: "complete"}
    ]);
  });

  test("should display segment name instead of rep counter", async ({page}) => {
    const repCounter = page.locator("#repCounter");
    await expect(repCounter).toHaveText("Ready");

    await page.locator("#startBtn").click();

    await expect(repCounter).toContainText("Work");
    await expect(repCounter).toContainText("(1/2)");
  });

  test("should show correct initial time for first segment", async ({page}) => {
    const initial = await startAndReadTime(page);

    expect(initial).toBe("00:05");
    await expect(page.locator("#timerDisplay")).toBeVisible();
  });

  test("should countdown segment time when started", async ({page}) => {
    await page.locator("#startBtn").click();

    // 5s segment: shows 00:03 about two seconds in
    await expect(page.locator("#timerValue")).toHaveText("00:03", {timeout: 4000});
  });

  test("should transition to next segment after completion", async ({page}) => {
    await page.locator("#startBtn").click();

    const repCounter = page.locator("#repCounter");
    await expect(repCounter).toContainText("(2/2)", {timeout: 10000});
    await expect(repCounter).toContainText("Rest");
  });

  test("should update timer display for new segment duration", async ({page}) => {
    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toContainText("(2/2)", {timeout: 10000});

    // Rest segment is 3 seconds long
    const remaining = await page.evaluate(() => window.getTimer().currentTime);
    expect(remaining).toBeGreaterThan(0);
    expect(remaining).toBeLessThanOrEqual(3);
    await expect(page.locator("#timerValue")).toHaveText(/^00:0[0-3]$/);
  });

  test("should complete workout after all segments finish", async ({page}) => {
    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toContainText("Complete", {timeout: 15000});
  });

  test("should show start button again after completion", async ({page}) => {
    const startBtn = page.locator("#startBtn");
    await startBtn.click();
    await expect(startBtn).toHaveText("PAUSE");

    await expect(startBtn).toHaveText("START", {timeout: 15000});
    // Back on the setup screen
    await expect(page.locator("#timerDisplay")).toBeHidden();
    await expect(page.locator("#settings")).toBeVisible();
  });
});

test.describe("Segment Timer - Display Updates", () => {
  test.beforeEach(async ({page}) => {
    await beforeEachBase({page});
    await setupPlan(page, "Display Test Plan", [
      {type: "warmup", duration: 3, intensity: "light", name: "Warmup Phase", soundCue: "none"},
      {type: "hiit-work", duration: 3, intensity: "very-hard", name: "Sprint Phase", soundCue: "alert"},
      {type: "cooldown", duration: 3, intensity: "light", name: "Cooldown Phase", soundCue: "complete"}
    ]);
  });

  test("should show segment 1 of 3 initially", async ({page}) => {
    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toContainText("(1/3)");
    await expect(page.locator("#runProgress")).toHaveText("Block 1 / 3");
  });

  test("should update segment counter during execution", async ({page}) => {
    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toContainText("(2/3)", {timeout: 8000});
    await expect(page.locator("#runProgress")).toHaveText("Block 2 / 3");
  });

  test("should show all three segment names in sequence", async ({page}) => {
    const repCounter = page.locator("#repCounter");

    await page.locator("#startBtn").click();

    // Segment 1
    await expect(repCounter).toContainText("Warmup Phase");

    // Segment 2
    await expect(repCounter).toContainText("Sprint Phase", {timeout: 8000});

    // Segment 3
    await expect(repCounter).toContainText("Cooldown Phase", {timeout: 8000});
  });
});

test.describe("Segment Timer - Pause and Resume", () => {
  test.beforeEach(async ({page}) => {
    await beforeEachBase({page});
    await setupPlan(page, "Pause Test Plan", [
      {type: "hiit-work", duration: 10, intensity: "hard", name: "Work", soundCue: "alert"}
    ]);
  });

  test("should pause segment timer", async ({page}) => {
    const startBtn = page.locator("#startBtn");

    await startBtn.click();
    await wait(2000);

    // Pause
    await startBtn.click();
    await wait(500);

    const timerValue = page.locator("#timerValue");
    const pausedTime = await timerValue.textContent();

    await wait(2000);

    const stillPausedTime = await timerValue.textContent();

    expect(pausedTime).toBe(stillPausedTime);
    await expect(page.locator("body")).toHaveClass(/is-paused/);
  });

  test("should resume segment timer from paused state", async ({page}) => {
    const startBtn = page.locator("#startBtn");

    await startBtn.click();
    await wait(2000);

    // Pause
    await startBtn.click();
    const timerValue = page.locator("#timerValue");
    const pausedTime = await timerValue.textContent();

    await wait(1000);

    // Resume
    await startBtn.click();
    await wait(2000);

    const resumedTime = await timerValue.textContent();

    expect(resumedTime).not.toBe(pausedTime);
  });

  test("should show PAUSE button when running", async ({page}) => {
    const startBtn = page.locator("#startBtn");

    await startBtn.click();

    await expect(startBtn).toHaveText("PAUSE");
  });

  test("should show RESUME button when paused", async ({page}) => {
    const startBtn = page.locator("#startBtn");

    await startBtn.click();
    await wait(500);
    await startBtn.click(); // Pause

    await expect(startBtn).toHaveText("RESUME");
  });
});

test.describe("Segment Timer - Reset Functionality", () => {
  test.beforeEach(async ({page}) => {
    await beforeEachBase({page});
    await setupPlan(page, "Reset Test Plan", [
      {type: "hiit-work", duration: 5, intensity: "hard", name: "Segment 1", soundCue: "alert"},
      {type: "complete-rest", duration: 5, intensity: "light", name: "Segment 2", soundCue: "complete"}
    ]);
  });

  test("should reset to first segment", async ({page}) => {
    const repCounter = page.locator("#repCounter");

    // Run to second segment
    await page.locator("#startBtn").click();
    await expect(repCounter).toContainText("Segment 2", {timeout: 10000});

    // End workout (press and hold)
    await holdButton(page, "#resetBtn");
    await expect(repCounter).toHaveText("Ready");
    await expect(page.locator("#settings")).toBeVisible();

    // Starting again begins at the first segment
    await page.locator("#startBtn").click();
    await expect(repCounter).toContainText("Segment 1");
  });

  test("should reset timer to first segment duration", async ({page}) => {
    await page.locator("#startBtn").click();
    await wait(2000);

    // End workout (press and hold)
    await holdButton(page, "#resetBtn");
    await expect(page.locator("#timerDisplay")).toBeHidden();

    const initial = await startAndReadTime(page);
    expect(initial).toBe("00:05");
  });

  test("should reset segment counter to 1/N", async ({page}) => {
    const repCounter = page.locator("#repCounter");

    await page.locator("#startBtn").click();
    await expect(repCounter).toContainText("(2/2)", {timeout: 10000});

    await holdButton(page, "#resetBtn");
    await expect(repCounter).toHaveText("Ready");

    await page.locator("#startBtn").click();
    await expect(repCounter).toContainText("(1/2)");
  });

  test("a plain click on end workout does not reset", async ({page}) => {
    await page.locator("#startBtn").click();
    await expect(page.locator("#resetBtn")).toBeVisible();

    await page.locator("#resetBtn").click();
    await wait(300);

    await expect(page.locator("#timerDisplay")).toBeVisible();
    await expect(page.locator("#startBtn")).toHaveText("PAUSE");
  });
});

test.describe("Segment Timer - Quick Start Compatibility", () => {
  test.beforeEach(async ({page}) => {
    await beforeEachBase({page});

    // Select Quick Start (simple mode)
    await openPlanSelector(page);
    await page.locator("#planList .quick-start-card").click();
    await wait(500);
  });

  test("Quick Start runs its rounds as segments", async ({page}) => {
    await page.locator("#startBtn").click();

    // Defaults: 3 rounds with rest = work, rest, work, rest, work
    await expect(page.locator("#repCounter")).toHaveText("Work - Round 1 (1/5)");
    await expect(page.locator("#runProgress")).toHaveText("Round 1 / 3");
    await expect(page.locator("#phaseTag")).toHaveText("Work");
  });

  test("should transition between work and rest in Quick Start", async ({page}) => {
    // Shortest allowed work time so the rest phase comes quickly
    await page.evaluate(() => {
      const duration = document.getElementById("duration");
      duration.value = "5";
      duration.dispatchEvent(new Event("change", {bubbles: true}));
    });

    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toHaveText("Rest - Round 1 (2/5)", {timeout: 10000});
    await expect(page.locator("body")).toHaveClass(/is-resting/);
    await expect(page.locator("#runProgress")).toHaveText("Round 1 / 3");
  });

  test("should switch to segment mode when selecting preset plan", async ({page}) => {
    // Select a preset plan
    await openPlanSelector(page);
    await page.locator(".plan-mode-tab[data-mode='preset']").click();
    await wait(300);
    await page.locator("#planList .plan-card").first().click();
    await wait(500);

    await page.locator("#startBtn").click();

    // Shows the preset's first segment and counts blocks, not Quick Start rounds
    const repCounter = page.locator("#repCounter");
    await expect(repCounter).toContainText("Warm-up");
    await expect(repCounter).toContainText("(1/");
    await expect(page.locator("#runProgress")).toHaveText(/^Block 1 \/ \d+$/);
  });
});

test.describe("Segment Timer - Edge Cases", () => {
  test.beforeEach(beforeEachBase);

  test("should handle single segment plan", async ({page}) => {
    await setupPlan(page, "Single Segment", [
      {type: "hiit-work", duration: 3, intensity: "hard", name: "Only Segment", soundCue: "final-complete"}
    ]);

    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toContainText("Only Segment (1/1)");
  });

  test("should handle many segments plan", async ({page}) => {
    const segments = [];
    for (let i = 0; i < 10; i++) {
      segments.push({
        type: i % 2 === 0 ? "hiit-work" : "complete-rest",
        duration: 2,
        intensity: i % 2 === 0 ? "hard" : "light",
        name: `Segment ${i + 1}`,
        soundCue: "none"
      });
    }
    await setupPlan(page, "Many Segments", segments);

    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toContainText("(1/10)");
  });

  test("should handle very short segment durations", async ({page}) => {
    await setupPlan(page, "Short Segments", [
      {type: "hiit-work", duration: 1, intensity: "max", name: "Quick Burst", soundCue: "alert"},
      {type: "complete-rest", duration: 1, intensity: "light", name: "Quick Rest", soundCue: "complete"}
    ]);

    await page.locator("#startBtn").click();

    await expect(page.locator("#repCounter")).toContainText("(2/2)", {timeout: 5000});
  });
});
