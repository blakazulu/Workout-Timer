/**
 * Main Application - Entry point
 * Orchestrates module initialization and coordinates application startup
 */

import {$} from "./utils/dom.js";
import {getTimer, initTimer} from "./modules/timer.js";
import {initAudio} from "./modules/audio.js";
import {loadSettings} from "./modules/storage.js";
import {getRandomSong} from "./data/music-library.js";
import {createEmbeddingErrorHandler} from "./modules/youtube/embed-fallback.js";
import {getVersionInfo, startVersionChecking} from "./utils/version-check.js";
// Import PWA service worker registration
import {registerSW} from "virtual:pwa-register";
// Import storage persistence safeguards
import {initStoragePersistence} from "./utils/storage-persistence.js";
// Import favorites functionality
import {initFavoritesUI, updateFavoriteButton, updateFavoritesBadge} from "./modules/favorites-ui.js";

// Import extracted modules
import {showNotification} from "./core/notifications.js";
import {initPWAInstall} from "./core/pwa-install.js";
import {setupGestures} from "./core/gesture-handler.js";
import {eventBus} from "./core/event-bus.js";
import {setupEventListeners} from "./ui/event-handlers.js";
import {setupMusicTooltipPositioning} from "./ui/tooltip-handler.js";
import {setupMusicLibrary} from "./ui/library-ui.js";
import {setupMusicModeToggle} from "./ui/mode-toggle.js";
import {setupYouTubeSearch} from "./search/youtube-search-ui.js";
// Import analytics modules
import {analytics} from "./core/analytics.js";
import {initAnalyticsTracking} from "./core/analytics-tracker.js";
// Import icon color enhancer
import {initIconColorEnhancer} from "./utils/icon-color-enhancer.js";
// Import plan system modules
import {initPlanSelector, updateActivePlanDisplay} from "./ui/plan-selector.js";
import {initPlanBuilder} from "./ui/plan-builder.js";
import {initSettingsPanel} from "./ui/settings-panel.js";
import {getPlanById, loadActivePlan, setActivePlan} from "./modules/plans/index.js";
// Pulse UI: +/- steppers and the header music pill
import {initSteppers} from "./ui/steppers.js";
import {initMusicPill} from "./ui/music-pill.js";

// Lazy loaded modules
let youtubeModule = null;
// In-flight lazy load, shared by concurrent callers so the module is initialised once
let youtubeModulePromise = null;

// Search dropdown instance
let searchDropdown = null;

// Initialization guard to prevent duplicate setup
let isInitialized = false;

// Register service worker with update notifications
const updateSW = registerSW({
  onNeedRefresh() {
    if (confirm("New version available! Reload to update?")) {
      updateSW(true);
    }
  },
  onOfflineReady() {
    console.log("App ready to work offline");
    // Optional: Show a subtle notification to user
  }
});

/**
 * Lazy load YouTube module
 * @returns {Promise<Object>}
 */
async function loadYouTubeModule() {
  if (youtubeModule) return youtubeModule;

  // Two quick clicks before the dynamic import resolves must not both run the
  // init below (that registered the favorite button handler twice)
  if (!youtubeModulePromise) {
    youtubeModulePromise = (async () => {
      console.log("Lazy loading YouTube module...");
      const module = await import("./modules/youtube/index.js");
      const instance = module.initYouTube("#youtube-player-iframe");

      // Set up embedding error handler (for Error 150 - embedding disabled)
      instance.onEmbeddingError = handleEmbeddingError;

      // Initialize favorites UI after YouTube module is loaded
      initFavoritesUI(instance, loadYouTubeModule, showNotification);

      // Update window reference for compatibility with event handlers
      window.youtubeModule = instance;
      youtubeModule = instance;
      return instance;
    })().catch((error) => {
      // Allow a retry (e.g. the chunk failed to download while offline)
      youtubeModulePromise = null;
      throw error;
    });
  }

  return youtubeModulePromise;
}

/**
 * Handle YouTube embedding errors (Error 101/150) by loading a random alternative song.
 * Capped retries, never re-picks a failed song, and never overrides a song the
 * user picked while the fallback was pending (see embed-fallback.js).
 */
const handleEmbeddingError = createEmbeddingErrorHandler({
  getPlayer: () => youtubeModule,
  pickAlternative: (excludeVideoIds) => getRandomSong(excludeVideoIds),
  showNotification,
  onLoaded: (player) => {
    // Connect YouTube player to timer
    const timer = getTimer();
    if (timer) {
      timer.setYouTubePlayer(player);
    }
  }
});

/**
 * Load and apply active workout plan to timer
 */
function loadAndApplyActivePlan() {
  let activePlanId = loadActivePlan();

  // Default to Quick Start if no active plan
  if (!activePlanId) {
    console.log("[App] No active plan, defaulting to Quick Start");
    activePlanId = "quick-start";
    setActivePlan(activePlanId);
  }

  const activePlan = getPlanById(activePlanId);
  if (!activePlan) {
    console.warn(`[App] Active plan not found: ${activePlanId}, defaulting to Quick Start`);
    // Fallback to Quick Start
    const quickStart = getPlanById("quick-start");
    if (quickStart) {
      setActivePlan("quick-start");
      const timer = getTimer();
      if (timer && quickStart.segments) {
        // Quick Start segments already contain every round, so they are not repeated again
        const repetitions = 1;
        timer.loadPlanSegments(quickStart.segments, repetitions, false);
        console.log(`[App] Loaded ${quickStart.segments.length} segments into timer (Quick Start, ${repetitions}x)`);
      }
      updateActivePlanDisplay();
    }
    return;
  }

  console.log(`[App] Applying active plan: ${activePlan.name}`);

  // Apply plan segments to timer with appropriate repetitions
  const timer = getTimer();
  if (timer && activePlan.segments) {
    // Read repetitions from appropriate input based on plan mode
    let repetitions = 1;
    let smartRepetition = true; // Default to smart repetition

    if (activePlan.mode === "preset") {
      repetitions = parseInt($("#repetitionsPreset")?.value || 1);
      smartRepetition = $("#smartRepetitionPreset")?.checked ?? true;
    } else if (activePlan.mode === "custom") {
      repetitions = parseInt($("#repetitionsCustom")?.value || 1);
      smartRepetition = $("#smartRepetitionCustom")?.checked ?? true;
    } else if (activePlan.mode === "simple" || activePlanId === "quick-start") {
      repetitions = 1; // Quick Start segments already contain every round
      smartRepetition = false; // Quick Start always uses full repetition
    }

    timer.loadPlanSegments(activePlan.segments, repetitions, smartRepetition);
    console.log(`[App] Loaded ${activePlan.segments.length} segments × ${repetitions} (smart: ${smartRepetition}) into timer`);
  }

  // Update active plan display
  updateActivePlanDisplay();
}

/**
 * Initialize the application
 */
function init() {
  // Prevent duplicate initialization
  if (isInitialized) {
    console.warn("[App] Already initialized, skipping duplicate init()");
    return;
  }
  isInitialized = true;

  // Initialize icon color enhancement
  initIconColorEnhancer();

  // Initialize storage persistence (CRITICAL for iOS - prevent 7-day eviction)
  initStoragePersistence().then(result => {
    // Log storage status
    if (result.riskLevel.risk === "high") {
      console.warn("[App] ⚠️ Storage at risk:", result.riskLevel.message);
    }

    // Optionally notify user if storage is at risk
    if (result.riskLevel.risk === "high" && !result.installed) {
      // Could show a notification encouraging PWA install
      // showNotification("Install to home screen to protect your data", "info");
    }
  });

  // Initialize PWA install handlers
  initPWAInstall();

  // Initialize analytics (with debug mode for development)
  analytics.init({
    // API key will be set via environment variable VITE_POSTHOG_KEY
    debug: false, // Set to true for development debugging
  });

  // Initialize analytics event tracking
  initAnalyticsTracking();

  // Load saved settings
  const settings = loadSettings();

  // Apply settings to input fields
  $("#duration").value = settings.duration;
  $("#alertTime").value = settings.alertTime;
  $("#repetitions").value = settings.repetitions;
  $("#restTime").value = settings.restTime;

  // Initialize core modules (YouTube is lazy loaded)
  initAudio();
  initTimer(settings);

  // Set up all UI modules
  setupEventListeners(loadYouTubeModule);
  setupMusicTooltipPositioning();
  setupGestures();
  setupMusicLibrary(loadYouTubeModule, showNotification);
  setupMusicModeToggle(loadYouTubeModule, showNotification);
  searchDropdown = setupYouTubeSearch(loadYouTubeModule, showNotification);

  // Initialize favorites badge
  updateFavoritesBadge();

  // Initialize plan system
  initPlanSelector();
  initPlanBuilder();
  initSettingsPanel();

  // Pulse UI controls
  initSteppers();
  initMusicPill();

  // Load and apply active workout plan
  loadAndApplyActivePlan();

  // Listen for plan selection to reload plan into timer
  eventBus.on("plan:selected", (data) => {
    if (data && data.plan) {
      const timer = getTimer();
      if (timer && data.plan.segments) {
        // Read repetitions from appropriate input based on plan mode
        let repetitions = 1;
        let smartRepetition = true; // Default to smart repetition

        if (data.plan.mode === "preset") {
          repetitions = parseInt($("#repetitionsPreset")?.value || 1);
          smartRepetition = $("#smartRepetitionPreset")?.checked ?? true;
        } else if (data.plan.mode === "custom") {
          repetitions = parseInt($("#repetitionsCustom")?.value || 1);
          smartRepetition = $("#smartRepetitionCustom")?.checked ?? true;
        } else if (data.plan.mode === "simple" || data.plan.id === "quick-start") {
          repetitions = 1; // Quick Start segments already contain every round
          smartRepetition = false; // Quick Start always uses full repetition
        }

        timer.loadPlanSegments(data.plan.segments, repetitions, smartRepetition);
        console.log(`[App] Reloaded plan segments: ${data.plan.name} (${repetitions}x, smart: ${smartRepetition})`);
      }
    }
  });

  // Start version checking (checks every 5 minutes)
  startVersionChecking();

  // Update version display in HTML
  const versionInfo = getVersionInfo();
  const appVersionEl = $("#appVersion");
  if (appVersionEl) {
    appVersionEl.textContent = `v${versionInfo.version}`;
  }

  // Log version info
  console.log(`🚀 CYCLE v${versionInfo.version}`);
  console.log(`   Build: ${versionInfo.buildTime}`);
  console.log("   Initialized successfully");

  // Hide app loader once everything is ready
  hideAppLoader();
}

/**
 * Hide the app loader with smooth transition
 */
function hideAppLoader() {
  const loader = document.getElementById("app-loader");
  if (!loader) return;

  // Small delay to ensure fonts and assets are loaded
  setTimeout(() => {
    loader.classList.add("hidden");

    // Remove from DOM after transition completes
    setTimeout(() => {
      loader.remove();
    }, 500);
  }, 300);
}

// Expose functions to window for YouTube module callbacks
window.updateFavoriteButton = updateFavoriteButton;
window.getTimer = getTimer;

// Initialize app when DOM is ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", init);
} else {
  init();
}

export {init};
