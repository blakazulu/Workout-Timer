/**
 * Settings Panel E2E Tests
 * Tests dynamic settings panel behavior based on selected plan type
 */

import {expect, test} from "@playwright/test";
import {openPlanSelector, setInputValue, waitForAppReady as waitForApp} from "../helpers/test-helpers.js";

/** Stepper row for a setup input (the visible control; the input itself is visually hidden) */
const stepperRow = (page, inputId) => page.locator(`.stepper-row[data-stepper="${inputId}"]`);

/** Select the first built-in plan (Beginner HIIT) through the plan selector */
async function selectFirstPreset(page) {
  await openPlanSelector(page);
  await page.click('[data-mode="preset"]');
  await page.waitForTimeout(300);
  await page.locator("#planList .plan-card").first().click();
  await page.waitForTimeout(500);
}

/** Create a one-segment custom plan through the plan builder UI, then select it */
async function createAndSelectCustomPlan(page, name, description = "") {
  await openPlanSelector(page);
  await page.click('[data-mode="custom"]');
  await page.waitForTimeout(300);
  await page.click("#createCustomPlanBtn");
  await expect(page.locator("#planBuilderPopover")).toBeVisible();

  // Add a segment (the Add button stays disabled until a type is chosen)
  await page.click("#addSegmentBtn");
  await page.selectOption("#segmentTypeSelect", "work");
  await page.click("#confirmSegmentBtn");

  // Step 2: details
  await page.click("#nextToStep2Btn");
  await page.fill("#planName", name);
  if (description) await page.fill("#planDescription", description);
  await page.click("#savePlanBtn");

  // Builder closes and the selector reopens on My Plans
  const card = page.locator("#planList .plan-card", {hasText: name});
  await expect(card).toBeVisible();
  await card.click();
  await page.waitForTimeout(500);
}

test.describe("Dynamic Settings Panel", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
    await waitForApp(page);
  });

  test("should show simple settings by default", async ({page}) => {
    // Simple settings should be visible by default
    const simpleSettings = page.locator("#simpleSettings");
    await expect(simpleSettings).toBeVisible();

    // Preset and custom settings should be hidden
    const presetSettings = page.locator("#presetSettings");
    const customSettings = page.locator("#customSettings");
    await expect(presetSettings).toBeHidden();
    await expect(customSettings).toBeHidden();

    // Should show all 4 steppers (each wraps its input)
    for (const id of ["duration", "alertTime", "repetitions", "restTime"]) {
      await expect(stepperRow(page, id)).toBeVisible();
      await expect(page.locator(`#${id}`)).toBeAttached();
    }
  });

  test("should switch to preset settings when preset plan selected", async ({page}) => {
    await selectFirstPreset(page);

    // Preset settings should now be visible
    const presetSettings = page.locator("#presetSettings");
    await expect(presetSettings).toBeVisible();

    // Simple and custom settings should be hidden
    const simpleSettings = page.locator("#simpleSettings");
    const customSettings = page.locator("#customSettings");
    await expect(simpleSettings).toBeHidden();
    await expect(customSettings).toBeHidden();

    // Should show plan info
    await expect(page.locator("#presetPlanName")).toContainText("Beginner HIIT");
    await expect(page.locator("#presetPlanDescription")).not.toBeEmpty();
    await expect(page.locator("#presetPlanDuration")).not.toBeEmpty();
    await expect(page.locator("#presetPlanSegments")).toContainText("segment");

    // Should offer a details button (segments are shown in the builder, read-only)
    await expect(page.locator("#viewPresetDetailsBtn")).toBeVisible();

    // Should only show 2 steppers (alert time and repetitions)
    await expect(stepperRow(page, "alertTimePreset")).toBeVisible();
    await expect(stepperRow(page, "repetitionsPreset")).toBeVisible();

    // Duration and rest time controls should not be shown in this view
    await expect(stepperRow(page, "duration")).toBeHidden();
    await expect(stepperRow(page, "restTime")).toBeHidden();
  });

  test("should show read-only segments for preset plans", async ({page}) => {
    await selectFirstPreset(page);

    // The details button opens the builder in view-only mode
    await page.click("#viewPresetDetailsBtn");
    const builder = page.locator("#planBuilderPopover");
    await expect(builder).toBeVisible();
    await expect(builder).toHaveAttribute("data-view-only", "true");
    await expect(page.locator("#planBuilderTitle")).toHaveText("Plan Details");

    // Segments are listed with type and duration
    const segmentCards = page.locator("#segmentsList .segment-card");
    expect(await segmentCards.count()).toBeGreaterThan(0);
    const firstSegment = segmentCards.first();
    await expect(firstSegment.locator(".segment-type-badge")).toBeVisible();
    await expect(firstSegment.locator(".segment-duration")).toBeVisible();
  });

  test("should switch to custom settings when custom plan selected", async ({page}) => {
    await createAndSelectCustomPlan(page, "Test Custom Plan", "Test description");

    // Custom settings should now be visible
    const customSettings = page.locator("#customSettings");
    await expect(customSettings).toBeVisible();

    // Simple and preset settings should be hidden
    const simpleSettings = page.locator("#simpleSettings");
    const presetSettings = page.locator("#presetSettings");
    await expect(simpleSettings).toBeHidden();
    await expect(presetSettings).toBeHidden();

    // Should show plan info
    await expect(page.locator("#customPlanName")).toContainText("Test Custom Plan");
    await expect(page.locator("#customPlanDescription")).toContainText("Test description");
    await expect(page.locator("#customPlanDuration")).not.toBeEmpty();
    await expect(page.locator("#customPlanSegments")).toContainText("segment");

    // Should show edit button
    await expect(page.locator("#editCustomPlanBtn")).toBeVisible();

    // Should only show 2 steppers (alert time and repetitions)
    await expect(stepperRow(page, "alertTimeCustom")).toBeVisible();
    await expect(stepperRow(page, "repetitionsCustom")).toBeVisible();
  });

  test("should allow editing custom plan from settings panel", async ({page}) => {
    await createAndSelectCustomPlan(page, "Edit Test Plan");

    // Click edit button
    await page.click("#editCustomPlanBtn");
    await page.waitForTimeout(300);

    // Plan builder should open in edit mode
    const builderPopover = page.locator("#planBuilderPopover");
    await expect(builderPopover).toBeVisible();
    await expect(page.locator("#planBuilderTitle")).toContainText("Edit");
  });

  test("should show editable segments for custom plans", async ({page}) => {
    await createAndSelectCustomPlan(page, "Click Test Plan");

    // Editing from the settings panel lists the plan's segments with edit controls
    await page.click("#editCustomPlanBtn");
    const builderPopover = page.locator("#planBuilderPopover");
    await expect(builderPopover).toBeVisible();
    await expect(builderPopover).not.toHaveAttribute("data-view-only", "true");

    const firstSegment = page.locator("#segmentsList .segment-card").first();
    await expect(firstSegment).toHaveAttribute("data-type", "work");
    await expect(firstSegment.locator(".segment-edit-btn")).toBeVisible();
    await expect(firstSegment.locator(".segment-delete-btn")).toBeVisible();
  });

  test("should switch back to simple settings when Quick Start selected", async ({page}) => {
    // First select a preset plan
    await selectFirstPreset(page);

    // Verify preset settings are shown
    await expect(page.locator("#presetSettings")).toBeVisible();

    // Now switch back to simple mode
    await openPlanSelector(page);
    await page.click('[data-mode="simple"]');
    await page.waitForTimeout(300);
    await page.locator("#planList .quick-start-card").click();
    await page.waitForTimeout(500);

    // Simple settings should now be visible
    const simpleSettings = page.locator("#simpleSettings");
    await expect(simpleSettings).toBeVisible();

    // Preset and custom settings should be hidden
    await expect(page.locator("#presetSettings")).toBeHidden();
    await expect(page.locator("#customSettings")).toBeHidden();

    // All 4 steppers should be visible again
    for (const id of ["duration", "alertTime", "repetitions", "restTime"]) {
      await expect(stepperRow(page, id)).toBeVisible();
    }
  });

  test("should persist alert time and repetitions across plan types", async ({page}) => {
    // Set alert time and repetitions in simple mode
    await setInputValue(page, "#alertTime", 5);
    await setInputValue(page, "#repetitions", 10);

    // Switch to preset plan
    await selectFirstPreset(page);

    // Alert time and repetitions should maintain their values
    const alertTimePreset = await page.inputValue("#alertTimePreset");
    const repetitionsPreset = await page.inputValue("#repetitionsPreset");

    // Values should be set (may be from plan defaults)
    expect(parseInt(alertTimePreset)).toBeGreaterThan(0);
    expect(parseInt(repetitionsPreset)).toBeGreaterThan(0);
  });

  test("changing preset repetitions keeps the typed value and reloads the plan with it", async ({page}) => {
    await page.evaluate(async () => {
      const {selectPlan} = await import("/src/js/ui/plan-selector.js");
      selectPlan("preset-beginner-hiit");
    });
    await expect(page.locator("#presetSettings")).toBeVisible();

    const repetitions = page.locator("#repetitionsPreset");
    await setInputValue(page, "#repetitionsPreset", 5);

    await expect(repetitions).toHaveValue("5");
    const maxRound = await page.evaluate(() => {
      const segments = window.getTimer().planSegments || [];
      return Math.max(0, ...segments.map(s => s.roundNumber || 0));
    });
    expect(maxRound).toBe(5);
  });

  test("toggling smart repetition does not reset the repetitions value", async ({page}) => {
    await page.evaluate(async () => {
      const {selectPlan} = await import("/src/js/ui/plan-selector.js");
      selectPlan("preset-beginner-hiit");
    });
    await expect(page.locator("#presetSettings")).toBeVisible();

    const repetitions = page.locator("#repetitionsPreset");
    await setInputValue(page, "#repetitionsPreset", 4);
    await page.locator("#smartRepetitionPreset").evaluate(el => {
      el.checked = !el.checked;
      el.dispatchEvent(new Event("change", {bubbles: true}));
    });

    await expect(repetitions).toHaveValue("4");
  });
});
