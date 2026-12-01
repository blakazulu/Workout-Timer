/**
 * Unit tests for the screen wake lock manager and Quick Start segment loading
 */

import {expect, test} from "@playwright/test";

test.describe("Wake lock", () => {
  test.beforeEach(async ({page}) => {
    // Fake Wake Lock API whose request resolves only when the test says so
    await page.addInitScript(() => {
      window.__locks = {held: 0, pending: []};
      const api = {
        request() {
          return new Promise((resolve) => {
            window.__locks.pending.push(() => {
              window.__locks.held++;
              const sentinel = new EventTarget();
              sentinel.released = false;
              sentinel.release = async () => {
                if (!sentinel.released) {
                  sentinel.released = true;
                  window.__locks.held--;
                }
              };
              resolve(sentinel);
            });
          });
        }
      };
      Object.defineProperty(navigator, "wakeLock", {value: api, configurable: true});
    });
    await page.goto("/");
  });

  test("a lock that arrives after release is given straight back", async ({page}) => {
    const held = await page.evaluate(async () => {
      const {getWakeLock} = await import("/src/js/utils/wake-lock.js");
      const wl = getWakeLock();
      window.__locks.pending.length = 0;
      const requesting = wl.request();
      await wl.release(); // paused before the browser granted the lock
      window.__locks.pending.shift()();
      await requesting;
      await new Promise((r) => setTimeout(r, 0));
      return window.__locks.held;
    });
    expect(held).toBe(0);
  });

  test("a normal request holds exactly one lock until release", async ({page}) => {
    const r = await page.evaluate(async () => {
      const {getWakeLock} = await import("/src/js/utils/wake-lock.js");
      const wl = getWakeLock();
      await wl.release();
      window.__locks.pending.length = 0;
      const requesting = wl.request();
      window.__locks.pending.shift()();
      await requesting;
      const during = window.__locks.held;
      await wl.release();
      return {during, after: window.__locks.held};
    });
    expect(r).toEqual({during: 1, after: 0});
  });
});

test.describe("Quick Start rounds", () => {
  test("Quick Start runs each round once, not rounds x rounds", async ({page}) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await page.waitForFunction(() => typeof window.getTimer === "function" && window.getTimer());
    const r = await page.evaluate(() => {
      const timer = window.getTimer();
      return {
        reps: Number(document.getElementById("repetitions").value),
        rest: Number(document.getElementById("restTime").value),
        segments: timer.planSegments ? timer.planSegments.length : null
      };
    });
    // N work segments plus N-1 rest segments
    const expected = r.reps + (r.rest > 0 ? r.reps - 1 : 0);
    expect(r.segments).toBe(expected);
  });
});
