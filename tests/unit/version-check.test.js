/**
 * Unit/integration tests for the version check (forced update) flow
 */

import {expect, test} from "@playwright/test";

/**
 * Serve /version.json with a version controlled by the test
 * @returns {{set: Function}} setter for the served version
 */
async function mockServerVersion(page, initial) {
  const state = {version: initial};
  await page.route("**/version.json", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({version: state.version, buildTime: "2025-01-01T00:00:00.000Z"})
  }));
  return {set: (v) => { state.version = v; }};
}

test.describe("Version check - Unit Tests", () => {
  test("compareVersions compares numerically", async ({page}) => {
    await mockServerVersion(page, "0.0.1");
    await page.goto("/");

    const results = await page.evaluate(async () => {
      const {compareVersions, isUpdateAvailable} = await import("/src/js/utils/version-check.js");
      return {
        cmp: [
          compareVersions("1.0.10", "1.0.9"),
          compareVersions("1.0.9", "1.0.10"),
          compareVersions("v1.2.3", "1.2.3"),
          compareVersions("1.2", "1.2.0"),
          compareVersions("2.0.0", "1.99.99"),
          compareVersions("garbage", "1.0.0"),
          compareVersions(undefined, "1.0.0")
        ],
        update: [
          isUpdateAvailable("1.0.54", "1.0.55"),
          isUpdateAvailable("1.0.54", "1.0.52"),
          isUpdateAvailable("1.0.54", "1.0.54"),
          isUpdateAvailable("1.0.9", "1.0.10"),
          isUpdateAvailable("1.0.54", "not-a-version"),
          isUpdateAvailable("1.0.54", undefined)
        ]
      };
    });

    expect(results.cmp).toEqual([1, -1, 0, 0, 1, null, null]);
    expect(results.update).toEqual([true, false, false, true, false, false]);
  });

  test("an older server version (stale version.json) never shows the update screen", async ({page}) => {
    await mockServerVersion(page, "0.0.1");
    await page.goto("/");

    const result = await page.evaluate(async () => {
      const {checkVersion} = await import("/src/js/utils/version-check.js");
      return checkVersion(false);
    });

    expect(result.action).toBe("none");
    await page.waitForTimeout(1000);
    await expect(page.locator("#updateOverlay")).toHaveClass(/hidden/);
    expect(page.url()).not.toContain("?v=");
  });

  test("a newer server version updates once, keeps user data and the analytics opt-out, and does not loop", async ({page}) => {
    const server = await mockServerVersion(page, "0.0.1");
    await page.goto("/");

    await page.evaluate(() => {
      localStorage.setItem("analytics_opt_out", "true");
      localStorage.setItem("workout-timer-favorites", JSON.stringify([{videoId: "dQw4w9WgXcQ", title: "Keep me"}]));
      localStorage.setItem("some-temp-key", "remove me");
      sessionStorage.removeItem("workout-timer-update-attempt");
    });

    // The reload still gets an "old" client while the server says 999: a naive check would loop forever
    server.set("999.0.0");
    const navigated = page.waitForURL(/\?v=\d+/, {timeout: 20000});
    await page.reload();
    await expect(page.locator("#updateOverlay")).not.toHaveClass(/hidden/);
    await navigated;

    // After the cache-busting reload: no second update attempt
    await page.waitForLoadState("load");
    const urlAfterFirstUpdate = page.url();
    await page.waitForTimeout(5000);
    expect(page.url()).toBe(urlAfterFirstUpdate);
    await expect(page.locator("#updateOverlay")).toHaveClass(/hidden/);

    const storage = await page.evaluate(() => ({
      optOut: localStorage.getItem("analytics_opt_out"),
      favorites: localStorage.getItem("workout-timer-favorites"),
      temp: localStorage.getItem("some-temp-key")
    }));
    expect(storage.optOut).toBe("true");
    expect(storage.favorites).toContain("Keep me");
    expect(storage.temp).toBeNull();
  });

  test("a newer version is deferred while a workout is running", async ({page}) => {
    const server = await mockServerVersion(page, "0.0.1");
    await page.goto("/");
    server.set("999.0.0");

    const result = await page.evaluate(async () => {
      sessionStorage.removeItem("workout-timer-update-attempt");
      const realGetTimer = window.getTimer;
      window.getTimer = () => ({isRunning: true});
      try {
        const {checkVersion} = await import("/src/js/utils/version-check.js");
        return await checkVersion(false);
      } finally {
        window.getTimer = realGetTimer;
      }
    });

    expect(result.action).toBe("deferred");
    await expect(page.locator("#updateOverlay")).toHaveClass(/hidden/);
    expect(page.url()).not.toContain("?v=");
  });
});
