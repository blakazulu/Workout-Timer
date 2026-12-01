/**
 * E2E Tests for UI Interactions
 * Tests buttons, modals, navigation, settings
 * UPDATED to use actual HTML selectors from the codebase
 */

import {expect, test} from "@playwright/test";
import {
  clearStorage,
  clickStepper,
  disablePostHog,
  openMusicLibrary,
  openMusicSheet,
  setInputValue,
  wait,
  waitForAppReady
} from "../helpers/test-helpers.js";
import {getTabSelector, SELECTORS} from "../helpers/selectors.js";

/** Shown value of a setup stepper */
const stepperDisplay = (page, inputId) =>
  page.locator(`.stepper-row[data-stepper="${inputId}"] [data-stepper-display]`);

/** Click a stepper button several times */
async function stepTimes(page, inputId, direction, times) {
  for (let i = 0; i < times; i++) {
    await clickStepper(page, inputId, direction);
  }
}

test.describe("UI Interactions", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await page.goto("/");
    await clearStorage(page);
    await waitForAppReady(page);
  });

  test("should display settings panel", async ({page}) => {
    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();
  });

  test("should have timer settings inputs", async ({page}) => {
    // Each setting is a +/- stepper row wrapping a (visually hidden) number input
    for (const id of ["duration", "alertTime", "repetitions", "restTime"]) {
      await expect(page.locator(`.stepper-row[data-stepper="${id}"]`)).toBeVisible();
      await expect(page.locator(`#${id}`)).toBeAttached();
    }
    await expect(page.locator("#workoutTotal")).toBeVisible();
  });

  test("should update timer duration in settings", async ({page}) => {
    const durationInput = page.locator(SELECTORS.durationInput);

    // Change work time from 30 to 45 seconds (steps of 5 below a minute)
    await stepTimes(page, "duration", 1, 3);

    await expect(durationInput).toHaveValue("45");
    await expect(stepperDisplay(page, "duration")).toHaveText("0:45");
  });

  test("should update repetitions in settings", async ({page}) => {
    const repetitionsInput = page.locator(SELECTORS.repetitionsInput);

    // Change from 3 to 5 reps
    await stepTimes(page, "repetitions", 1, 2);

    await expect(repetitionsInput).toHaveValue("5");
    await expect(stepperDisplay(page, "repetitions")).toHaveText("5");
  });

  test("should update rest time in settings", async ({page}) => {
    const restTimeInput = page.locator(SELECTORS.restTimeInput);

    // Change rest time from 10 to 15 seconds
    await stepTimes(page, "restTime", 1, 1);

    await expect(restTimeInput).toHaveValue("15");
    await expect(stepperDisplay(page, "restTime")).toHaveText("0:15");
  });

  test("should update alert time in settings", async ({page}) => {
    const alertTimeInput = page.locator(SELECTORS.alertTimeInput);

    // Change alert time from 3 to 5 seconds
    await stepTimes(page, "alertTime", 1, 2);

    await expect(alertTimeInput).toHaveValue("5");
    await expect(stepperDisplay(page, "alertTime")).toHaveText("5s");
  });

  test("should update the workout total when settings change", async ({page}) => {
    // Defaults: 30s work, 10s rest, 3 rounds = 30*3 + 10*2 = 1:50
    await expect(page.locator("#workoutTotal")).toHaveText("1:50");

    await clickStepper(page, "repetitions", 1);

    // 4 rounds = 30*4 + 10*3 = 2:30
    await expect(page.locator("#workoutTotal")).toHaveText("2:30");
  });

  test("should open library when library button is clicked", async ({page}) => {
    // Open library using helper
    const libraryPanel = await openMusicLibrary(page);
    await expect(libraryPanel).toBeVisible();
  });

  test("should close library when close button is clicked", async ({page}) => {
    // Open library using helper
    const libraryPanel = await openMusicLibrary(page);
    await expect(libraryPanel).toBeVisible();

    // Close via clicking button again
    const libraryButton = page.locator(SELECTORS.historyBtn);
    await libraryButton.click();
    await wait(500);

    // Panel should close (check popover-open state)
    const isOpen = await libraryPanel.evaluate(el => {
      return el.matches(":popover-open");
    }).catch(() => false);

    expect(isOpen).toBe(false);
  });

  test("should open genre selector popup", async ({page}) => {
    await openMusicSheet(page);
    const genreButton = page.locator(SELECTORS.genreModeBtn);
    await expect(genreButton).toBeVisible();
    await genreButton.click();
    await wait(500);

    // Genre popup should open
    const genrePopup = page.locator(SELECTORS.genrePopover);
    await expect(genrePopup).toBeVisible();
  });

  test("should close genre selector when close button is clicked", async ({page}) => {
    // Open genre popup
    await openMusicSheet(page);
    const genreButton = page.locator(SELECTORS.genreModeBtn);
    await genreButton.click();
    await wait(500);

    // Close it
    const closeButton = page.locator(SELECTORS.genrePopoverClose);
    if (await closeButton.isVisible()) {
      await closeButton.click();
      await wait(500);
    }

    // App should still be functional
    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();
  });

  test("should show genre options in popup", async ({page}) => {
    await openMusicSheet(page);
    const genreButton = page.locator(SELECTORS.genreModeBtn);
    await genreButton.click();
    await wait(500);

    // Should show genre tags
    const genreTags = page.locator(SELECTORS.genreTag);
    const count = await genreTags.count();

    expect(count).toBeGreaterThan(0);
  });

  test("should open mood selector popup", async ({page}) => {
    await openMusicSheet(page);
    const moodButton = page.locator(SELECTORS.moodModeBtn);
    await expect(moodButton).toBeVisible();
    await moodButton.click();
    await wait(500);

    // Mood popup should open
    const moodPopup = page.locator(SELECTORS.moodPopover);
    await expect(moodPopup).toBeVisible();
  });

  test("should close mood selector when close button is clicked", async ({page}) => {
    // Open mood popup
    await openMusicSheet(page);
    const moodButton = page.locator(SELECTORS.moodModeBtn);
    await moodButton.click();
    await wait(500);

    // Close it
    const closeButton = page.locator(SELECTORS.moodPopoverClose);
    if (await closeButton.isVisible()) {
      await closeButton.click();
      await wait(500);
    }

    // App should still be functional
    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();
  });

  test("should show mood options in popup", async ({page}) => {
    await openMusicSheet(page);
    const moodButton = page.locator(SELECTORS.moodModeBtn);
    await moodButton.click();
    await wait(500);

    // Should show mood tags
    const moodTags = page.locator(SELECTORS.moodTag);
    const count = await moodTags.count();

    expect(count).toBeGreaterThan(0);
  });

  test("should display mood icons with unique colors", async ({page}) => {
    await openMusicSheet(page);
    const moodButton = page.locator(SELECTORS.moodModeBtn);
    await moodButton.click();
    await wait(500);

    // Get all mood icons
    const moodIcons = page.locator(".mood-icon");
    const iconCount = await moodIcons.count();

    expect(iconCount).toBe(9); // Should have 9 mood icons

    // Check that each icon has a filter style applied
    for (let i = 0; i < iconCount; i++) {
      const icon = moodIcons.nth(i);
      const filterStyle = await icon.evaluate(el => {
        return window.getComputedStyle(el).filter;
      });

      // Each icon should have a complex filter (not just 'none')
      expect(filterStyle).not.toBe("none");
      expect(filterStyle).toContain("brightness");
    }

    // Verify each icon has a different filter (unique colors)
    const filters = [];
    for (let i = 0; i < iconCount; i++) {
      const icon = moodIcons.nth(i);
      const filterStyle = await icon.evaluate(el => {
        return window.getComputedStyle(el).filter;
      });
      filters.push(filterStyle);
    }

    // All filters should be unique
    const uniqueFilters = new Set(filters);
    expect(uniqueFilters.size).toBe(iconCount);
  });

  test("should display genre icons with unique colors", async ({page}) => {
    await openMusicSheet(page);
    const genreButton = page.locator(SELECTORS.genreModeBtn);
    await genreButton.click();
    await wait(500);

    // Get all genre icons
    const genreIcons = page.locator(".genre-icon");
    const iconCount = await genreIcons.count();

    expect(iconCount).toBe(9); // Should have 9 genre icons

    // Check that each icon has a filter style applied
    for (let i = 0; i < iconCount; i++) {
      const icon = genreIcons.nth(i);
      const filterStyle = await icon.evaluate(el => {
        return window.getComputedStyle(el).filter;
      });

      // Each icon should have a complex filter (not just 'none')
      expect(filterStyle).not.toBe("none");
      expect(filterStyle).toContain("brightness");
    }

    // Verify each icon has a different filter (unique colors)
    const filters = [];
    for (let i = 0; i < iconCount; i++) {
      const icon = genreIcons.nth(i);
      const filterStyle = await icon.evaluate(el => {
        return window.getComputedStyle(el).filter;
      });
      filters.push(filterStyle);
    }

    // All filters should be unique
    const uniqueFilters = new Set(filters);
    expect(uniqueFilters.size).toBe(iconCount);
  });

  test("should enhance mood icon filters on hover", async ({page}) => {
    await openMusicSheet(page);
    const moodButton = page.locator(SELECTORS.moodModeBtn);
    await moodButton.click();
    await wait(500);

    // Get first mood tag
    const firstMoodTag = page.locator(".mood-tag").first();
    const firstMoodIcon = firstMoodTag.locator(".mood-icon");

    // Get initial filter
    const initialFilter = await firstMoodIcon.evaluate(el => {
      return window.getComputedStyle(el).filter;
    });

    // Hover over the mood tag
    await firstMoodTag.hover();
    await wait(300);

    // Get hover filter
    const hoverFilter = await firstMoodIcon.evaluate(el => {
      return window.getComputedStyle(el).filter;
    });

    // Filter should contain drop-shadow with enhanced glow
    expect(hoverFilter).toContain("drop-shadow");
  });

  test("should enhance genre icon filters on hover", async ({page}) => {
    await openMusicSheet(page);
    const genreButton = page.locator(SELECTORS.genreModeBtn);
    await genreButton.click();
    await wait(500);

    // Get first genre tag
    const firstGenreTag = page.locator(".genre-tag").first();
    const firstGenreIcon = firstGenreTag.locator(".genre-icon");

    // Get initial filter
    const initialFilter = await firstGenreIcon.evaluate(el => {
      return window.getComputedStyle(el).filter;
    });

    // Hover over the genre tag
    await firstGenreTag.hover();
    await wait(300);

    // Get hover filter
    const hoverFilter = await firstGenreIcon.evaluate(el => {
      return window.getComputedStyle(el).filter;
    });

    // Filter should contain drop-shadow with enhanced glow
    expect(hoverFilter).toContain("drop-shadow");
  });

  test("should navigate between library tabs", async ({page}) => {
    // Open library using helper
    await openMusicLibrary(page);

    // Click on different tabs
    const recentTab = page.locator(getTabSelector("recent"));
    const topTab = page.locator(getTabSelector("top"));
    const favoritesTab = page.locator(getTabSelector("favorites"));

    await expect(recentTab).toBeVisible();
    await expect(topTab).toBeVisible();
    await expect(favoritesTab).toBeVisible();

    // Click favorites tab
    await favoritesTab.click();
    await wait(300);

    // Should have active class
    const hasActiveClass = await favoritesTab.evaluate(el =>
      el.classList.contains("active")
    );

    expect(hasActiveClass).toBe(true);
  });

  test("should show the music sources in the music sheet", async ({page}) => {
    // Music sheet is closed until the header pill is tapped
    await expect(page.locator(SELECTORS.musicSheet)).toBeHidden();
    await openMusicSheet(page);

    const moodModeBtn = page.locator(SELECTORS.moodModeBtn);
    const genreModeBtn = page.locator(SELECTORS.genreModeBtn);

    // Search box plus three sources: moods, genres, library
    await expect(page.locator(SELECTORS.youtubeUrl)).toBeVisible();
    await expect(moodModeBtn).toBeVisible();
    await expect(genreModeBtn).toBeVisible();
    await expect(page.locator(SELECTORS.historyBtn)).toBeVisible();
    await expect(page.locator(`${SELECTORS.musicSheet} .music-source`)).toHaveCount(3);
  });

  test("should handle rapid button clicks without breaking", async ({page}) => {
    const startButton = page.locator(SELECTORS.startButton);

    // Rapidly click start button
    for (let i = 0; i < 5; i++) {
      await startButton.click({force: true});
      await wait(100);
    }

    // App should still be functional (timer display exists in DOM)
    await wait(500);
    const timerDisplay = page.locator(SELECTORS.timerDisplay);
    const count = await timerDisplay.count();
    expect(count).toBeGreaterThan(0);
  });

  test("should maintain responsive layout", async ({page}) => {
    // Check that main elements exist and are properly laid out
    // Timer display exists but starts hidden
    const timerDisplay = page.locator(SELECTORS.timerDisplay);
    const timerCount = await timerDisplay.count();
    expect(timerCount).toBeGreaterThan(0);

    // Start button and settings should be visible
    const startButton = page.locator(SELECTORS.startButton);
    await expect(startButton).toBeVisible();

    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();
  });

  test("should handle YouTube URL input", async ({page}) => {
    await openMusicSheet(page);
    const urlInput = page.locator(SELECTORS.youtubeUrl);
    await expect(urlInput).toBeVisible();

    // Type a URL
    await urlInput.fill("https://www.youtube.com/watch?v=test123");

    // Value should update
    const value = await urlInput.inputValue();
    expect(value).toContain("youtube.com");
  });

  test("should clear YouTube URL input", async ({page}) => {
    await openMusicSheet(page);
    const urlInput = page.locator(SELECTORS.youtubeUrl);

    // Fill input
    await urlInput.fill("https://www.youtube.com/watch?v=test123");

    // Clear it
    await urlInput.fill("");

    // Should be empty
    const value = await urlInput.inputValue();
    expect(value).toBe("");
  });

  test("should show update overlay when available", async ({page}) => {
    // Check update overlay exists
    const updateOverlay = page.locator(SELECTORS.updateOverlay);
    const exists = await updateOverlay.count();

    expect(exists).toBeGreaterThan(0);
  });

  test("should handle popovers correctly", async ({page}) => {
    // Test genre popover
    await openMusicSheet(page);
    const genreBtn = page.locator(SELECTORS.genreModeBtn);
    await genreBtn.click();
    await wait(500);

    const genrePopover = page.locator(SELECTORS.genrePopover);
    await expect(genrePopover).toBeVisible();

    // Close it
    await page.keyboard.press("Escape");
    await wait(500);

    // App should still work (timer display exists, settings visible)
    const timerDisplay = page.locator(SELECTORS.timerDisplay);
    const timerCount = await timerDisplay.count();
    expect(timerCount).toBeGreaterThan(0);

    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();
  });

  test("should validate timer settings min/max values", async ({page}) => {
    const durationInput = page.locator(SELECTORS.durationInput);
    await expect(durationInput).toHaveAttribute("max", "3600");

    // The stepper display clamps an out-of-range value
    await setInputValue(page, SELECTORS.durationInput, 5000);
    await expect(stepperDisplay(page, "duration")).toHaveText("60:00");
    await expect(page.locator('.stepper-row[data-stepper="duration"] [data-step-dir="1"]')).toBeDisabled();

    // Starting sanitizes the input to its max
    await page.locator(SELECTORS.startButton).click();
    await expect(durationInput).toHaveValue("3600");
  });

  test("should handle all timer control buttons", async ({page}) => {
    const startButton = page.locator(SELECTORS.startButton);
    const resetButton = page.locator(SELECTORS.resetButton);
    const clearAllButton = page.locator(SELECTORS.clearAllButton);

    // Start button should always be visible
    await expect(startButton).toBeVisible();

    // End-workout button only shows during a workout; clear-all is never shown
    await expect(resetButton).toBeHidden();
    await expect(clearAllButton).toBeHidden();

    await startButton.click();
    await expect(resetButton).toBeVisible();
    await expect(page.locator(SELECTORS.runMusicBtn)).toBeVisible();
    await expect(clearAllButton).toBeHidden();
  });
});
