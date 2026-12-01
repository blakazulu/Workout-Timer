/**
 * Unit tests for the posthog-proxy Netlify function (admin dashboard access control).
 * Runs in Node (no browser); fetch is stubbed.
 */

import {expect, test} from "@playwright/test";
import {handler, keysMatch} from "../../netlify/functions/posthog-proxy.js";

const KEY = "correct horse battery staple";

function request(body, headers = {}) {
  return {httpMethod: "POST", headers, body: JSON.stringify(body)};
}

test.describe("posthog-proxy function - access control", () => {
  let originalFetch;
  let fetchCalls;

  test.beforeEach(() => {
    originalFetch = globalThis.fetch;
    fetchCalls = 0;
    globalThis.fetch = async () => {
      fetchCalls++;
      return {ok: true, status: 200, json: async () => ({results: [1, 2, 3]})};
    };
    process.env.ADMIN_DASHBOARD_KEY = KEY;
    process.env.POSTHOG_PERSONAL_API_KEY = "phx_test";
  });

  test.afterEach(() => {
    globalThis.fetch = originalFetch;
    delete process.env.ADMIN_DASHBOARD_KEY;
    delete process.env.POSTHOG_PERSONAL_API_KEY;
  });

  test("refuses everything when no admin key is configured", async () => {
    delete process.env.ADMIN_DASHBOARD_KEY;
    const res = await handler(request({verify: true}, {"x-admin-key": KEY}));
    expect(res.statusCode).toBe(503);
    expect(fetchCalls).toBe(0);
  });

  test("rejects a missing or wrong key without calling PostHog", async () => {
    const missing = await handler(request({query: {kind: "HogQLQuery", query: "select 1"}}));
    const wrong = await handler(request({query: {kind: "HogQLQuery", query: "select 1"}}, {"x-admin-key": "123"}));
    expect(missing.statusCode).toBe(401);
    expect(wrong.statusCode).toBe(401);
    expect(fetchCalls).toBe(0);
  });

  test("verify succeeds with the right key, case-insensitive header", async () => {
    const res = await handler(request({verify: true}, {"X-Admin-Key": KEY}));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ok: true});
    expect(fetchCalls).toBe(0);
  });

  test("forwards a query with the right key and sends no CORS wildcard", async () => {
    const res = await handler(request({query: {kind: "HogQLQuery", query: "select 1"}}, {"x-admin-key": KEY}));
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toEqual({results: [1, 2, 3]});
    expect(fetchCalls).toBe(1);
    expect(res.headers["Access-Control-Allow-Origin"]).toBeUndefined();
  });

  test("other methods and bad bodies are rejected", async () => {
    expect((await handler({httpMethod: "GET", headers: {}})).statusCode).toBe(405);
    expect((await handler({httpMethod: "POST", headers: {"x-admin-key": KEY}, body: "{oops"})).statusCode).toBe(400);
    expect((await handler(request({}, {"x-admin-key": KEY}))).statusCode).toBe(400);
  });

  test("upstream errors are not passed through", async () => {
    globalThis.fetch = async () => ({ok: false, status: 403, json: async () => ({detail: "secret internals"})});
    const res = await handler(request({query: {kind: "HogQLQuery", query: "select 1"}}, {"x-admin-key": KEY}));
    expect(res.statusCode).toBe(502);
    expect(res.body).not.toContain("secret internals");
  });

  test("keysMatch compares exactly", () => {
    expect(keysMatch(KEY, KEY)).toBe(true);
    expect(keysMatch(KEY + " ", KEY)).toBe(false);
    expect(keysMatch("", "")).toBe(false);
    expect(keysMatch(undefined, KEY)).toBe(false);
  });
});
