/**
 * Unit Tests for the embedding-error fallback (errors 101/150)
 * and music-library random song exclusion
 */

import {expect, test} from "@playwright/test";

test.describe("Embed fallback - Unit Tests", () => {
  test.beforeEach(async ({page}) => {
    await page.goto("/");
  });

  test("stops after 3 automatic alternatives that also refuse embedding, never re-picking a failed song", async ({page}) => {
    const result = await page.evaluate(async () => {
      const {createEmbeddingErrorHandler} = await import("/src/js/modules/youtube/embed-fallback.js");
      const {extractVideoId} = await import("/src/js/utils/youtube-search.js");
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));

      const pool = ["11111111111", "22222222222", "33333333333", "44444444444", "55555555555"];
      const excludes = [];
      const loads = [];
      const notifications = [];

      const player = {
        currentVideoId: "UUUUUUUUUUU", // the song the user picked
        async loadVideo(url) {
          loads.push(url);
          player.currentVideoId = extractVideoId(url);
          return true;
        }
      };

      const handler = createEmbeddingErrorHandler({
        getPlayer: () => player,
        pickAlternative: (exclude) => {
          excludes.push(exclude);
          const id = pool.find(p => !exclude.includes(p));
          return id ? {title: `Song ${id}`, url: `https://www.youtube.com/watch?v=${id}`} : null;
        },
        showNotification: (msg, isError) => notifications.push({msg, isError}),
        delayMs: 10
      });

      // User's song fails, then every alternative fails as well (YouTube fires onError once per load)
      for (let i = 0; i < 4; i++) {
        handler("Video owner has disabled embedding");
        await sleep(40);
      }

      return {loads, excludes, notifications};
    });

    expect(result.loads).toHaveLength(3);
    expect(result.excludes).toHaveLength(3);
    // Each pick excludes everything that already failed in this chain
    expect(result.excludes[1]).toEqual(["UUUUUUUUUUU", "11111111111"]);
    expect(result.excludes[2]).toEqual(["UUUUUUUUUUU", "11111111111", "22222222222"]);
    const errors = result.notifications.filter(n => n.isError);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors[0].msg).toContain("Could not find a playable song");
  });

  test("does not override a song the user picked while the fallback was pending", async ({page}) => {
    const loads = await page.evaluate(async () => {
      const {createEmbeddingErrorHandler} = await import("/src/js/modules/youtube/embed-fallback.js");
      const loads = [];
      const player = {
        currentVideoId: "UUUUUUUUUUU",
        async loadVideo(url) {
          loads.push(url);
          return true;
        }
      };
      const handler = createEmbeddingErrorHandler({
        getPlayer: () => player,
        pickAlternative: () => ({title: "Alt", url: "https://www.youtube.com/watch?v=11111111111"}),
        showNotification: () => {},
        delayMs: 50
      });

      handler("Video owner has disabled embedding");
      // User picks another song before the fallback fires
      player.currentVideoId = "XXXXXXXXXXX";
      await new Promise(r => setTimeout(r, 120));
      return loads;
    });

    expect(loads).toEqual([]);
  });

  test("a new user-picked song that fails starts a fresh retry chain", async ({page}) => {
    const loadsCount = await page.evaluate(async () => {
      const {createEmbeddingErrorHandler} = await import("/src/js/modules/youtube/embed-fallback.js");
      let loads = 0;
      const player = {
        currentVideoId: "UUUUUUUUUUU",
        async loadVideo() {
          loads++;
          return true;
        }
      };
      const handler = createEmbeddingErrorHandler({
        getPlayer: () => player,
        pickAlternative: () => ({title: "Alt", url: "https://www.youtube.com/watch?v=11111111111"}),
        showNotification: () => {},
        delayMs: 5
      });

      // Four separate user-picked songs failing: none of them is an automatic pick
      for (const id of ["U1111111111", "U2222222222", "U3333333333", "U4444444444"]) {
        player.currentVideoId = id;
        handler("Video owner has disabled embedding");
        await new Promise(r => setTimeout(r, 20));
      }
      return loads;
    });

    expect(loadsCount).toBe(4);
  });

  test("getRandomSong skips excluded video IDs", async ({page}) => {
    const result = await page.evaluate(async () => {
      const {getAllSongs, getRandomSong} = await import("/src/js/data/music-library.js");
      const {extractVideoId} = await import("/src/js/utils/youtube-search.js");
      const ids = [...new Set(getAllSongs().map(s => extractVideoId(s.url)).filter(Boolean))];
      const keep = ids[0];
      const excludeAllButOne = ids.slice(1);

      const picks = new Set();
      for (let i = 0; i < 20; i++) {
        const song = getRandomSong(excludeAllButOne);
        picks.add(song && extractVideoId(song.url));
      }

      return {
        total: ids.length,
        picks: [...picks],
        keep,
        allExcluded: getRandomSong(ids),
        noArg: !!getRandomSong()
      };
    });

    expect(result.total).toBeGreaterThan(1);
    expect(result.picks).toEqual([result.keep]);
    expect(result.allExcluded).toBeNull();
    expect(result.noArg).toBe(true);
  });
});
