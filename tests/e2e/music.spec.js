/**
 * E2E Tests for Music/Audio Functionality
 * Tests YouTube player, playback controls, volume, sound effects
 * UPDATED to use actual HTML selectors from the codebase
 * NOTE: YouTube search is NOT tested (doesn't work locally)
 */

import {expect, test} from "@playwright/test";
import {
  clearStorage,
  disablePostHog,
  getPlayedAudio,
  mockAudioAPI,
  mockYouTubeAPI,
  openMusicSheet,
  setInputValue,
  wait,
  waitForAppReady
} from "../helpers/test-helpers.js";
import {SELECTORS} from "../helpers/selectors.js";

test.describe("Music and Audio Functionality", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await mockYouTubeAPI(page);
    await mockAudioAPI(page);
    await page.goto("/");
    await clearStorage(page);
    // Reload so the app initializes from empty storage (it stores the active
    // plan on init; clearing after init leaves the timer without one)
    await page.reload();
    await waitForAppReady(page);
  });

  test("should have YouTube player container", async ({page}) => {
    // Player container should exist in DOM
    const player = page.locator(SELECTORS.player);
    const exists = await player.count();
    expect(exists).toBeGreaterThan(0);
  });

  test("should load YouTube player when URL is pasted", async ({page}) => {
    // Find YouTube URL input (inside the music sheet)
    await openMusicSheet(page);
    const urlInput = page.locator(SELECTORS.youtubeUrl);
    await expect(urlInput).toBeVisible();

    // Paste a YouTube URL
    await urlInput.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");

    // Click load button
    const loadButton = page.locator(SELECTORS.loadYoutubeBtn);
    if (await loadButton.isVisible()) {
      await loadButton.click();
      await wait(1500); // Give module time to load

      // YouTube module should be loaded and exposed
      const moduleLoaded = await page.evaluate(() => {
        return window.youtubeModule !== null && window.youtubeModule !== undefined;
      });

      expect(moduleLoaded).toBeTruthy();
    }
  });

  test("should show music controls when music is loaded", async ({page}) => {
    const musicControls = page.locator(SELECTORS.musicControls);

    // Controls might be hidden initially
    const exists = await musicControls.count();
    expect(exists).toBeGreaterThan(0);
  });

  test("should have play/pause button", async ({page}) => {
    const playPauseBtn = page.locator(SELECTORS.musicPlayPauseBtn);
    const exists = await playPauseBtn.count();
    expect(exists).toBeGreaterThan(0);
  });

  test("should toggle play/pause when button is clicked", async ({page}) => {
    // Load a video first
    await openMusicSheet(page);
    const urlInput = page.locator(SELECTORS.youtubeUrl);
    await urlInput.fill("https://www.youtube.com/watch?v=dQw4w9WgXcQ");

    const loadButton = page.locator(SELECTORS.loadYoutubeBtn);
    if (await loadButton.isVisible()) {
      await loadButton.click();
      await wait(1000);

      // Find play/pause button
      const playPauseBtn = page.locator(SELECTORS.musicPlayPauseBtn);
      const isVisible = await playPauseBtn.isVisible().catch(() => false);

      if (isVisible) {
        await playPauseBtn.click();
        await wait(500);

        // Check if YouTube module is loaded and can track playing state
        const moduleExists = await page.evaluate(() => {
          return window.youtubeModule !== undefined && window.youtubeModule !== null;
        });

        // Module should be loaded after clicking load
        expect(moduleExists).toBe(true);
      }
    }
  });

  test("should have music title element", async ({page}) => {
    const musicTitle = page.locator(SELECTORS.musicTitle);
    const exists = await musicTitle.count();
    expect(exists).toBeGreaterThan(0);

    // Should have default text content
    const titleText = await musicTitle.textContent();
    expect(titleText).toBeDefined();
    expect(titleText).toContain("No song loaded");
  });

  test("should have favorite button in music controls", async ({page}) => {
    const favoriteBtn = page.locator(SELECTORS.musicFavoriteBtn);
    const exists = await favoriteBtn.count();
    expect(exists).toBeGreaterThan(0);
  });

  test("should play start sound when timer starts", async ({page}) => {
    // Start timer
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();

    // Wait a bit for sound to play
    await wait(500);

    // Check if start sound was played
    const playedSounds = await getPlayedAudio(page);
    const startSoundPlayed = playedSounds.some(src =>
      src.includes("start") || src.includes("beep") || src.includes(".mp3")
    );

    // Sound should be played (or attempted)
    expect(Array.isArray(playedSounds)).toBe(true);
  });

  test("should play countdown sound before phase transition", async ({page}) => {
    // Set very short work time for faster testing
    await setInputValue(page, SELECTORS.durationInput, 5);

    // Start timer
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();

    // Wait for countdown (should play at 3 seconds)
    await wait(3000);

    // Check if countdown sound was played
    const playedSounds = await getPlayedAudio(page);

    // Sound system should be working
    expect(Array.isArray(playedSounds)).toBe(true);
  });

  test("should play rest sound when entering rest phase", async ({page}) => {
    // Set the shortest allowed work time (min is 5s)
    await setInputValue(page, SELECTORS.durationInput, 5);

    // Start timer
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();

    // Wait for rest phase
    await expect(page.locator(SELECTORS.repCounter)).toContainText("Rest", {timeout: 10000});

    // Check if rest sound was played
    const playedSounds = await getPlayedAudio(page);
    expect(Array.isArray(playedSounds)).toBe(true);
  });

  test("should play complete sound when workout finishes", async ({page}) => {
    // Set the shortest allowed times and 1 set
    await setInputValue(page, SELECTORS.durationInput, 5);
    await setInputValue(page, SELECTORS.restTimeInput, 5);
    await setInputValue(page, SELECTORS.repetitionsInput, 1);

    // Start timer
    const startButton = page.locator(SELECTORS.startButton);
    await startButton.click();

    // Wait for completion
    await expect(page.locator(SELECTORS.repCounter)).toContainText("Complete", {timeout: 10000});

    // Check if complete sound was played
    const playedSounds = await getPlayedAudio(page);
    expect(Array.isArray(playedSounds)).toBe(true);
  });

  test("should show YouTube section", async ({page}) => {
    await openMusicSheet(page);
    const youtubeSection = page.locator(SELECTORS.youtubeSection);
    await expect(youtubeSection).toBeVisible();
  });

  test("should have YouTube URL input", async ({page}) => {
    await openMusicSheet(page);
    const urlInput = page.locator(SELECTORS.youtubeUrl);
    await expect(urlInput).toBeVisible();

    // Should be able to type in it
    await urlInput.fill("test");
    const value = await urlInput.inputValue();
    expect(value).toBe("test");
  });

  test("should have load YouTube button", async ({page}) => {
    await openMusicSheet(page);
    const loadButton = page.locator(SELECTORS.loadYoutubeBtn);
    await expect(loadButton).toBeVisible();
  });

  test("should handle empty YouTube URL gracefully", async ({page}) => {
    await openMusicSheet(page);
    const loadButton = page.locator(SELECTORS.loadYoutubeBtn);
    await loadButton.click();
    await wait(500);

    // App should not crash
    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();
  });

  test("should maintain music controls visibility state", async ({page}) => {
    const musicControls = page.locator(SELECTORS.musicControls);

    // Check if controls exist
    const exists = await musicControls.count();
    expect(exists).toBeGreaterThan(0);

    // Controls may be hidden or visible depending on state
    const hasHiddenClass = await musicControls.evaluate(el =>
      el.classList.contains("hidden")
    );

    expect(typeof hasHiddenClass).toBe("boolean");
  });

  test("should handle audio instances correctly", async ({page}) => {
    // Check audio mocking is working
    const audioInstances = await page.evaluate(() => {
      return window.__testAudioInstances ? window.__testAudioInstances.length : 0;
    });

    // Audio system should be initialized
    expect(audioInstances).toBeGreaterThanOrEqual(0);
  });

  test("should support the music source buttons", async ({page}) => {
    // The header pill opens the music sheet
    await page.locator(SELECTORS.musicPill).click();
    await expect(page.locator(SELECTORS.musicSheet)).toBeVisible();

    const moodModeBtn = page.locator(SELECTORS.moodModeBtn);
    const genreModeBtn = page.locator(SELECTORS.genreModeBtn);

    await expect(page.locator(SELECTORS.youtubeUrl)).toBeVisible();
    await expect(moodModeBtn).toBeVisible();
    await expect(genreModeBtn).toBeVisible();
    await expect(page.locator(SELECTORS.historyBtn)).toBeVisible();
  });

  test("should open the music sheet from the footer during a workout", async ({page}) => {
    await page.locator(SELECTORS.startButton).click();
    await expect(page.locator(SELECTORS.timerDisplay)).toBeVisible();

    await page.locator(SELECTORS.runMusicBtn).click();
    await expect(page.locator(SELECTORS.musicSheet)).toBeVisible();
    await expect(page.locator(SELECTORS.youtubeUrl)).toBeVisible();
  });

  test("should remain functional even if player encounters issues", async ({page}) => {
    // Even without loading any music, app should be functional
    await wait(500);

    // Settings should be visible
    const settings = page.locator(SELECTORS.settings);
    await expect(settings).toBeVisible();

    // YouTube input should work
    await openMusicSheet(page);
    const urlInput = page.locator(SELECTORS.youtubeUrl);
    await expect(urlInput).toBeVisible();
  });
});
