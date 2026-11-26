/**
 * Visible mute/stop control for the Brassmaster voice. One compact
 * button plus a short status note; mounted on the Today reading and
 * the interview views. No voice picker.
 *
 * The button toggles the persisted `ttsMuted` pref: unmuting speaks
 * the current text immediately, muting stops playback at once.
 * While audio plays the button becomes Stop. When the browser
 * blocks autoplay, the button becomes Listen until the user taps.
 */

import { getPrefs, savePrefs } from "./store";
import {
  isSpeaking,
  speakText,
  stopSpeech,
  ttsStatusMessage,
  type SpeakOptions,
  type SpeakResult,
} from "./tts";

export interface TtsControlOptions {
  /** Current speakable text (reading body or interview question). */
  getText: () => string;
  /**
   * Speech engine for speak/replay/unmute. Defaults to live TTS;
   * the interview passes the clip-first prompter so mute, stop,
   * and replay keep working unchanged on pre-recorded prompts.
   * The control always passes a liveness probe as the second
   * argument; engines without one simply ignore it.
   */
  speakImpl?: (text: string, opts?: SpeakOptions) => Promise<SpeakResult>;
}

export interface TtsControlHandle {
  /**
   * Speak new content (respects mute). Resolves with the outcome once
   * playback starts or fails — callers that don't care may ignore the
   * promise, which never rejects.
   */
  speak: (text: string) => Promise<SpeakResult>;
  /** Silence playback. */
  stop: () => void;
}

export function mountTtsControl(
  container: HTMLElement,
  opts: TtsControlOptions,
): TtsControlHandle {
  container.innerHTML = `
    <div class="tts-control">
      <button type="button" class="ghost tts-toggle" data-tts-state="idle">🔊 Voice on</button>
      <p class="tts-note" role="status"></p>
    </div>`;
  const btn = container.querySelector<HTMLButtonElement>(".tts-toggle")!;
  const note = container.querySelector(".tts-note")!;
  // Set when autoplay was blocked: the next tap replays the cached
  // audio as a user gesture instead of toggling mute.
  let needsGesture = false;

  async function paint(): Promise<void> {
    if (!container.isConnected) return;
    const prefs = await getPrefs().catch(() => ({ ttsMuted: false }));
    const muted = prefs.ttsMuted === true;
    if (needsGesture && !muted) {
      btn.textContent = "▶ Listen";
      btn.dataset.ttsState = "blocked";
    } else if (muted) {
      btn.textContent = "🔇 Voice off";
      btn.dataset.ttsState = "muted";
    } else if (isSpeaking()) {
      btn.textContent = "⏹ Stop";
      btn.dataset.ttsState = "playing";
    } else {
      btn.textContent = "🔊 Voice on";
      btn.dataset.ttsState = "idle";
    }
  }

  function show(result: Parameters<typeof ttsStatusMessage>[0]): void {
    note.textContent = ttsStatusMessage(result);
  }

  function speak(text: string): Promise<SpeakResult> {
    // The view left while its content was still generating: never
    // start speech for a departed plate — no quota burn, no voice
    // leaking onto the next tab. The probe below covers a view that
    // leaves mid-synthesis the same way.
    if (!container.isConnected) return Promise.resolve("skipped");
    const impl = opts.speakImpl ?? speakText;
    const probe: SpeakOptions = { isLive: () => container.isConnected };
    return impl(text, probe).then((result) => {
      needsGesture = result === "blocked";
      show(result);
      void paint();
      return result;
    });
  }

  btn.addEventListener("click", () => {
    if (needsGesture) {
      needsGesture = false;
      note.textContent = "";
      speak(opts.getText());
      return;
    }
    if (isSpeaking()) {
      stopSpeech();
      void paint();
      return;
    }
    void getPrefs().then((prefs) => {
      const muted = !prefs.ttsMuted;
      void savePrefs({ ...prefs, ttsMuted: muted }).then(() => {
        if (muted) {
          stopSpeech();
          note.textContent = "";
        } else {
          speak(opts.getText());
        }
        void paint();
      });
    });
  });

  // Follow playback so Stop flips back when audio ends. The tick
  // retires itself when the view unmounts — no cross-route leak.
  const timer = window.setInterval(() => {
    if (!container.isConnected) {
      window.clearInterval(timer);
      stopSpeech();
      return;
    }
    void paint();
  }, 500);

  void paint();
  return {
    speak,
    stop: () => {
      stopSpeech();
      void paint();
    },
  };
}
