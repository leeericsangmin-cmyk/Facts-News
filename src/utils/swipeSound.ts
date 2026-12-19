// Synthesized crisp paper/card swipe sound effect using Web Audio API
// Works 100% offline (ideal for PWA) with zero external audio assets.
// Automatically suspends and mutes whenever the app/tab moves to the background.

let sharedAudioCtx: AudioContext | null = null;
let cachedNoiseBuffer: AudioBuffer | null = null;
let lifecycleBound = false;
let isWindowHiddenOrBlurred = false;

function checkIsForeground(): boolean {
  if (typeof document === "undefined" || typeof window === "undefined") return false;
  if (document.hidden || document.visibilityState !== "visible") return false;
  if (isWindowHiddenOrBlurred) return false;
  return true;
}

export function suspendSwipeAudio(): void {
  try {
    if (sharedAudioCtx && sharedAudioCtx.state === "running") {
      void sharedAudioCtx.suspend();
    }
  } catch {
    // Ignore suspend errors
  }
}

function bindLifecycleListeners(): void {
  if (lifecycleBound || typeof window === "undefined" || typeof document === "undefined") return;
  lifecycleBound = true;

  const handleBackground = () => {
    isWindowHiddenOrBlurred = true;
    suspendSwipeAudio();
  };

  const handleForeground = () => {
    if (!document.hidden && document.visibilityState === "visible") {
      isWindowHiddenOrBlurred = false;
    }
  };

  const handleVisibilityChange = () => {
    if (document.hidden || document.visibilityState !== "visible") {
      handleBackground();
    } else {
      handleForeground();
    }
  };

  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("pagehide", handleBackground);
  window.addEventListener("blur", handleBackground);
  document.addEventListener("freeze", handleBackground);
  window.addEventListener("pageshow", handleForeground);
  window.addEventListener("focus", handleForeground);
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  bindLifecycleListeners();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (cachedNoiseBuffer && cachedNoiseBuffer.sampleRate === ctx.sampleRate) {
    return cachedNoiseBuffer;
  }
  const durationSec = 0.18;
  const length = Math.floor(ctx.sampleRate * durationSec);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  cachedNoiseBuffer = buffer;
  return buffer;
}

/**
 * Must be called inside a user gesture (e.g., clicking the Auto Swipe toggle)
 * so mobile Safari / Chrome / PWA unlock Web Audio playback.
 */
export function unlockSwipeAudio(): void {
  try {
    isWindowHiddenOrBlurred = false;
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    // Pre-warm noise buffer for zero-latency playback
    getNoiseBuffer(ctx);
  } catch {
    // Ignore audio initialization failures in restricted environments
  }
}

/**
 * Plays a short, tactile card-swipe / paper-turn sound effect.
 * Strictly blocked whenever the app is hidden, exited, locked, or blurred.
 */
export function playSwipeSound(): void {
  try {
    bindLifecycleListeners();
    if (!checkIsForeground()) {
      suspendSwipeAudio();
      return;
    }

    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const now = ctx.currentTime;

    // 1. Filtered noise swoosh (crisp paper/card slide)
    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = getNoiseBuffer(ctx);

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.Q.setValueAtTime(1.5, now);
    bandpass.frequency.setValueAtTime(850, now);
    bandpass.frequency.exponentialRampToValueAtTime(2400, now + 0.055);
    bandpass.frequency.exponentialRampToValueAtTime(750, now + 0.14);

    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.001, now);
    noiseGain.gain.linearRampToValueAtTime(0.14, now + 0.032);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.145);

    noiseSource.connect(bandpass);
    bandpass.connect(noiseGain);
    noiseGain.connect(ctx.destination);

    noiseSource.start(now);
    noiseSource.stop(now + 0.155);

    // 2. Subtle soft card settle tap
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(92, now + 0.048);

    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.001, now);
    oscGain.gain.linearRampToValueAtTime(0.032, now + 0.008);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

    osc.connect(oscGain);
    oscGain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + 0.058);
  } catch {
    // Ignore audio playback errors gracefully
  }
}
