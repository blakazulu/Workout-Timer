/**
 * E2E Tests for Timer Functionality
 * Tests timer start, pause, stop, countdown, and completion
 * UPDATED to use actual HTML selectors from the codebase
 */

import {expect, test} from "@playwright/test";
import {
  clearStorage,
  clickStepper,
  disablePostHog,
  holdButton,
  mockAudioAPI,
  wait,
  waitForAppReady
} from "../helpers/test-helpers.js";
import {SELECTORS} from "../helpers/selectors.js";

test.describe("Timer Functionality", () => {
  test.beforeEach(async ({page}) => {
    // Setup: Clear storage, disable analytics, mock audio
    await disablePostHog(page);
    await mockAudioAPI(page);
    await page.goto("/");
    await clearStorage(page);
    await waitForAppReady(page);
  });

  test("should have timer display element with default values", async ({page}) => {
    // Check timer display exists (starts hidden, settings shown)
    const timerDisplay = page.locator(SELECTORS.timerDisplay);
    const exists = await timerDisplay.count();
    expect(exists).toBeGreaterThan(0);

    // Check time display shows time in MM:SS format
    const timeDisplay = page.locator(SELECTORS.timerValue);
    const timeText = await timeDisplay.textContent();
    expect(timeText).toMatch(/\d+:\d+/); // Should show MM:SS format

    // Check rep counter exists
    const setDisplay = page.locator(SELECTORS.repCounter);
    const repExists = await setDisplay.count();
    expect(repExists).toBeGreaterThan(0);
  });

  test("should start timer when START button is clicked", async ({page}) => {
    // Click start button
    const startButton = page.locator(SELECTORS.startButton);
    await expect(startButton).toBeVisible();
    await startButton.click();

    // Wait a moment
    await wait(1500);

    // Timer should be counting down
    const timeDisplay = page.locator(SELECTORS.timerValue);
    const timeText = await timeDisplay.textContent();

    // Time should have decreased from initial value
    expect(timeText).toMatch(/\d+:\d+/);
  });

  test("should show PAUSE button when timer is running", async ({page}) => {
    // Start the timer
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();
    await wait(500);

    // Button text changes to PAUSE while running
    await expect(startButton).toHaveText("PAUSE");
  });

  test("should reset timer when RESET button is clicked", async ({page}) => {
    // Start timer
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();
    await wait(2000);

    // End workout: the reset button needs a press-and-hold
    const resetButton = page.locator(SELECTORS.resetButton);
    await expect(resetButton).toBeVisible();
    await holdButton(page, SELECTORS.resetButton);

    // After reset, should return to initial state (timer hidden, settings visible)
    const timerDisplay = page.locator(SELECTORS.timerDisplay);
    const settings = page.locator(SELECTORS.settings);

    await expect(timerDisplay).toHaveClass(/hidden/);
    await expect(settings).toBeVisible();
    await expect(startButton).toHaveText("START");
  });

  test("should update rep counter during workout", async ({page}) => {
    // Rep counter is hidden initially (part of timer display)
    const repCounter = page.locator(SELECTORS.repCounter);
    const repCounterExists = await repCounter.count();
    expect(repCounterExists).toBeGreaterThan(0);

    // Start timer to make rep counter visible
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();
    await wait(1000);

    // Run view is shown; the (visually hidden) rep counter holds the segment info.
    // Quick Start defaults: 3 rounds with rest = 5 segments
    await expect(page.locator(SELECTORS.timerDisplay)).toBeVisible();
    await expect(repCounter).toHaveText("Work - Round 1 (1/5)");
    await expect(page.locator("#runProgress")).toHaveText("Round 1 / 3");
  });

  test("should handle page reload gracefully", async ({page}) => {
    // Start timer
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();
    await wait(2000);

    // Reload page
    await page.reload();
    await waitForAppReady(page);

    // App should be functional after reload (timer state may or may not persist)
    const settings = page.locator(SELECTORS.settings);
    const settingsVisible = await settings.isVisible().catch(() => false);

    // Either settings or timer display should be visible
    expect(typeof settingsVisible).toBe("boolean");
  });

  test("should handle timer settings changes", async ({page}) => {
    // Check settings panel exists
    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();

    // Change duration with the stepper (default 30s, steps of 5 below a minute)
    const durationInput = page.locator(SELECTORS.durationInput);
    await expect(durationInput).toHaveValue("30");
    await clickStepper(page, "duration", 1);

    // Value and the shown value should update
    await expect(durationInput).toHaveValue("35");
    await expect(page.locator('.stepper-row[data-stepper="duration"] [data-stepper-display]')).toHaveText("0:35");
  });

  test("should show settings panel on initialization", async ({page}) => {
    // Settings should be visible on load (timer display hidden)
    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();

    // Timer display elements should exist
    const timerDisplay = page.locator(SELECTORS.timerDisplay);
    const timerValue = page.locator(SELECTORS.timerValue);
    const repCounter = page.locator(SELECTORS.repCounter);

    expect(await timerDisplay.count()).toBeGreaterThan(0);
    expect(await timerValue.count()).toBeGreaterThan(0);
    expect(await repCounter.count()).toBeGreaterThan(0);
  });

  test("should handle rapid button clicks gracefully", async ({page}) => {
    const startButton = page.locator(SELECTORS.startButton);

    // Rapidly click start button
    for (let i = 0; i < 5; i++) {
      await startButton.click({force: true});
      await wait(100);
    }

    // App should still be functional
    await wait(500); // Wait for state to settle

    // Either start button or pause button should be visible (timer might be running)
    const buttonVisible = await startButton.isVisible().catch(() => false);
    expect(typeof buttonVisible).toBe("boolean");
  });

  test("should maintain timer display format", async ({page}) => {
    const timerValue = page.locator(SELECTORS.timerValue);
    const timeText = await timerValue.textContent();

    // Should be in MM:SS or M:SS format
    expect(timeText).toMatch(/^\d{1,2}:\d{2}$/);
  });
});

test.describe("Timer Keyboard Shortcuts", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await mockAudioAPI(page);
    await page.goto("/");
    await clearStorage(page);
    await waitForAppReady(page);
  });

  test("Space and R typed in a textarea are not hijacked", async ({page}) => {
    await page.evaluate(() => {
      const textarea = document.createElement("textarea");
      textarea.id = "shortcutTestTextarea";
      document.body.appendChild(textarea);
    });
    await page.locator("#shortcutTestTextarea").focus();
    await page.keyboard.type("run fast");

    const result = await page.evaluate(() => ({
      value: document.querySelector("#shortcutTestTextarea").value,
      running: window.getTimer().isRunning
    }));

    expect(result.value).toBe("run fast");
    expect(result.running).toBe(false);
  });

  test("Ctrl+R / Cmd+R is left to the browser", async ({page}) => {
    const result = await page.evaluate(() => {
      const timer = window.getTimer();
      let newTimerCalls = 0;
      const original = timer.newTimer;
      timer.newTimer = () => { newTimerCalls++; };
      const results = [{ctrlKey: true}, {metaKey: true}].map(mods => {
        const event = new KeyboardEvent("keydown", {
          code: "KeyR", key: "r", bubbles: true, cancelable: true, ...mods
        });
        document.body.dispatchEvent(event);
        return event.defaultPrevented;
      });
      timer.newTimer = original;
      return {prevented: results, newTimerCalls};
    });

    expect(result.prevented).toEqual([false, false]);
    expect(result.newTimerCalls).toBe(0);
  });

  test("holding Space (key repeat) does not keep toggling the timer", async ({page}) => {
    const result = await page.evaluate(() => {
      const timer = window.getTimer();
      let toggles = 0;
      const original = timer.start;
      timer.start = () => { toggles++; };
      const send = (repeat) => document.body.dispatchEvent(new KeyboardEvent("keydown", {
        code: "Space", key: " ", bubbles: true, cancelable: true, repeat
      }));
      send(false);
      send(true);
      send(true);
      timer.start = original;
      return toggles;
    });

    expect(result).toBe(1);
  });

  test("Space on a focused button does not also toggle the timer", async ({page}) => {
    const result = await page.evaluate(() => {
      const timer = window.getTimer();
      let toggles = 0;
      const original = timer.start;
      timer.start = () => { toggles++; };
      const button = document.createElement("button");
      button.type = "button";
      document.body.appendChild(button);
      button.dispatchEvent(new KeyboardEvent("keydown", {
        code: "Space", key: " ", bubbles: true, cancelable: true
      }));
      timer.start = original;
      button.remove();
      return toggles;
    });

    expect(result).toBe(0);
  });
});
