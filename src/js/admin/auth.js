/**
 * Admin Authentication Module
 *
 * The admin password is checked on the server: the Netlify function `posthog-proxy`
 * compares it with the ADMIN_DASHBOARD_KEY environment variable on every request.
 * The browser only keeps the key the admin typed (sessionStorage, cleared when the
 * tab closes, and after 2 hours) so it can send it with each analytics query.
 */

const AUTH_KEY_STORAGE = "admin_key";
const AUTH_TIMESTAMP_KEY = "admin_auth_timestamp";
const SESSION_MS = 2 * 60 * 60 * 1000;
const PROXY_URL = "/.netlify/functions/posthog-proxy";

/**
 * The admin key for this session, or null when not signed in / expired
 * @returns {string|null}
 */
export function getAdminKey() {
  try {
    const key = sessionStorage.getItem(AUTH_KEY_STORAGE);
    const timestamp = parseInt(sessionStorage.getItem(AUTH_TIMESTAMP_KEY), 10);
    if (!key || !Number.isFinite(timestamp)) return null;
    if (Date.now() - timestamp > SESSION_MS) {
      logout();
      return null;
    }
    return key;
  } catch (error) {
    console.error("[Admin Auth] Error reading session:", error);
    return null;
  }
}

/**
 * Check if user is currently authenticated
 * @returns {boolean} Authentication status
 */
export function isAuthenticated() {
  return getAdminKey() !== null;
}

/**
 * Verify a password with the server and start a session if it is right
 * @param {string} password - Password typed by the admin
 * @returns {Promise<boolean>} True when the server accepted the password
 * @throws {Error} When the server can't be reached or admin access isn't configured
 */
export async function authenticate(password) {
  const response = await fetch(PROXY_URL, {
    method: "POST",
    headers: {"Content-Type": "application/json", "x-admin-key": password},
    body: JSON.stringify({verify: true})
  });

  if (response.status === 401) {
    console.warn("[Admin Auth] Authentication failed - invalid password");
    return false;
  }
  if (!response.ok) {
    throw new Error(response.status === 503
      ? "Admin access is not configured on the server (ADMIN_DASHBOARD_KEY)."
      : `Login failed (${response.status}).`);
  }

  sessionStorage.setItem(AUTH_KEY_STORAGE, password);
  sessionStorage.setItem(AUTH_TIMESTAMP_KEY, Date.now().toString());
  console.log("[Admin Auth] Authentication successful");
  return true;
}

/**
 * Log out and clear authentication
 */
export function logout() {
  try {
    sessionStorage.removeItem(AUTH_KEY_STORAGE);
    sessionStorage.removeItem(AUTH_TIMESTAMP_KEY);
    // Older versions stored a plain "true" flag here
    sessionStorage.removeItem("admin_authenticated");
    console.log("[Admin Auth] Logged out");
  } catch (error) {
    console.error("[Admin Auth] Error during logout:", error);
  }
}

/**
 * Get authentication timestamp
 * @returns {number|null} Timestamp of authentication
 */
export function getAuthTimestamp() {
  try {
    const timestamp = sessionStorage.getItem(AUTH_TIMESTAMP_KEY);
    return timestamp ? parseInt(timestamp, 10) : null;
  } catch (error) {
    console.error("[Admin Auth] Error getting auth timestamp:", error);
    return null;
  }
}

/**
 * Get session duration in minutes
 * @returns {number} Session duration in minutes
 */
export function getSessionDuration() {
  const timestamp = getAuthTimestamp();
  if (!timestamp) return 0;
  return Math.floor((Date.now() - timestamp) / 1000 / 60);
}
