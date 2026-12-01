/**
 * Unit Tests for the YouTube module (video loading, playback, history)
 * Uses a fake window.YT so no real YouTube iframe is created.
 */

import {expect, test} from "@playwright/test";

const ID_A = "AAAAAAAAAAA";
const ID_B = "BBBBBBBBBBB";

/**
 * Install helpers in the page: a fake YT.Player class (not yet exposed as window.YT)
 */
async function setupFakeYT(page, {author = "Author"} = {}) {
  await page.evaluate((authorName) => {
    window.__created = [];
    window.__instances = [];
    class FakePlayer {
      constructor(elementId, opts) {
        this.opts = opts;
        this.videoId = opts.videoId;
        this.state = -1;
        this.destroyed = false;
        window.__created.push(opts.videoId);
        window.__instances.push(this);
      }
      destroy() { this.destroyed = true; }
      getVideoData() { return {title: `Title ${this.videoId}`, author: authorName, video_id: this.videoId}; }
      mute() {}
      unMute() {}
      playVideo() { this.state = 1; }
      pauseVideo() { this.state = 2; }
      stopVideo() { this.state = 0; }
      getPlayerState() { return this.state; }
      getDuration() { return 200; }
      getCurrentTime() { return 0; }
      setVolume() {}
      getVolume() { return 100; }
      seekTo() {}
      fireReady() { this.opts.events.onReady({target: this}); }
    }
    window.__FakePlayer = FakePlayer;
    window.__lastInstance = () => window.__instances[window.__instances.length - 1];
  }, author);
}

test.describe("YouTube module - Unit Tests", () => {
  test.beforeEach(async ({page}) => {
    // Keep the real IFrame API and oEmbed out of the tests
    await page.route("**/www.youtube.com/iframe_api", route => route.abort());
    await page.goto("/");
    await page.evaluate(() => {
      delete window.YT;
      localStorage.removeItem("workout-timer-song-history");
    });
  });

  test("a slower, older loadVideo call cannot replace the newer video", async ({page}) => {
    await setupFakeYT(page);

    const result = await page.evaluate(async ({a, b}) => {
      const {YouTubeModule} = await import("/src/js/modules/youtube/index.js");
      const yt = new YouTubeModule("#youtube-player-iframe");
      const sleep = (ms) => new Promise(r => setTimeout(r, ms));

      // A starts first, B (the user's latest pick) a bit later, both while the API is still loading
      const pA = yt.loadVideo(`https://www.youtube.com/watch?v=${a}`);
      await sleep(50);
      const pB = yt.loadVideo(`https://www.youtube.com/watch?v=${b}`);
      await sleep(70);
      window.YT = {Player: window.__FakePlayer};

      const [resA, resB] = await Promise.all([pA, pB]);
      return {resA, resB, created: window.__created, current: yt.currentVideoId};
    }, {a: ID_A, b: ID_B});

    expect(result.created).toEqual([ID_B]);
    expect(result.resA).toBe(false);
    expect(result.resB).toBe(true);
    expect(result.current).toBe(ID_B);
  });

  test("loading a new video resets the ready state of the previous one", async ({page}) => {
    await setupFakeYT(page);

    const result = await page.evaluate(async ({a, b}) => {
      window.YT = {Player: window.__FakePlayer};
      const {YouTubeModule} = await import("/src/js/modules/youtube/index.js");
      const yt = new YouTubeModule("#youtube-player-iframe");

      await yt.loadVideo(`https://www.youtube.com/watch?v=${a}`);
      window.__lastInstance().fireReady();
      const readyAfterA = yt.isReady;
      const titleAfterA = yt.videoTitle;

      await yt.loadVideo(`https://www.youtube.com/watch?v=${b}`);
      const readyWhileLoadingB = yt.isReady;
      const titleWhileLoadingB = yt.videoTitle;
      // play() during loading must not hit the half-created player
      yt.play();

      window.__lastInstance().fireReady();
      yt.uiControls.stopProgressUpdates();
      return {readyAfterA, titleAfterA, readyWhileLoadingB, titleWhileLoadingB, readyAfterB: yt.isReady, titleAfterB: yt.videoTitle};
    }, {a: ID_A, b: ID_B});

    expect(result.readyAfterA).toBe(true);
    expect(result.titleAfterA).toBe(`Title ${ID_A}`);
    expect(result.readyWhileLoadingB).toBe(false);
    expect(result.titleWhileLoadingB).toBe("");
    expect(result.readyAfterB).toBe(true);
    expect(result.titleAfterB).toBe(`Title ${ID_B}`);
  });

  test("pausing and resuming (timer pause/resume) does not inflate the play count", async ({page}) => {
    await setupFakeYT(page);

    const result = await page.evaluate(async ({a}) => {
      window.YT = {Player: window.__FakePlayer};
      const {YouTubeModule} = await import("/src/js/modules/youtube/index.js");
      const {getSongHistory} = await import("/src/js/modules/storage.js");
      const yt = new YouTubeModule("#youtube-player-iframe");
      const url = `https://www.youtube.com/watch?v=${a}`;

      await yt.loadVideo(url);
      window.__lastInstance().fireReady();

      // Timer start, pause, resume, pause, resume
      yt.play();
      yt.pause();
      yt.play();
      yt.pause();
      yt.play();
      const afterResumes = getSongHistory().find(s => s.videoId === a)?.playCount;

      // Loading the same song again is a new play
      await yt.loadVideo(url);
      window.__lastInstance().fireReady();
      yt.play();
      yt.uiControls.stopProgressUpdates();
      const afterReload = getSongHistory().find(s => s.videoId === a)?.playCount;

      return {afterResumes, afterReload};
    }, {a: ID_A});

    expect(result.afterResumes).toBe(1);
    expect(result.afterReload).toBe(2);
  });

  test("a late oEmbed channel lookup is not applied to a newer video", async ({page}) => {
    // Video A has no author in getVideoData -> oEmbed lookup; answer slowly
    await page.route("**/www.youtube.com/oembed**", async route => {
      await new Promise(r => setTimeout(r, 400));
      await route.fulfill({status: 200, contentType: "application/json", body: JSON.stringify({author_name: "Old Channel"})});
    });
    await setupFakeYT(page, {author: ""});

    const channel = await page.evaluate(async ({a, b}) => {
      window.YT = {Player: window.__FakePlayer};
      const {YouTubeModule} = await import("/src/js/modules/youtube/index.js");
      const yt = new YouTubeModule("#youtube-player-iframe");

      await yt.loadVideo(`https://www.youtube.com/watch?v=${a}`);
      window.__lastInstance().fireReady();

      // Switch to B, which reports its author directly
      await yt.loadVideo(`https://www.youtube.com/watch?v=${b}`);
      const instanceB = window.__lastInstance();
      instanceB.getVideoData = () => ({title: "B", author: "New Channel", video_id: instanceB.videoId});
      instanceB.fireReady();

      await new Promise(r => setTimeout(r, 900));
      yt.uiControls.stopProgressUpdates();
      return yt.videoChannel;
    }, {a: ID_A, b: ID_B});

    expect(channel).toBe("New Channel");
  });

  test("invalid URLs show a notification instead of a blocking alert", async ({page}) => {
    const dialogs = [];
    page.on("dialog", async dialog => {
      dialogs.push(dialog.message());
      await dialog.dismiss();
    });

    const result = await page.evaluate(async () => {
      const {YouTubeModule} = await import("/src/js/modules/youtube/index.js");
      const yt = new YouTubeModule("#youtube-player-iframe");
      return yt.loadVideo("https://www.youtube.com/playlist?list=PLabc");
    });

    expect(result).toBe(false);
    expect(dialogs).toEqual([]);
    await expect(page.locator(".music-notification").filter({hasText: "Invalid YouTube URL"})).toBeVisible();
  });
});
