/**
 * Unit Tests for HTML escaping and rendering safety in music lists
 * (favorites tab, library tabs, search dropdown, music tooltip, favorite buttons)
 */

import {expect, test} from "@playwright/test";

// A crafted video title that breaks out of a double-quoted attribute if quotes are not escaped
const EVIL_TITLE = "Pump \" onmouseover=\"window.__xss=1\" x=\"it's <b>loud</b> & hard";

test.describe("Music UI escaping - Unit Tests", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
    await page.evaluate(() => localStorage.removeItem("workout-timer-favorites"));
  });

  test("escapeHtml escapes quotes as well as tags and ampersands", async ({page}) => {
    const result = await page.evaluate(async (title) => {
      const {escapeHtml} = await import("/src/js/utils/dom.js");
      return {
        escaped: escapeHtml(title),
        nullish: [escapeHtml(null), escapeHtml(undefined)],
        number: escapeHtml(42)
      };
    }, EVIL_TITLE);

    expect(result.escaped).not.toContain("\"");
    expect(result.escaped).not.toContain("'");
    expect(result.escaped).not.toContain("<");
    expect(result.escaped).toContain("&quot;");
    expect(result.escaped).toContain("&#39;");
    expect(result.escaped).toContain("&amp;");
    expect(result.nullish).toEqual(["", ""]);
    expect(result.number).toBe("42");
  });

  test("all module-level escapeHtml helpers are quote-safe", async ({page}) => {
    const results = await page.evaluate(async () => {
      const lib = await import("/src/js/ui/library-ui.js");
      const fav = await import("/src/js/modules/favorites-ui/utils.js");
      const dd = await import("/src/js/components/search-dropdown/utils.js");
      const {UIControls} = await import("/src/js/modules/youtube/ui-controls.js");
      const ui = new UIControls({}, {});
      const input = "a\"b'c";
      return [lib.escapeHtml(input), fav.escapeHtml(input), dd.escapeHtml(input), ui.escapeHtml(input)];
    });

    results.forEach(r => expect(r).toBe("a&quot;b&#39;c"));
  });

  test("favorites tab rendering keeps a quote-laden title inside its attribute", async ({page}) => {
    const result = await page.evaluate(async (title) => {
      localStorage.setItem("workout-timer-favorites", JSON.stringify([{
        videoId: "dQw4w9WgXcQ",
        title,
        channel: "Chan \"nel\"",
        duration: 200,
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        thumbnail: "https://img.youtube.com/vi/dQw4w9WgXcQ/mqdefault.jpg\" onerror=\"window.__xss=2",
        favoritedAt: new Date().toISOString()
      }]));

      const {renderFavorites} = await import("/src/js/modules/favorites-ui/rendering.js");
      const container = document.createElement("div");
      container.innerHTML = renderFavorites(() => null, () => null);
      const card = container.querySelector(".favorite-item");
      const img = container.querySelector("img.song-card-thumbnail");
      return {
        dataTitle: card.dataset.title,
        hasInjectedAttr: card.hasAttribute("onmouseover") || (img && img.hasAttribute("onerror")),
        titleText: container.querySelector(".song-card-title").textContent
      };
    }, EVIL_TITLE);

    expect(result.dataTitle).toBe(EVIL_TITLE);
    expect(result.titleText).toBe(EVIL_TITLE);
    expect(result.hasInjectedAttr).toBe(false);
  });

  test("search dropdown rendering keeps a quote-laden title inside its attribute", async ({page}) => {
    const result = await page.evaluate(async (title) => {
      const {createSearchDropdown} = await import("/src/js/components/search-dropdown.js");
      const input = document.createElement("input");
      document.body.appendChild(input);
      const dropdown = createSearchDropdown(input, {});
      dropdown.show([{
        id: "dQw4w9WgXcQ",
        title,
        description: "Chan\"nel",
        thumbnail: "https://i.ytimg.com/vi/x/mq.jpg",
        duration: 125,
        url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        type: "video"
      }]);
      const item = dropdown.dropdown.querySelector(".search-dropdown-item");
      const out = {
        dataTitle: item.dataset.title,
        injected: item.hasAttribute("onmouseover") ||
          !!dropdown.dropdown.querySelector("[onmouseover]")
      };
      dropdown.destroy();
      input.remove();
      return out;
    }, EVIL_TITLE);

    expect(result.dataTitle).toBe(EVIL_TITLE);
    expect(result.injected).toBe(false);
  });

  test("music tooltip escapes the video ID", async ({page}) => {
    const injected = await page.evaluate(async () => {
      const {UIControls} = await import("/src/js/modules/youtube/ui-controls.js");
      const fakePlayer = {videoTitle: "Song", videoId: "<img src=x id=xssimg>"};
      const fakeControls = {getDuration: () => 0, getCurrentTime: () => 0};
      const ui = new UIControls(fakePlayer, fakeControls);
      ui.showMusicControls();
      ui.stopProgressUpdates();
      return !!document.querySelector("#musicTooltip #xssimg");
    });

    expect(injected).toBe(false);
  });

  test("library formatDuration never renders NaN for missing durations", async ({page}) => {
    const results = await page.evaluate(async () => {
      const {formatDuration} = await import("/src/js/ui/library-ui.js");
      return [formatDuration(undefined), formatDuration(null), formatDuration(NaN), formatDuration(-5), formatDuration(65), formatDuration(3725)];
    });

    expect(results).toEqual(["0:00", "0:00", "0:00", "0:00", "1:05", "1:02:05"]);
  });

  test("favorite button toggle works for a stored ID containing quotes", async ({page}) => {
    const result = await page.evaluate(async () => {
      const {setupFavoriteButtons, createFavoriteButtonHTML} = await import("/src/js/utils/favorite-button.js");
      const {isFavorite} = await import("/src/js/modules/favorites.js");

      const weirdId = "ab\"c\\d";
      const container = document.createElement("div");
      container.innerHTML = `<div class="song-card" data-title="T" data-channel="C" data-url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"></div>`;
      const card = container.firstElementChild;
      card.setAttribute("data-video-id", weirdId);
      card.insertAdjacentHTML("beforeend", createFavoriteButtonHTML(weirdId));
      document.body.appendChild(container);

      const notifications = [];
      setupFavoriteButtons(container, (msg, isError) => notifications.push({msg, isError}));
      container.querySelector("[data-action='toggle-favorite']").click();
      container.remove();

      return {
        favorited: isFavorite(weirdId),
        notifications
      };
    });

    expect(result.favorited).toBe(true);
    expect(result.notifications).toHaveLength(1);
    expect(result.notifications[0].isError).toBe(false);
  });
});
