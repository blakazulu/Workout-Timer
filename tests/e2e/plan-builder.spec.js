/**
 * E2E Tests for Simplified 2-Step Plan Builder
 * Tests custom plan creation with simplified workflow
 */

import {expect, test} from "@playwright/test";
import {
  clearStorage,
  waitForAppReady,
  wait,
  disablePostHog
} from "../helpers/test-helpers.js";

test.describe("Plan Builder - Opening and Closing", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await page.goto("/");
    await waitForAppReady(page);
    await clearStorage(page);
  });

  test("should open plan builder from My Plans tab", async ({page}) => {
    await page.locator("#settingsPlanBtn").click();
    await wait(300);
    await page.locator(".plan-mode-tab[data-mode='custom']").click();
    await wait(300);

    const createBtn = page.locator("#createCustomPlanBtn");
    await createBtn.click();
    await wait(500);

    const builderPopover = page.locator("#planBuilderPopover");
    const isOpen = await builderPopover.evaluate(el => el.matches(":popover-open"));

    expect(isOpen).toBe(true);
  });

  test("should close plan builder when clicking close button", async ({page}) => {
    await page.locator("#settingsPlanBtn").click();
    await wait(300);
    await page.locator(".plan-mode-tab[data-mode='custom']").click();
    await wait(300);
    await page.locator("#createCustomPlanBtn").click();
    await wait(500);

    const closeBtn = page.locator(".plan-builder-close");
    await closeBtn.click();
    await wait(300);

    const builderPopover = page.locator("#planBuilderPopover");
    const isOpen = await builderPopover.evaluate(el => el.matches(":popover-open"));

    expect(isOpen).toBe(false);
  });

  test("should show 'Create Custom Plan' title for new plans", async ({page}) => {
    await page.locator("#settingsPlanBtn").click();
    await wait(300);
    await page.locator(".plan-mode-tab[data-mode='custom']").click();
    await wait(300);
    await page.locator("#createCustomPlanBtn").click();
    await wait(500);

    const title = await page.locator("#planBuilderTitle").textContent();

    expect(title).toContain("Create Custom Plan");
  });

  test("should start on Step 1 (Segments)", async ({page}) => {
    await page.locator("#settingsPlanBtn").click();
    await wait(300);
    await page.locator(".plan-mode-tab[data-mode='custom']").click();
    await wait(300);
    await page.locator("#createCustomPlanBtn").click();
    await wait(500);

    const step1 = page.locator("#stepSegments");
    const step2 = page.locator("#stepDetails");

    const step1Hidden = await step1.isHidden();
    const step2Hidden = await step2.isHidden();

    expect(step1Hidden).toBe(false);
    expect(step2Hidden).toBe(true);
  });
});

test.describe("Plan Builder - Step 1: Add Segments", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await page.goto("/");
    await waitForAppReady(page);
    await clearStorage(page);

    // Open plan builder
    await page.locator("#settingsPlanBtn").click();
    await wait(300);
    await page.locator(".plan-mode-tab[data-mode='custom']").click();
    await wait(300);
    await page.locator("#createCustomPlanBtn").click();
    await wait(500);
  });

  test("should show 'Add Segment' button", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await expect(addBtn).toBeVisible();
  });

  test("should show empty state initially", async ({page}) => {
    const emptyState = page.locator("#segmentsEmpty");
    await expect(emptyState).toBeVisible();
  });

  test("should show segment config when clicking 'Add Segment'", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const segmentConfig = page.locator("#segmentForm");
    const isHidden = await segmentConfig.isHidden();

    expect(isHidden).toBe(false);
  });

  test("should disable 'Add Segment' button when config is open", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const isDisabled = await addBtn.isDisabled();
    expect(isDisabled).toBe(true);
  });

  test("should hide segment config when clicking 'Cancel'", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const cancelBtn = page.locator("#cancelSegmentBtn");
    await cancelBtn.click();
    await wait(200);

    const segmentConfig = page.locator("#segmentForm");
    const isHidden = await segmentConfig.isHidden();

    expect(isHidden).toBe(true);
  });

  test("should populate duration input when selecting segment type", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("warmup");
    await wait(200);

    const durationInput = page.locator("#segmentDuration");
    const value = await durationInput.inputValue();

    expect(parseInt(value)).toBe(300); // Default warmup duration
  });

  test("should enable 'Add to Plan' button when type and duration are set", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    const durationInput = page.locator("#segmentDuration");
    const confirmBtn = page.locator("#confirmSegmentBtn");

    // Initially disabled
    let isDisabled = await confirmBtn.isDisabled();
    expect(isDisabled).toBe(true);

    // Select type
    await typeSelect.selectOption("work");
    await wait(200);

    // Should be enabled after both are set
    isDisabled = await confirmBtn.isDisabled();
    expect(isDisabled).toBe(false);
  });

  test("should add segment to list when confirmed", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    const confirmBtn = page.locator("#confirmSegmentBtn");

    await typeSelect.selectOption("work");
    await wait(200);

    await confirmBtn.click();
    await wait(300);

    const segmentCards = page.locator(".segment-card");
    const count = await segmentCards.count();

    expect(count).toBe(1);
  });

  test("should hide empty state after adding segment", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("work");
    await wait(200);

    const confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    const emptyState = page.locator("#segmentsEmpty");
    const isVisible = await emptyState.isVisible();

    expect(isVisible).toBe(false);
  });

  test("should update total duration when adding segment", async ({page}) => {
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("work");
    await wait(200);

    const confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    const totalDuration = page.locator("#totalDuration");
    const text = await totalDuration.textContent();

    expect(text).toContain("30 sec"); // Default work duration
  });

  test("should enable 'Next' button after adding segment", async ({page}) => {
    const nextBtn = page.locator("#nextToStep2Btn");

    // Initially disabled
    let isDisabled = await nextBtn.isDisabled();
    expect(isDisabled).toBe(true);

    // Add segment
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("work");
    await wait(200);

    const confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    // Should be enabled now
    isDisabled = await nextBtn.isDisabled();
    expect(isDisabled).toBe(false);
  });

  test("should allow editing existing segment", async ({page}) => {
    // Add segment first
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("work");
    await wait(200);

    const confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    // Edit segment
    const editBtn = page.locator(".segment-edit-btn").first();
    await editBtn.click();
    await wait(200);

    // Config should be shown with existing values
    const segmentConfig = page.locator("#segmentForm");
    const isHidden = await segmentConfig.isHidden();
    expect(isHidden).toBe(false);

    const durationInput = page.locator("#segmentDuration");
    const value = await durationInput.inputValue();
    expect(parseInt(value)).toBe(30); // Work default
  });

  test("should allow deleting segment", async ({page}) => {
    // Add segment first
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("work");
    await wait(200);

    const confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    // Delete segment
    const deleteBtn = page.locator(".segment-delete-btn").first();
    await deleteBtn.click();
    await wait(300);

    // Should show empty state again
    const emptyState = page.locator("#segmentsEmpty");
    const isVisible = await emptyState.isVisible();
    expect(isVisible).toBe(true);
  });
});

test.describe("Plan Builder - Step 2: Plan Details", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await page.goto("/");
    await waitForAppReady(page);
    await clearStorage(page);

    // Open plan builder and add a segment
    await page.locator("#settingsPlanBtn").click();
    await wait(300);
    await page.locator(".plan-mode-tab[data-mode='custom']").click();
    await wait(300);
    await page.locator("#createCustomPlanBtn").click();
    await wait(500);

    // Add segment
    const addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    const typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("work");
    await wait(200);

    const confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    // Go to step 2
    const nextBtn = page.locator("#nextToStep2Btn");
    await nextBtn.click();
    await wait(300);
  });

  test("should show Step 2 form fields", async ({page}) => {
    const planName = page.locator("#planName");
    const planDescription = page.locator("#planDescription");

    await expect(planName).toBeVisible();
    await expect(planDescription).toBeVisible();
  });

  test("should allow going back to Step 1", async ({page}) => {
    const backBtn = page.locator("#backToStep1Btn");
    await backBtn.click();
    await wait(300);

    const step1 = page.locator("#stepSegments");
    const step2 = page.locator("#stepDetails");

    const step1Hidden = await step1.isHidden();
    const step2Hidden = await step2.isHidden();

    expect(step1Hidden).toBe(false);
    expect(step2Hidden).toBe(true);
  });

  test("should validate plan name is required", async ({page}) => {
    const saveBtn = page.locator("#savePlanBtn");
    await saveBtn.click();
    await wait(300);

    const errorMessage = page.locator("#nameError");
    const isVisible = await errorMessage.isVisible();

    expect(isVisible).toBe(true);
  });

  test("should save plan with valid data", async ({page}) => {
    const planName = page.locator("#planName");
    await planName.fill("My Test Workout");

    const saveBtn = page.locator("#savePlanBtn");
    await saveBtn.click();
    await wait(600);

    // Builder should close
    const builderPopover = page.locator("#planBuilderPopover");
    const isOpen = await builderPopover.evaluate(el => el.matches(":popover-open"));

    expect(isOpen).toBe(false);

    // Plan should be saved
    const savedPlans = await page.evaluate(async () => {
      const {loadPlans} = await import("/src/js/modules/plans/storage.js");
      return loadPlans();
    });

    expect(savedPlans.length).toBeGreaterThan(0);
    expect(savedPlans[0].name).toBe("My Test Workout");
  });
});

test.describe("Plan Builder - Complete Workflow", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await page.goto("/");
    await waitForAppReady(page);
    await clearStorage(page);
  });

  test("should create a complete plan with multiple segments", async ({page}) => {
    // Open plan builder
    await page.locator("#settingsPlanBtn").click();
    await wait(300);
    await page.locator(".plan-mode-tab[data-mode='custom']").click();
    await wait(300);
    await page.locator("#createCustomPlanBtn").click();
    await wait(500);

    // Add Warm-up segment
    let addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    let typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("warmup");
    await wait(200);

    let confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    // Add Work segment
    addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("work");
    await wait(200);

    confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    // Add Rest segment
    addBtn = page.locator("#addSegmentBtn");
    await addBtn.click();
    await wait(200);

    typeSelect = page.locator("#segmentTypeSelect");
    await typeSelect.selectOption("rest");
    await wait(200);

    confirmBtn = page.locator("#confirmSegmentBtn");
    await confirmBtn.click();
    await wait(300);

    // Verify 3 segments
    const segmentCards = page.locator(".segment-card");
    const count = await segmentCards.count();
    expect(count).toBe(3);

    // Go to Step 2
    const nextBtn = page.locator("#nextToStep2Btn");
    await nextBtn.click();
    await wait(300);

    // Fill plan details
    const planName = page.locator("#planName");
    await planName.fill("Complete HIIT Workout");

    const planDescription = page.locator("#planDescription");
    await planDescription.fill("High intensity interval training with rest periods");

    // Save plan
    const saveBtn = page.locator("#savePlanBtn");
    await saveBtn.click();
    await wait(600);

    // Verify plan saved
    const savedPlans = await page.evaluate(async () => {
      const {loadPlans} = await import("/src/js/modules/plans/storage.js");
      return loadPlans();
    });

    expect(savedPlans.length).toBe(1);
    expect(savedPlans[0].name).toBe("Complete HIIT Workout");
    expect(savedPlans[0].segments.length).toBe(3);
  });
});

test.describe("Plan Builder - Segment editing edge cases", () => {
  test.beforeEach(async ({page}) => {
    await disablePostHog(page);
    await page.goto("/");
    await waitForAppReady(page);
    await clearStorage(page);
    await page.evaluate(async () => {
      const {eventBus} = await import("/src/js/core/event-bus.js");
      eventBus.emit("plan-builder:open");
    });
    await wait(300);
  });

  async function addSegment(page, type, duration) {
    await expect(page.locator("#addSegmentBtn")).toBeEnabled();
    await page.locator("#addSegmentBtn").click();
    await expect(page.locator("#segmentForm")).toBeVisible();
    await page.locator("#segmentTypeSelect").selectOption(type);
    if (duration !== undefined) {
      await page.locator("#segmentDuration").fill(String(duration));
    }
    await page.locator("#confirmSegmentBtn").click();
    await wait(100);
  }

  test("segment duration above the input maximum is clamped to 60 min", async ({page}) => {
    await addSegment(page, "work", 99999);

    await expect(page.locator(".segment-card .segment-duration").first()).toHaveText("60 min");
  });

  test("confirm button says Add again after editing a segment", async ({page}) => {
    await addSegment(page, "work", 30);
    await page.locator(".segment-edit-btn").first().click();
    await expect(page.locator("#confirmSegmentBtn")).toHaveText("Update");
    await page.locator("#confirmSegmentBtn").click();

    await page.locator("#addSegmentBtn").click();
    await expect(page.locator("#confirmSegmentBtn")).toHaveText("Add");
  });

  test("dragging a segment keeps edit buttons and the saved order in sync with the list", async ({page}) => {
    await addSegment(page, "prepare", 120);
    await addSegment(page, "work", 30);
    await addSegment(page, "rest", 15);

    // Native drag and drop does not register in headless Chromium, so do what
    // Sortable does on drop: move the card in the DOM, then call its onEnd with
    // the indices Sortable reports. Those count every child of #segmentsList,
    // including the hidden "No segments yet" element at index 0, so moving the
    // last card (index 3) to the top (index 1) is reported as 3 -> 1.
    await page.evaluate(() => {
      const list = document.getElementById("segmentsList");
      const sortableKey = Object.keys(list).find(key => key.startsWith("Sortable"));
      const sortable = list[sortableKey];
      const cardEls = list.querySelectorAll(".segment-card");
      list.insertBefore(cardEls[2], cardEls[0]);
      sortable.options.onEnd({oldIndex: 3, newIndex: 1, item: cardEls[2]});
    });
    await wait(100);

    const cards = page.locator(".segment-card");
    const domOrder = await cards.evaluateAll(els => els.map(el => el.dataset.type));
    expect(domOrder).toEqual(["rest", "prepare", "work"]);

    // Edit button on the first card must open that card's segment
    await cards.nth(0).locator(".segment-edit-btn").click();
    await expect(page.locator("#segmentTypeSelect")).toHaveValue(domOrder[0]);
    await page.locator("#cancelSegmentBtn").click();

    await page.locator("#nextToStep2Btn").click();
    await page.locator("#planName").fill("Reordered Plan");
    await page.locator("#savePlanBtn").click();
    await wait(300);

    const saved = await page.evaluate(async () => {
      const {loadPlans} = await import("/src/js/modules/plans/storage.js");
      return loadPlans()[0].segments.map(s => s.type);
    });
    expect(saved).toEqual(domOrder);
  });
});
