/**
 * Version Check Utility
 * Compares client version with server version and forces update if mismatch
 */

// Embedded version (injected at build time by Vite)
const CLIENT_VERSION = __APP_VERSION__;
const CLIENT_BUILD_TIME = __BUILD_TIME__;

// Check interval (default: 5 minutes for active users)
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

let checkIntervalId = null;

// sessionStorage key remembering which server version we already tried to update to.
// If the reload still serves the old client (stale CDN/SW cache), we must not loop.
const UPDATE_ATTEMPT_KEY = "workout-timer-update-attempt";

/**
 * Fetch server version from version.json
 * @returns {Promise<Object>} Server version data
 */
async function fetchServerVersion() {
  try {
    const response = await fetch("/version.json", {
      cache: "no-cache",
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        "Pragma": "no-cache"
      }
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Failed to fetch server version:", error);
    throw error;
  }
}

/**
 * Parse "x.y.z" (optional "v" prefix, missing parts = 0, pre-release suffix ignored)
 * @param {string} version
 * @returns {number[]|null} [major, minor, patch] or null if unparsable
 */
function parseVersion(version) {
  if (typeof version !== "string") return null;
  const match = version.trim().replace(/^v/i, "").match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
  if (!match) return null;
  return [match[1], match[2] || "0", match[3] || "0"].map(Number);
}

/**
 * Compare two versions numerically (so 1.0.10 > 1.0.9)
 * @param {string} a
 * @param {string} b
 * @returns {number|null} 1 if a > b, -1 if a < b, 0 if equal, null if either is unparsable
 */
export function compareVersions(a, b) {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  if (!pa || !pb) return null;

  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
  }
  return 0;
}

/**
 * Only a strictly newer server version is an update. An older or equal one
 * (e.g. a stale version.json in dev, or a CDN still serving the previous
 * deploy) must never "update" the app to an older version.
 * @param {string} clientVer - Running version
 * @param {string} serverVer - Version reported by the server
 * @returns {boolean}
 */
export function isUpdateAvailable(clientVer, serverVer) {
  return compareVersions(serverVer, clientVer) === 1;
}

/**
 * @param {string} version
 * @returns {boolean} True if we already tried to update to this version in this session
 */
function alreadyAttemptedUpdate(version) {
  try {
    return sessionStorage.getItem(UPDATE_ATTEMPT_KEY) === version;
  } catch {
    return false;
  }
}

/**
 * @param {string} version
 */
function rememberUpdateAttempt(version) {
  try {
    sessionStorage.setItem(UPDATE_ATTEMPT_KEY, version);
  } catch {
    // Storage unavailable: worst case one extra update attempt
  }
}

/**
 * @returns {boolean} True while a workout is running (a forced reload would kill it)
 */
function isWorkoutRunning() {
  try {
    const timer = typeof window.getTimer === "function" ? window.getTimer() : null;
    return !!(timer && timer.isRunning);
  } catch {
    return false;
  }
}

/**
 * Force service worker update and reload with visual overlay
 * @param {string} oldVersion - Current version
 * @param {string} newVersion - New version to update to
 */
async function forceUpdate(oldVersion, newVersion) {
  console.log("🔄 Forcing app update...");

  try {
    // Show update overlay
    const overlay = document.getElementById("updateOverlay");
    const oldVersionEl = document.getElementById("updateOldVersion");
    const newVersionEl = document.getElementById("updateNewVersion");
    const step1 = document.getElementById("updateStep1");
    const step2 = document.getElementById("updateStep2");
    const step3 = document.getElementById("updateStep3");

    if (overlay) {
      overlay.classList.remove("hidden");
      if (oldVersionEl) oldVersionEl.textContent = `v${oldVersion}`;
      if (newVersionEl) newVersionEl.textContent = `v${newVersion}`;
    }

    // Helper function to activate step
    const activateStep = (step) => {
      step?.classList.remove("completed");
      step?.classList.add("active");
    };

    // Helper function to complete step
    const completeStep = (step) => {
      step?.classList.remove("active");
      step?.classList.add("completed");
    };

    // Step 1: Clear caches
    activateStep(step1);
    await new Promise(resolve => setTimeout(resolve, 800));

    // Unregister all service workers
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const registration of registrations) {
        await registration.unregister();
      }
    }

    // Clear all caches
    if ("caches" in window) {
      const cacheNames = await caches.keys();
      await Promise.all(cacheNames.map(name => caches.delete(name)));
    }

    completeStep(step1);
    await new Promise(resolve => setTimeout(resolve, 400));

    // Step 2: Preserve user data
    activateStep(step2);
    await new Promise(resolve => setTimeout(resolve, 800));

    const preserveKeys = [
      "workout-timer-settings",      // Timer settings
      "workout-timer-favorites",     // Favorite songs
      "workout-timer-song-history",  // Song history
      "workout-timer-plans",         // Custom workout plans (CRITICAL!)
      "workout-timer-active-plan",   // Currently selected plan
      "analytics_opt_out"            // Analytics opt-out choice (privacy: must survive updates)
    ];
    const dataToPreserve = {};
    preserveKeys.forEach(key => {
      const value = localStorage.getItem(key);
      if (value) dataToPreserve[key] = value;
    });

    localStorage.clear();

    // Restore preserved data
    Object.entries(dataToPreserve).forEach(([key, value]) => {
      localStorage.setItem(key, value);
    });

    completeStep(step2);
    await new Promise(resolve => setTimeout(resolve, 400));

    // Step 3: Load new version
    activateStep(step3);
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Reload with cache busting
    window.location.href = window.location.href.split("?")[0] + "?v=" + Date.now();
  } catch (error) {
    console.error("Failed to force update:", error);
    // Fallback: simple reload
    window.location.reload(true);
  }
}

/**
 * Check version and update if needed
 * @param {boolean} showNotification - Whether to show notification to user
 * @returns {Promise<Object>} Check result
 */
export async function checkVersion(showNotification = false) {
  try {
    const serverData = await fetchServerVersion();
    const serverVersion = serverData.version;
    const serverBuildTime = serverData.buildTime;

    console.log("📋 Version Check:", {
      client: CLIENT_VERSION,
      clientBuild: CLIENT_BUILD_TIME,
      server: serverVersion,
      serverBuild: serverBuildTime
    });

    const comparison = compareVersions(CLIENT_VERSION, serverVersion);
    const match = comparison === 0;

    if (!isUpdateAvailable(CLIENT_VERSION, serverVersion)) {
      if (!match) {
        // Server is older (stale version.json / CDN) or unparsable: never "downgrade"
        console.warn(`Version check: server v${serverVersion} is not newer than client v${CLIENT_VERSION}, ignoring`);
        return {match: false, action: "none"};
      }
      console.log("✓ Version up to date:", CLIENT_VERSION);
      return {match: true, action: "none"};
    }

    console.warn("⚠️  Newer version detected!");
    console.warn(`Client: ${CLIENT_VERSION} | Server: ${serverVersion}`);

    // Already tried to update to this version in this tab session and we are
    // still on the old client: stop here instead of reloading forever
    if (alreadyAttemptedUpdate(serverVersion)) {
      console.warn(`Version check: update to v${serverVersion} already attempted this session, not retrying`);
      return {match: false, action: "skipped"};
    }

    // Never reload in the middle of a workout; the periodic check retries later
    if (isWorkoutRunning()) {
      console.warn("Version check: workout in progress, deferring update");
      return {match: false, action: "deferred"};
    }

    rememberUpdateAttempt(serverVersion);

    if (showNotification) {
      // Show user-friendly notification
      const shouldUpdate = confirm(
        `🔄 New version available!\n\n` +
        `Current: v${CLIENT_VERSION}\n` +
        `Latest: v${serverVersion}\n\n` +
        `Update now to get the latest features and fixes?`
      );

      if (shouldUpdate) {
        await forceUpdate(CLIENT_VERSION, serverVersion);
      }
    } else {
      // Force update without notification (silent)
      await forceUpdate(CLIENT_VERSION, serverVersion);
    }

    return {match: false, action: "updated"};

  } catch (error) {
    console.error("Version check failed:", error);
    return {match: null, action: "error", error};
  }
}

/**
 * Start periodic version checking
 * @param {number} intervalMs - Check interval in milliseconds
 */
export function startVersionChecking(intervalMs = CHECK_INTERVAL_MS) {
  // Stop existing interval
  stopVersionChecking();

  // Initial check (without notification)
  checkVersion(false);

  // Periodic checks
  checkIntervalId = setInterval(() => {
    checkVersion(false);
  }, intervalMs);

  console.log(`✓ Version checking started (interval: ${intervalMs / 1000}s)`);
}

/**
 * Stop periodic version checking
 */
export function stopVersionChecking() {
  if (checkIntervalId) {
    clearInterval(checkIntervalId);
    checkIntervalId = null;
  }
}

/**
 * Get current client version info
 * @returns {Object} Version info
 */
export function getVersionInfo() {
  return {
    version: CLIENT_VERSION,
    buildTime: CLIENT_BUILD_TIME
  };
}
