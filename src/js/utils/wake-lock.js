/**
 * Wake Lock Utility - Prevents screen from locking during timer
 * Uses the Screen Wake Lock API to keep the screen active during workouts
 */

class WakeLockManager {
  constructor() {
    this.wakeLock = null;
    // True between request() and release(); a request that resolves after release() is dropped
    this.wanted = false;
    this.isSupported = "wakeLock" in navigator;

    // The browser drops the lock when the page is hidden; take it again on return if still wanted
    if (this.isSupported) {
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && this.wanted) {
          this.request();
        }
      });
    }
  }

  /**
   * Check if Wake Lock API is supported
   * @returns {boolean}
   */
  get supported() {
    return this.isSupported;
  }

  /**
   * Check if wake lock is currently active
   * @returns {boolean}
   */
  get isActive() {
    return this.wakeLock !== null;
  }

  /**
   * Request a wake lock to prevent screen from sleeping
   * @returns {Promise<boolean>} - True if wake lock was acquired
   */
  async request() {
    if (!this.isSupported) {
      console.warn("Wake Lock API is not supported in this browser");
      return false;
    }

    this.wanted = true;
    try {
      const sentinel = await navigator.wakeLock.request("screen");

      // Released (e.g. paused) while the request was pending: give the lock straight back
      if (!this.wanted) {
        await sentinel.release().catch(() => {});
        return false;
      }

      // Replace any older lock so only one is ever held
      if (this.wakeLock && this.wakeLock !== sentinel && !this.wakeLock.released) {
        this.wakeLock.release().catch(() => {});
      }
      this.wakeLock = sentinel;

      // Wake lock was released (e.g., due to tab switching)
      this.wakeLock.addEventListener("release", () => {
        console.log("Wake lock was released");
      });

      console.log("Wake lock acquired - screen will stay on");
      return true;
    } catch (err) {
      // Wake lock request failed - usually because of browser permissions
      console.error(`Failed to acquire wake lock: ${err.name}, ${err.message}`);
      return false;
    }
  }

  /**
   * Release the wake lock to allow screen to sleep normally
   * @returns {Promise<void>}
   */
  async release() {
    this.wanted = false;
    if (this.wakeLock !== null) {
      try {
        await this.wakeLock.release();
        this.wakeLock = null;
        console.log("Wake lock released - screen can sleep normally");
      } catch (err) {
        console.error(`Failed to release wake lock: ${err.name}, ${err.message}`);
      }
    }
  }
}

// Singleton instance
let wakeLockManager = null;

/**
 * Get wake lock manager instance
 * @returns {WakeLockManager}
 */
export function getWakeLock() {
  if (!wakeLockManager) {
    wakeLockManager = new WakeLockManager();
  }
  return wakeLockManager;
}
