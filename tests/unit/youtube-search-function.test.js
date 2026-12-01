/**
 * Unit Tests for the youtube-search Netlify function (netlify/functions/youtube-search.mts)
 * Runs in Node (no browser); the Netlify global and fetch are stubbed.
 */

import {expect, test} from "@playwright/test";
import handler from "../../netlify/functions/youtube-search.mts";

const ID = "dQw4w9WgXcQ";

function searchPayload(items) {
  return {items};
}

function snippetItem(id, title, channelTitle = "Channel") {
  return {
    id: {videoId: id},
    snippet: {
      title,
      channelTitle,
      thumbnails: {medium: {url: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`}}
    }
  };
}

test.describe("youtube-search function - Unit Tests", () => {
  let originalFetch;
  let fetchCalls;

  test.beforeEach(() => {
    originalFetch = globalThis.fetch;
    fetchCalls = [];
    globalThis.Netlify = {env: {get: (key) => (key === "YT_API_KEY" ? "test-key" : undefined)}};
  });

  test.afterEach(() => {
    globalThis.fetch = originalFetch;
    delete globalThis.Netlify;
  });

  /**
   * Stub fetch: search endpoint returns `search`, videos endpoint returns `details`
   */
  function stubFetch({search, details = {items: []}, searchStatus = 200, throwError = null}) {
    globalThis.fetch = async (url) => {
      fetchCalls.push(String(url));
      if (throwError) throw throwError;
      if (String(url).includes("/youtube/v3/search")) {
        return new Response(JSON.stringify(search), {status: searchStatus, statusText: "Upstream"});
      }
      return new Response(JSON.stringify(details), {status: 200});
    };
  }

  const call = (qs) => handler(new Request(`https://example.com/api/youtube-search${qs}`), {});

  test("rejects a missing, blank or oversized q without calling YouTube", async () => {
    stubFetch({search: searchPayload([])});

    expect((await call("")).status).toBe(400);
    expect((await call("?q=%20%20")).status).toBe(400);
    expect((await call(`?q=${"a".repeat(201)}`)).status).toBe(400);
    expect(fetchCalls).toHaveLength(0);
  });

  test("clamps maxResults to a sane range", async () => {
    stubFetch({search: searchPayload([])});

    await call("?q=rock&maxResults=1000");
    await call("?q=rock&maxResults=abc");
    await call("?q=rock&maxResults=-3");
    await call("?q=rock&maxResults=6");

    const sent = fetchCalls.map(u => new URL(u).searchParams.get("maxResults"));
    expect(sent).toEqual(["10", "5", "1", "6"]);
  });

  test("decodes HTML entities in titles and channel names", async () => {
    stubFetch({
      search: searchPayload([snippetItem(ID, "Rock &amp; Roll &quot;Live&quot; Don&#39;t Stop &#x2764;", "AC&amp;DC")]),
      details: {items: [{id: ID, contentDetails: {duration: "PT3M5S"}, statistics: {viewCount: "10"}}]}
    });

    const res = await call("?q=rock");
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.results[0].title).toBe("Rock & Roll \"Live\" Don't Stop ❤");
    expect(body.results[0].channelTitle).toBe("AC&DC");
    expect(body.results[0].durationSeconds).toBe(185);
  });

  test("skips malformed items and survives missing details", async () => {
    stubFetch({
      search: searchPayload([{id: {}, snippet: {title: "no id"}}, snippetItem(ID, "Good")]),
      details: {}
    });

    const body = await (await call("?q=rock")).json();
    expect(body.results).toHaveLength(1);
    expect(body.results[0].id).toBe(ID);
    expect(body.results[0].durationSeconds).toBe(0);
  });

  test("upstream errors are reported as gateway errors, not passed through", async () => {
    stubFetch({search: {error: {message: "quota"}}, searchStatus: 403});
    const quotaRes = await call("?q=rock");
    expect(quotaRes.status).toBe(503);

    stubFetch({search: {error: {message: "bad"}}, searchStatus: 400});
    const badRes = await call("?q=rock");
    expect(badRes.status).toBe(502);
  });

  test("internal errors do not leak their message", async () => {
    stubFetch({search: null, throwError: new Error("secret internal detail")});
    const res = await call("?q=rock");
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(JSON.stringify(body)).not.toContain("secret internal detail");
  });
});
