/**
 * Unit Tests for Workout Plans Module
 * Tests plan CRUD operations, validation, presets, and storage
 *
 * Runs the real modules in the browser (Playwright), like the other unit tests.
 * Checks already covered by plan-storage, plan-presets and segment-types tests
 * are left to those files; this file keeps the rest (category filters, intensity
 * names, duration filters, invalid segments, active plan cleanup on delete,
 * usage ranking, Quick Start without rest, clearing all plans).
 */

import {expect, test} from "@playwright/test";

/** Load the plan modules into window.__plans and start from empty storage */
async function loadPlanModules(page) {
  await page.goto("/");
  await page.evaluate(async () => {
    const storage = await import("/src/js/modules/plans/storage.js");
    const presets = await import("/src/js/modules/plans/presets.js");
    const segmentTypes = await import("/src/js/modules/plans/segment-types.js");
    window.__plans = {...storage, ...presets, ...segmentTypes};
    localStorage.clear();
  });
}

const WARMUP = {type: "warmup", duration: 300, intensity: "light", name: "Warm-up", soundCue: "none"};

test.describe("Workout Plans - Segment Types", () => {
  test.beforeEach(async ({page}) => {
    await loadPlanModules(page);
  });

  test("should filter segment types by category", async ({page}) => {
    const result = await page.evaluate(() => {
      const {getSegmentTypesByCategory, SEGMENT_CATEGORIES} = window.__plans;
      const workTypes = getSegmentTypesByCategory(SEGMENT_CATEGORIES.WORK);
      return {
        count: workTypes.length,
        allWork: workTypes.every(t => t.category === SEGMENT_CATEGORIES.WORK)
      };
    });

    expect(result.count).toBeGreaterThan(0);
    expect(result.allWork).toBe(true);
  });

  test("should return intensity display names", async ({page}) => {
    const names = await page.evaluate(() => {
      const {getIntensityDisplayName, INTENSITY_LEVELS} = window.__plans;
      return {
        light: getIntensityDisplayName(INTENSITY_LEVELS.LIGHT),
        max: getIntensityDisplayName(INTENSITY_LEVELS.MAX)
      };
    });

    expect(names).toEqual({light: "Light", max: "Maximum"});
  });
});

test.describe("Workout Plans - Presets", () => {
  test.beforeEach(async ({page}) => {
    await loadPlanModules(page);
  });

  test("should filter presets by duration", async ({page}) => {
    const result = await page.evaluate(() => {
      const shortWorkouts = window.__plans.getPresetsByDuration(0, 900); // 0-15 minutes
      return {
        count: shortWorkouts.length,
        allShort: shortWorkouts.every(p => p.duration <= 900)
      };
    });

    expect(result.count).toBeGreaterThan(0);
    expect(result.allShort).toBe(true);
  });

  test("Beginner HIIT starts with a warm-up", async ({page}) => {
    const firstType = await page.evaluate(() => {
      const beginner = window.__plans.getAllPresets().find(p => p.name === "Beginner HIIT");
      return beginner.segments[0].type;
    });

    expect(firstType).toBe("warmup");
  });
});

test.describe("Workout Plans - Validation", () => {
  test.beforeEach(async ({page}) => {
    await loadPlanModules(page);
  });

  /** Validate a two-segment plan after applying a change to it */
  async function validateWith(page, change) {
    return await page.evaluate((change) => {
      const plan = {
        name: "Test Plan",
        description: "Test description",
        mode: "custom",
        segments: [
          {type: "warmup", duration: 300, intensity: "light", name: "Warm-up", soundCue: "none"},
          {type: "hiit-work", duration: 40, intensity: "very-hard", name: "Work", soundCue: "alert"}
        ]
      };
      if (change === "invalidType") plan.segments[0].type = "invalid-type";
      if (change === "negativeDuration") plan.segments[0].duration = -10;
      return window.__plans.validatePlan(plan);
    }, change);
  }

  test("should validate correct plan structure", async ({page}) => {
    const result = await validateWith(page, null);

    expect(result.isValid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  test("should reject plan with invalid segment type", async ({page}) => {
    const result = await validateWith(page, "invalidType");

    expect(result.isValid).toBe(false);
    expect(result.errors.some(e => e.includes("Invalid segment type"))).toBe(true);
  });

  test("should reject plan with negative segment duration", async ({page}) => {
    const result = await validateWith(page, "negativeDuration");

    expect(result.isValid).toBe(false);
    expect(result.errors.some(e => e.includes("Duration"))).toBe(true);
  });
});

test.describe("Workout Plans - Active Plan Management", () => {
  test.beforeEach(async ({page}) => {
    await loadPlanModules(page);
  });

  test("should clear active plan when deleted plan was active", async ({page}) => {
    const result = await page.evaluate((segment) => {
      const {savePlan, setActivePlan, loadActivePlan, deletePlan} = window.__plans;
      const saved = savePlan({name: "Plan to Delete", mode: "custom", segments: [segment]});
      setActivePlan(saved.planId);
      const activeBefore = loadActivePlan();
      deletePlan(saved.planId);
      return {planId: saved.planId, activeBefore, activeAfter: loadActivePlan()};
    }, WARMUP);

    expect(result.activeBefore).toBe(result.planId);
    expect(result.activeAfter).toBeNull();
  });
});

test.describe("Workout Plans - Usage Tracking", () => {
  test.beforeEach(async ({page}) => {
    await loadPlanModules(page);
  });

  test("should get most used plans", async ({page}) => {
    const result = await page.evaluate((segment) => {
      const {savePlan, incrementPlanUsage, getMostUsedPlans} = window.__plans;
      const plan1 = savePlan({name: "Plan 1", mode: "custom", segments: [segment]});
      const plan2 = savePlan({name: "Plan 2", mode: "custom", segments: [segment]});

      // Use plan2 more than plan1
      incrementPlanUsage(plan1.planId);
      incrementPlanUsage(plan2.planId);
      incrementPlanUsage(plan2.planId);

      const mostUsed = getMostUsedPlans(5);
      return {count: mostUsed.length, firstId: mostUsed[0].id, plan2Id: plan2.planId};
    }, WARMUP);

    expect(result.count).toBe(2);
    expect(result.firstId).toBe(result.plan2Id);
  });

  test("should get recent plans", async ({page}) => {
    const result = await page.evaluate(async (segment) => {
      const {savePlan, incrementPlanUsage, getRecentPlans} = window.__plans;
      const plan1 = savePlan({name: "Plan 1", mode: "custom", segments: [segment]});
      const plan2 = savePlan({name: "Plan 2", mode: "custom", segments: [segment]});

      incrementPlanUsage(plan1.planId);
      await new Promise(resolve => setTimeout(resolve, 20));
      incrementPlanUsage(plan2.planId);

      const recent = getRecentPlans(5);
      return {count: recent.length, firstId: recent[0].id, plan2Id: plan2.planId};
    }, WARMUP);

    expect(result.count).toBe(2);
    expect(result.firstId).toBe(result.plan2Id); // Most recent first
  });
});

test.describe("Workout Plans - Quick Start (Backward Compatibility)", () => {
  test.beforeEach(async ({page}) => {
    await loadPlanModules(page);
  });

  test("should create Quick Start plan without rest when restTime is 0", async ({page}) => {
    const segments = await page.evaluate(() => {
      const quickStart = window.__plans.createQuickStartPlan({
        duration: 30,
        restTime: 0,
        repetitions: 5,
        alertTime: 3
      });
      return quickStart.segments.map(s => s.type);
    });

    // One work segment per round and no rest segments
    expect(segments).toEqual(["hiit-work", "hiit-work", "hiit-work", "hiit-work", "hiit-work"]);
  });
});

test.describe("Workout Plans - Cleanup", () => {
  test.beforeEach(async ({page}) => {
    await loadPlanModules(page);
  });

  test("should clear all custom plans", async ({page}) => {
    const result = await page.evaluate((segment) => {
      const {savePlan, loadPlans, clearAllPlans, loadActivePlan, setActivePlan} = window.__plans;
      const plan1 = savePlan({name: "Plan 1", mode: "custom", segments: [segment]});
      savePlan({name: "Plan 2", mode: "custom", segments: [segment]});
      setActivePlan(plan1.planId);

      const countBefore = loadPlans().length;
      const cleared = clearAllPlans();
      return {countBefore, cleared, countAfter: loadPlans().length, active: loadActivePlan()};
    }, WARMUP);

    expect(result.countBefore).toBe(2);
    expect(result.cleared).toBe(true);
    expect(result.countAfter).toBe(0);
    expect(result.active).toBeNull();
  });
});
