/**
 * Music pill - the small "now playing" button in the header.
 *
 * It mirrors the existing player markup (#musicControls / #musicTitle / play-pause icons)
 * instead of hooking into the YouTube modules, so it stays correct whatever updates them.
 */

const EMPTY_LABEL = "Add music";

/**
 * Work out what the pill should show from the player markup
 * @param {Document|HTMLElement} root
 * @returns {{title: string, hasMusic: boolean, isPlaying: boolean}}
 */
export function readPlayerState(root = document) {
  const controls = root.querySelector("#musicControls");
  const titleEl = root.querySelector("#musicTitle");
  const pauseIcon = root.querySelector("#musicPlayPauseBtn .pause-icon");

  const hasMusic = !!controls && !controls.classList.contains("hidden");
  const rawTitle = titleEl?.textContent?.trim() ?? "";
  const title = hasMusic && rawTitle && rawTitle !== "No song loaded" ? rawTitle : EMPTY_LABEL;
  // The pause icon is visible while music plays
  const isPlaying = hasMusic && !!pauseIcon && !pauseIcon.classList.contains("hidden");

  return {title, hasMusic: title !== EMPTY_LABEL, isPlaying};
}

/**
 * Render the pill from the current player state
 */
export function renderMusicPill() {
  const pill = document.getElementById("musicPill");
  const label = document.getElementById("musicPillTitle");
  if (!pill || !label) return;

  const {title, hasMusic, isPlaying} = readPlayerState();
  label.textContent = title;
  pill.classList.toggle("is-playing", isPlaying);
  pill.setAttribute("aria-label", hasMusic ? `Music: ${title}` : "Add music");
}

/**
 * Keep the pill in sync with the player
 * @returns {MutationObserver|null}
 */
export function initMusicPill() {
  const controls = document.getElementById("musicControls");
  renderMusicPill();
  if (!controls) return null;

  const observer = new MutationObserver(() => renderMusicPill());
  observer.observe(controls, {attributes: true, attributeFilter: ["class"], childList: true, characterData: true, subtree: true});
  return observer;
}
