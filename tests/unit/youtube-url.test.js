/**
 * Unit Tests for YouTube URL parsing (utils/youtube-search.js)
 * Shared by the player, favorite buttons, mood/genre lists and the music library.
 */

import {expect, test} from "@playwright/test";

const ID = "dQw4w9WgXcQ";

test.describe("YouTube URL parsing - Unit Tests", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
  });

  test("extracts the video ID from all common YouTube URL shapes", async ({page}) => {
    const cases = [
      `https://www.youtube.com/watch?v=${ID}`,
      `https://youtube.com/watch?v=${ID}&t=42s`,
      `https://www.youtube.com/watch?list=PLabc123&index=2&v=${ID}`,
      `https://www.youtube.com/watch?feature=share&v=${ID}#t=10`,
      `https://m.youtube.com/watch?v=${ID}`,
      `https://music.youtube.com/watch?v=${ID}&si=abcdef`,
      `https://www.youtube.com/shorts/${ID}`,
      `https://youtube.com/shorts/${ID}?feature=share`,
      `https://www.youtube.com/embed/${ID}?autoplay=1`,
      `https://www.youtube-nocookie.com/embed/${ID}`,
      `https://www.youtube.com/live/${ID}?si=xyz`,
      `https://youtu.be/${ID}`,
      `https://youtu.be/${ID}?t=30`,
      `https://youtu.be/${ID}/`,
      `https://youtu.be/${ID}#t=30`,
      `youtu.be/${ID}`,
      `www.youtube.com/watch?v=${ID}`,
      `  https://www.youtube.com/watch?v=${ID}  `
    ];

    const results = await page.evaluate(async (urls) => {
      const {extractVideoId} = await import("/src/js/utils/youtube-search.js");
      return urls.map(url => extractVideoId(url));
    }, cases);

    results.forEach((result, i) => {
      expect(result, cases[i]).toBe(ID);
    });
  });

  test("rejects non-video and malformed URLs", async ({page}) => {
    const cases = [
      "",
      null,
      "not a url",
      "https://www.youtube.com/playlist?list=PLabc123",
      "https://www.youtube.com/watch?v=short",
      "https://www.youtube.com/watch?v=<img src=x onerror=alert(1)>",
      `https://www.youtube.com/watch?v=${ID}"onmouseover="x`,
      `https://evil.example.com/watch?v=${ID}`,
      `https://notyoutube.com/watch?v=${ID}`,
      "https://www.youtube.com/@somechannel",
      "https://youtu.be/"
    ];

    const results = await page.evaluate(async (urls) => {
      const {extractVideoId} = await import("/src/js/utils/youtube-search.js");
      return urls.map(url => extractVideoId(url));
    }, cases);

    results.forEach((result, i) => {
      expect(result, String(cases[i])).toBeNull();
    });
  });

  test("the player uses the shared parser (shorts links load, junk is rejected)", async ({page}) => {
    // Keep the real IFrame API out of the test
    await page.route("**/www.youtube.com/iframe_api", route => route.abort());

    const results = await page.evaluate(async (id) => {
      const {YouTubePlayer} = await import("/src/js/modules/youtube/player.js");
      const player = new YouTubePlayer("#youtube-player-iframe");
      return [
        player.extractVideoId(`https://youtube.com/shorts/${id}`),
        player.extractVideoId(`https://music.youtube.com/watch?v=${id}`),
        player.extractVideoId("https://www.youtube.com/watch?v=<b>bad</b>")
      ];
    }, ID);

    expect(results).toEqual([ID, ID, null]);
  });

  test("isYouTubeUrl recognises shorts links typed without a protocol", async ({page}) => {
    const results = await page.evaluate(async (id) => {
      const {isYouTubeUrl} = await import("/src/js/utils/youtube-search.js");
      return [
        isYouTubeUrl(`youtube.com/shorts/${id}`),
        isYouTubeUrl(`youtu.be/${id}`),
        isYouTubeUrl("eminem workout mix")
      ];
    }, ID);

    expect(results).toEqual([true, true, false]);
  });
});
