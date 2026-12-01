/**
 * Hold-to-confirm button: the action fires only after the button is held for `duration` ms.
 * Used for "end workout" so a stray tap with sweaty fingers can't end a session.
 * Keyboard users confirm by holding Enter/Space the same way.
 */

export const DEFAULT_HOLD_MS = 900;

/**
 * @param {HTMLElement} button
 * @param {Function} onConfirm
 * @param {{duration?: number}} [options]
 * @returns {Function} cleanup
 */
export function initHoldButton(button, onConfirm, {duration = DEFAULT_HOLD_MS} = {}) {
  if (!button) return () => {};

  let timer = null;
  button.style.setProperty("--hold-duration", `${duration}ms`);

  const cancel = () => {
    clearTimeout(timer);
    timer = null;
    button.classList.remove("is-holding");
  };

  const begin = () => {
    if (timer) return;
    button.classList.add("is-holding");
    timer = setTimeout(() => {
      cancel();
      onConfirm();
    }, duration);
  };

  const onPointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    begin();
  };
  const onKeyDown = (e) => {
    if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
      e.preventDefault();
      begin();
    }
  };
  const onKeyUp = (e) => {
    if (e.key === "Enter" || e.key === " ") cancel();
  };
  // A plain click (no hold) does nothing; stop it reaching gesture handlers
  const onClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  const onContextMenu = (e) => e.preventDefault();

  button.addEventListener("pointerdown", onPointerDown);
  ["pointerup", "pointerleave", "pointercancel"].forEach((t) => button.addEventListener(t, cancel));
  button.addEventListener("keydown", onKeyDown);
  button.addEventListener("keyup", onKeyUp);
  button.addEventListener("blur", cancel);
  button.addEventListener("click", onClick);
  button.addEventListener("contextmenu", onContextMenu);

  return () => {
    cancel();
    button.removeEventListener("pointerdown", onPointerDown);
    ["pointerup", "pointerleave", "pointercancel"].forEach((t) => button.removeEventListener(t, cancel));
    button.removeEventListener("keydown", onKeyDown);
    button.removeEventListener("keyup", onKeyUp);
    button.removeEventListener("blur", cancel);
    button.removeEventListener("click", onClick);
    button.removeEventListener("contextmenu", onContextMenu);
  };
}
