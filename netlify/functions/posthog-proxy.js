/**
 * Netlify Function: PostHog API Proxy (admin dashboard only)
 *
 * Forwards read-only analytics queries from the admin dashboard to PostHog,
 * keeping the PostHog key on the server.
 *
 * Every request must carry the admin key in the `x-admin-key` header. The key is
 * checked on the server against ADMIN_DASHBOARD_KEY, so the dashboard password is
 * no longer something the browser checks by itself.
 *
 * Environment variables:
 * - POSTHOG_PERSONAL_API_KEY: PostHog Personal API Key with read access (phx_...)
 * - ADMIN_DASHBOARD_KEY: the admin dashboard password. Without it the proxy refuses
 *   every request.
 *
 * Request body:
 * - {verify: true}   checks the key only (used by the login form)
 * - {query: {...}}   a PostHog query to run
 */

import {timingSafeEqual, createHash} from "node:crypto";

const POSTHOG_API_HOST = "https://app.posthog.com";
const POSTHOG_PROJECT_ID = "235590";

// Same-origin only: no CORS headers, so other sites can't call this from a browser
const JSON_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store"
};

/**
 * Build a JSON response
 * @param {number} statusCode
 * @param {Object} body
 * @returns {Object}
 */
function reply(statusCode, body) {
  return {statusCode, headers: JSON_HEADERS, body: JSON.stringify(body)};
}

/**
 * Constant-time comparison of two secrets (hashing first makes lengths equal)
 * @param {string} given
 * @param {string} expected
 * @returns {boolean}
 */
export function keysMatch(given, expected) {
  if (typeof given !== "string" || typeof expected !== "string" || !given || !expected) return false;
  const a = createHash("sha256").update(given).digest();
  const b = createHash("sha256").update(expected).digest();
  return timingSafeEqual(a, b);
}

/**
 * Read a header regardless of case
 * @param {Object} headers
 * @param {string} name
 * @returns {string|undefined}
 */
function getHeader(headers, name) {
  if (!headers) return undefined;
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return key ? headers[key] : undefined;
}

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return reply(405, {error: "Method Not Allowed"});
  }

  const adminKey = process.env.ADMIN_DASHBOARD_KEY;
  if (!adminKey) {
    console.error("ADMIN_DASHBOARD_KEY is not set; refusing all admin requests");
    return reply(503, {error: "Admin access is not configured"});
  }

  if (!keysMatch(getHeader(event.headers, "x-admin-key"), adminKey)) {
    return reply(401, {error: "Unauthorized"});
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return reply(400, {error: "Invalid JSON"});
  }

  // Login check: the key is valid, nothing else to do
  if (body.verify === true) {
    return reply(200, {ok: true});
  }

  const {query} = body;
  if (!query || typeof query !== "object") {
    return reply(400, {error: "Missing query parameter"});
  }

  const apiKey = process.env.POSTHOG_PERSONAL_API_KEY;
  if (!apiKey) {
    console.error("POSTHOG_PERSONAL_API_KEY not set in environment variables");
    return reply(500, {error: "PostHog API key not configured"});
  }

  try {
    const response = await fetch(`${POSTHOG_API_HOST}/api/projects/${POSTHOG_PROJECT_ID}/query/`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({query})
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      console.error("PostHog API error:", response.status, data);
      return reply(502, {error: "PostHog API error"});
    }

    return reply(200, data);
  } catch (error) {
    console.error("Proxy error:", error);
    return reply(500, {error: "Internal server error"});
  }
}
