/**
 * Tests for the YouTube search box (debounced search + dropdown)
 * The /api/youtube-search Netlify function is mocked with page.route.
 */

import {expect, test} from "@playwright/test";

function apiResult(id, title) {
  return {
    id,
    title,
    channelTitle: "Channel",
    thumbnail: "",
    durationSeconds: 125,
    url: `https://www.youtube.com/watch?v=${id}`
  };
}

/**
 * Type into the search input the way the browser does (value + input event).
 * Done via the DOM so the test does not depend on where the input is laid out
 * (it lives inside a sheet that may be closed).
 */
async function typeQuery(page, value) {
  await page.evaluate((v) => {
    const input = document.querySelector("#youtubeUrl");
    input.value = v;
    input.dispatchEvent(new Event("input", {bubbles: true}));
  }, value);
}

test.describe("YouTube search UI - Unit Tests", () => {
  test.beforeEach(async ({page}) => {
    await page.route("**/api/youtube-search**", async route => {
      const q = new URL(route.request().url()).searchParams.get("q");
      if (q.startsWith("old")) {
        // The first (older) query answers slowly
        await new Promise(r => setTimeout(r, 1500));
        await route.fulfill({json: {results: [apiResult("OOOOOOOOOOO", "STALE RESULT")]}});
        return;
      }
      await route.fulfill({json: {results: [apiResult("NNNNNNNNNNN", "FRESH RESULT")]}});
    });
    await page.goto("/");
  });

  test("a slow response for an older query does not overwrite newer results", async ({page}) => {
    await typeQuery(page, "old query");
    // Let the debounce fire so the slow request is in flight
    await page.waitForTimeout(500);
    await typeQuery(page, "new query");

    const dropdown = page.locator("#youtubeSearchDropdown");
    await expect(dropdown).toContainText("FRESH RESULT");

    // Wait until the stale response has certainly arrived
    await page.waitForTimeout(1800);
    await expect(dropdown).toContainText("FRESH RESULT");
    await expect(dropdown).not.toContainText("STALE RESULT");
  });

  test("clearing the input while a search is in flight keeps the dropdown hidden", async ({page}) => {
    await typeQuery(page, "old query");
    await page.waitForTimeout(500);
    await typeQuery(page, "");

    await page.waitForTimeout(1800);
    await expect(page.locator("#youtubeSearchDropdown")).toHaveClass(/hidden/);
  });

  test("pasting a URL while a search is in flight keeps the dropdown hidden", async ({page}) => {
    await typeQuery(page, "old query");
    await page.waitForTimeout(500);
    await typeQuery(page, "https://youtu.be/dQw4w9WgXcQ");

    await page.waitForTimeout(1800);
    await expect(page.locator("#youtubeSearchDropdown")).toHaveClass(/hidden/);
  });
});
