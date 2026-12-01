/**
 * Embed Fallback - Loads an alternative song when a video can't be embedded (errors 101/150)
 */

import {extractVideoId} from "../../utils/youtube-search.js";

/**
 * Create the handler used as YouTubeModule.onEmbeddingError.
 *
 * Guards against:
 * - endless chains when alternatives also refuse embedding (capped at maxAttempts)
 * - re-picking a song that already failed in the same chain
 * - overriding a song the user picked during the delay before the fallback loads
 *
 * @param {Object} deps
 * @param {Function} deps.getPlayer - Returns the YouTube module (or null)
 * @param {Function} deps.pickAlternative - (excludeVideoIds: string[]) => song {title, url} | null
 * @param {Function} deps.showNotification - (message, isError) => void
 * @param {Function} [deps.onLoaded] - (player, song) => void, called after the alternative loads
 * @param {number} [deps.delayMs=1500] - Delay before loading the alternative
 * @param {number} [deps.maxAttempts=3] - Max automatic alternatives in a row
 * @returns {Function} (errorMessage) => void
 */
export function createEmbeddingErrorHandler({
  getPlayer,
  pickAlternative,
  showNotification,
  onLoaded = null,
  delayMs = 1500,
  maxAttempts = 3
}) {
  let lastAutoPickedVideoId = null;
  let attempts = 0;
  let failedInChain = [];

  return function handleEmbeddingError(errorMessage) {
    const player = getPlayer();
    if (!player) return;

    const failedVideoId = player.currentVideoId || null;

    // A failure of the song we picked automatically continues the chain;
    // anything else (a song the user chose) starts a new one
    if (failedVideoId && failedVideoId === lastAutoPickedVideoId) {
      attempts++;
    } else {
      attempts = 1;
      failedInChain = [];
    }
    if (failedVideoId) failedInChain.push(failedVideoId);

    if (attempts > maxAttempts) {
      lastAutoPickedVideoId = null;
      showNotification(`${errorMessage}. Could not find a playable song, please pick another one.`, true);
      return;
    }

    const song = pickAlternative([...failedInChain]);
    if (!song) {
      showNotification("No alternative songs available", true);
      return;
    }

    showNotification(`${errorMessage}. Loading alternative song...`, false);
    console.log("[Embed fallback] Selected random song:", song.title);

    setTimeout(async () => {
      // The user loaded something else in the meantime: keep their choice
      if ((player.currentVideoId || null) !== failedVideoId) {
        console.log("[Embed fallback] Skipping alternative song, a different video was loaded meanwhile");
        return;
      }

      const youtubeUrl = document.querySelector("#youtubeUrl");
      if (youtubeUrl) {
        youtubeUrl.value = song.url;
      }

      lastAutoPickedVideoId = extractVideoId(song.url);

      try {
        const loaded = await player.loadVideo(song.url);
        if (loaded === false) return;

        if (typeof onLoaded === "function") {
          onLoaded(player, song);
        }

        showNotification(`Now playing: ${song.title}`, false);
      } catch (error) {
        console.error("Failed to load alternative song:", error);
        showNotification("Failed to load alternative song", true);
      }
    }, delayMs);
  };
}
