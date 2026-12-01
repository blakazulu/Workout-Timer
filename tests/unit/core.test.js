/**
 * Unit Tests for core modules: event bus and analytics resilience
 */

import {expect, test} from "@playwright/test";

test.describe("Event bus - Unit Tests", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
  });

  test("a once() handler does not cause the next subscriber to be skipped", async ({page}) => {
    const calls = await page.evaluate(async () => {
      const {EventBus} = await import("/src/js/core/event-bus.js");
      const bus = new EventBus();
      const calls = [];
      bus.once("test:event", () => calls.push("once"));
      bus.on("test:event", () => calls.push("second"));
      bus.on("test:event", () => calls.push("third"));

      bus.emit("test:event");
      bus.emit("test:event");
      return calls;
    });

    expect(calls).toEqual(["once", "second", "third", "second", "third"]);
  });

  test("unsubscribing inside a handler does not skip other handlers", async ({page}) => {
    const calls = await page.evaluate(async () => {
      const {EventBus} = await import("/src/js/core/event-bus.js");
      const bus = new EventBus();
      const calls = [];
      const unsub = bus.on("x", () => {
        calls.push("a");
        unsub();
      });
      bus.on("x", () => calls.push("b"));
      bus.emit("x");
      return {calls, remaining: bus.listenerCount("x")};
    });

    expect(calls.calls).toEqual(["a", "b"]);
    expect(calls.remaining).toBe(1);
  });
});

test.describe("Analytics - Unit Tests", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
  });

  test("init never throws when storage access is blocked", async ({page}) => {
    const result = await page.evaluate(async () => {
      const {Analytics} = await import("/src/js/core/analytics.js");
      const original = {
        getItem: Storage.prototype.getItem,
        setItem: Storage.prototype.setItem,
        removeItem: Storage.prototype.removeItem
      };
      const deny = () => {
        throw new DOMException("Access is denied for this document.", "SecurityError");
      };
      Storage.prototype.getItem = deny;
      Storage.prototype.setItem = deny;
      Storage.prototype.removeItem = deny;

      const out = {};
      try {
        const analytics = new Analytics();
        analytics.init({apiKey: "phc_test_key"});
        out.enabled = analytics.isEnabled();
        analytics.track("some_event", {a: 1});
        analytics.optOut();
        analytics.optIn();
        out.threw = false;
      } catch (error) {
        out.threw = true;
        out.error = String(error);
      } finally {
        Object.assign(Storage.prototype, original);
      }
      return out;
    });

    expect(result.threw).toBe(false);
    expect(result.enabled).toBe(false);
  });
});
