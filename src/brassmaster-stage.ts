/**
 * Brassmaster oracle stage swap: the still frame and the animated GIF
 * trade places under the speaker (JS toggles `.hidden`; the
 * `.brassmaster-stage img.hidden` rule parks the hidden frame with
 * `display: none` on every viewport).
 *
 * Idle, generating, and after speech: the still. Speaking: the GIF.
 * The swap is speaking-STATE feedback, not decorative motion, so it
 * must track speech on every platform — including desktops whose OS
 * prefers reduced motion, where gating the swap left the still up
 * while the voice played. Only the decorative motion (typewriter
 * reveal pacing, smooth scroll) honors the reduced-motion
 * preference, in the view.
 *
 * Pure w.r.t. the passed frames: each helper only flips `.hidden` on
 * the two images. The view keeps the stage-mount guard and the
 * load-error removal; a frame that failed to load reports
 * `isConnected === false` after removal and is simply skipped, so a
 * dead GIF keeps the still (or the placeholder below it) instead of
 * a broken icon. Idempotent — repeat calls just re-apply.
 */

/** Minimal frame surface the swap needs; real elements satisfy this. */
export interface StageFrame {
  readonly isConnected: boolean;
  readonly classList: {
    add(cls: string): void;
    remove(cls: string): void;
  };
}

/** Idle state: park the GIF, show the still (when it loaded). */
export function showStageStill(
  still: StageFrame | null | undefined,
  live: StageFrame | null | undefined,
): void {
  live?.classList.add("hidden");
  if (still?.isConnected) still.classList.remove("hidden");
}

/** Speaking state: park the still, show the GIF (when it loaded). */
export function showStageAnimated(
  still: StageFrame | null | undefined,
  live: StageFrame | null | undefined,
): void {
  // The GIF failed to load: stay on the still (or the placeholder
  // below it) rather than showing a broken frame.
  if (!live?.isConnected) return;
  still?.classList.add("hidden");
  live.classList.remove("hidden");
}
