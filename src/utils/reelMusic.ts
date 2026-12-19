// Daily-rotating catchy Web Audio background music engine for the FACTS Daily Reel
// 7 distinct upbeat tracks (one per day, rotating automatically each calendar day).
// 100% Web Audio API synthesis — $0 API cost, works offline in PWA, and records directly into MediaRecorder video streams.

export type DrumStyle =
  | "fourOnFloor"
  | "popDrive"
  | "chillHop"
  | "tropical"
  | "electro"
  | "twoStep"
  | "discoGroove";

export type BassStyle =
  | "disco"
  | "drive"
  | "chill"
  | "bounce"
  | "synthwave"
  | "garage"
  | "funk";

export type LeadTimbre = "pluck" | "bell" | "marimba" | "arp" | "keys";

export interface ReelTrackPreset {
  id: string;
  name: string;
  bpm: number;
  beatSec: number;
  chords: number[][];
  bassRoots: number[];
  melody: number[];
  drumStyle: DrumStyle;
  bassStyle: BassStyle;
  leadTimbre: LeadTimbre;
  chordOsc: OscillatorType;
}

export function getLocalDayIndex(date: Date = new Date()): number {
  const utcMidnight = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor(utcMidnight / 86_400_000);
}

const RAW_TRACKS: Omit<ReelTrackPreset, "beatSec">[] = [
  // Day 0 — Upbeat Nu-Disco / Editorial Groove (118 BPM, G major)
  {
    id: "facts-beat",
    name: "Facts Beat",
    bpm: 118,
    drumStyle: "fourOnFloor",
    bassStyle: "disco",
    leadTimbre: "pluck",
    chordOsc: "triangle",
    chords: [
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [185.0, 220.0, 277.18, 329.63],  // F#m7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [220.0, 277.18, 329.63, 392.0],  // A7
    ],
    bassRoots: [98.0, 92.5, 82.41, 110.0],
    melody: [
      587.33, 0, 0, 659.25, 0, 0, 739.99, 0, 0, 0, 587.33, 0, 493.88, 0, 587.33, 0,
      659.25, 0, 0, 587.33, 0, 0, 554.37, 0, 0, 0, 440.0, 0, 493.88, 0, 554.37, 0,
      587.33, 0, 0, 659.25, 0, 0, 783.99, 0, 0, 0, 739.99, 0, 659.25, 0, 587.33, 0,
      554.37, 0, 659.25, 0, 739.99, 0, 880.0, 0, 0, 0, 739.99, 0, 659.25, 0, 0, 0,
    ],
  },

  // Day 1 — Bright Synth-Pop / Future-Funk (122 BPM, C major)
  {
    id: "city-pulse",
    name: "City Pulse",
    bpm: 122,
    drumStyle: "popDrive",
    bassStyle: "drive",
    leadTimbre: "bell",
    chordOsc: "sawtooth",
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
    ],
    bassRoots: [130.81, 110.0, 87.31, 98.0],
    melody: [
      523.25, 0, 659.25, 0, 783.99, 0, 0, 659.25, 0, 0, 880.0, 0, 783.99, 0, 659.25, 0,
      659.25, 0, 523.25, 0, 783.99, 0, 0, 659.25, 0, 0, 587.33, 0, 523.25, 0, 0, 0,
      523.25, 0, 659.25, 0, 880.0, 0, 0, 783.99, 0, 0, 659.25, 0, 587.33, 0, 523.25, 0,
      587.33, 0, 659.25, 0, 783.99, 0, 987.77, 0, 0, 880.0, 0, 783.99, 0, 659.25, 0, 0,
    ],
  },

  // Day 2 — Smooth Neo-Soul / Chill-Hop Bounce (112 BPM, F major)
  {
    id: "morning-wire",
    name: "Morning Wire",
    bpm: 112,
    drumStyle: "chillHop",
    bassStyle: "chill",
    leadTimbre: "keys",
    chordOsc: "sine",
    chords: [
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [164.81, 196.0, 246.94, 293.66], // Em7
      [146.83, 174.61, 220.0, 261.63], // Dm7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
    ],
    bassRoots: [87.31, 82.41, 73.42, 130.81],
    melody: [
      523.25, 0, 0, 587.33, 0, 659.25, 0, 0, 523.25, 0, 440.0, 0, 0, 0, 523.25, 0,
      493.88, 0, 0, 587.33, 0, 659.25, 0, 0, 783.99, 0, 659.25, 0, 587.33, 0, 0, 0,
      523.25, 0, 0, 440.0, 0, 587.33, 0, 0, 659.25, 0, 587.33, 0, 523.25, 0, 440.0, 0,
      523.25, 0, 587.33, 0, 659.25, 0, 783.99, 0, 0, 0, 659.25, 0, 523.25, 0, 0, 0,
    ],
  },

  // Day 3 — Sunny Tropical House / Editorial Pop (116 BPM, D major)
  {
    id: "golden-hour",
    name: "Golden Hour",
    bpm: 116,
    drumStyle: "tropical",
    bassStyle: "bounce",
    leadTimbre: "marimba",
    chordOsc: "triangle",
    chords: [
      [146.83, 185.0, 220.0, 277.18],  // Dmaj7
      [246.94, 293.66, 369.99, 440.0], // Bm7
      [196.0, 246.94, 293.66, 369.99], // Gmaj7
      [220.0, 277.18, 329.63, 392.0],  // A7
    ],
    bassRoots: [73.42, 123.47, 98.0, 110.0],
    melody: [
      587.33, 0, 739.99, 0, 880.0, 0, 739.99, 0, 0, 587.33, 0, 659.25, 0, 739.99, 0, 0,
      739.99, 0, 587.33, 0, 493.88, 0, 587.33, 0, 0, 739.99, 0, 659.25, 0, 587.33, 0, 0,
      493.88, 0, 587.33, 0, 739.99, 0, 783.99, 0, 0, 739.99, 0, 587.33, 0, 493.88, 0, 0,
      554.37, 0, 659.25, 0, 739.99, 0, 880.0, 0, 0, 739.99, 0, 659.25, 0, 587.33, 0, 0,
    ],
  },

  // Day 4 — Sleek Synthwave / Retro-Electro (124 BPM, A minor)
  {
    id: "neon-scoop",
    name: "Neon Scoop",
    bpm: 124,
    drumStyle: "electro",
    bassStyle: "synthwave",
    leadTimbre: "arp",
    chordOsc: "sawtooth",
    chords: [
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [196.0, 246.94, 293.66, 392.0],  // G
    ],
    bassRoots: [110.0, 87.31, 130.81, 98.0],
    melody: [
      440.0, 0, 523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0, 523.25, 0, 659.25, 0, 880.0, 0,
      523.25, 0, 659.25, 0, 783.99, 0, 659.25, 0, 523.25, 0, 440.0, 0, 523.25, 0, 659.25, 0,
      523.25, 0, 659.25, 0, 783.99, 0, 987.77, 0, 783.99, 0, 659.25, 0, 783.99, 0, 1046.5, 0,
      783.99, 0, 659.25, 0, 587.33, 0, 493.88, 0, 587.33, 0, 783.99, 0, 659.25, 0, 0, 0,
    ],
  },

  // Day 5 — Crisp UK-Garage / Lo-Fi House Bounce (114 BPM, Bb major)
  {
    id: "metro-flow",
    name: "Metro Flow",
    bpm: 114,
    drumStyle: "twoStep",
    bassStyle: "garage",
    leadTimbre: "keys",
    chordOsc: "triangle",
    chords: [
      [233.08, 293.66, 349.23, 440.0], // Bbmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [196.0, 233.08, 293.66, 349.23], // Gm7
      [261.63, 329.63, 392.0, 466.16], // C7
    ],
    bassRoots: [116.54, 110.0, 98.0, 130.81],
    melody: [
      587.33, 0, 0, 698.46, 0, 0, 587.33, 0, 523.25, 0, 0, 466.16, 0, 523.25, 587.33, 0,
      523.25, 0, 0, 659.25, 0, 0, 587.33, 0, 523.25, 0, 0, 440.0, 0, 523.25, 0, 0,
      466.16, 0, 0, 587.33, 0, 0, 698.46, 0, 783.99, 0, 0, 698.46, 0, 587.33, 0, 0,
      659.25, 0, 587.33, 0, 523.25, 0, 659.25, 0, 0, 783.99, 0, 698.46, 0, 587.33, 0, 0,
    ],
  },

  // Day 6 — Funky Indie-Disco Groove (120 BPM, Eb major)
  {
    id: "sunday-spin",
    name: "Sunday Spin",
    bpm: 120,
    drumStyle: "discoGroove",
    bassStyle: "funk",
    leadTimbre: "pluck",
    chordOsc: "triangle",
    chords: [
      [155.56, 196.0, 233.08, 293.66], // Ebmaj7
      [261.63, 311.13, 392.0, 466.16], // Cm7
      [174.61, 207.65, 261.63, 311.13], // Fm7
      [233.08, 293.66, 349.23, 415.3], // Bb7
    ],
    bassRoots: [77.78, 130.81, 87.31, 116.54],
    melody: [
      622.25, 0, 0, 698.46, 0, 783.99, 0, 0, 932.33, 0, 783.99, 0, 698.46, 0, 622.25, 0,
      622.25, 0, 523.25, 0, 698.46, 0, 0, 622.25, 0, 0, 466.16, 0, 523.25, 0, 622.25, 0,
      523.25, 0, 0, 622.25, 0, 698.46, 0, 0, 830.61, 0, 698.46, 0, 622.25, 0, 523.25, 0,
      587.33, 0, 698.46, 0, 783.99, 0, 932.33, 0, 0, 0, 783.99, 0, 698.46, 0, 622.25, 0,
    ],
  },
];

export const DAILY_REEL_TRACKS: ReelTrackPreset[] = RAW_TRACKS.map((t) => ({
  ...t,
  beatSec: 60 / t.bpm,
}));

export function getDailyReelTrack(dayIndex: number = getLocalDayIndex()): ReelTrackPreset {
  const safeIdx = ((dayIndex % DAILY_REEL_TRACKS.length) + DAILY_REEL_TRACKS.length) % DAILY_REEL_TRACKS.length;
  return DAILY_REEL_TRACKS[safeIdx];
}

// Default exports kept for backwards compatibility
export const REEL_BPM = DAILY_REEL_TRACKS[0].bpm;
export const REEL_BEAT_SEC = DAILY_REEL_TRACKS[0].beatSec;

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

export class ReelMusicEngine {
  private ctx: AudioContext;
  private track: ReelTrackPreset;
  private outputNode: GainNode;
  private compressor: DynamicsCompressorNode;
  private noiseBuf: AudioBuffer;
  private timerId: number | null = null;
  private nextNoteTime = 0;
  private currentStep = 0;
  private isRunning = false;
  private muted = false;
  private keepAliveOsc: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;

  constructor(
    ctx: AudioContext,
    destination: AudioNode,
    initialMuted = false,
    track: ReelTrackPreset = getDailyReelTrack()
  ) {
    this.ctx = ctx;
    this.track = track;
    this.muted = initialMuted;

    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.setValueAtTime(-14, ctx.currentTime);
    this.compressor.knee.setValueAtTime(18, ctx.currentTime);
    this.compressor.ratio.setValueAtTime(4, ctx.currentTime);
    this.compressor.attack.setValueAtTime(0.005, ctx.currentTime);
    this.compressor.release.setValueAtTime(0.15, ctx.currentTime);

    this.outputNode = ctx.createGain();
    this.outputNode.gain.setValueAtTime(initialMuted ? 0 : 0.72, ctx.currentTime);

    this.compressor.connect(this.outputNode);
    this.outputNode.connect(destination);

    this.noiseBuf = createNoiseBuffer(ctx, 0.25);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      const now = this.ctx.currentTime;
      this.outputNode.gain.cancelScheduledValues(now);
      this.outputNode.gain.setTargetAtTime(muted ? 0 : 0.72, now, 0.03);
    } catch {
      // Ignore gain ramp errors
    }
  }

  public start(startAtStep = 0): void {
    if (this.isRunning) return;
    this.isRunning = true;
    this.currentStep = ((startAtStep % 64) + 64) % 64;
    this.nextNoteTime = this.ctx.currentTime + 0.03;

    // Inaudible keep-alive signal (-100 dBFS) ensures mobile MediaRecorder receives
    // a continuous unbroken audio clock stream with zero dropped frames or early truncation.
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(20, this.ctx.currentTime);
      gain.gain.setValueAtTime(0.00001, this.ctx.currentTime);
      osc.connect(gain);
      gain.connect(this.outputNode);
      osc.start();
      this.keepAliveOsc = osc;
      this.keepAliveGain = gain;
    } catch {
      // ignore
    }

    const scheduleAheadSec = 0.14;
    const lookaheadMs = 25;
    const stepDuration = this.track.beatSec / 4; // 16th note

    const scheduler = () => {
      if (!this.isRunning) return;
      if (this.ctx.state === "suspended") return;

      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        this.scheduleStep(this.currentStep, this.nextNoteTime);
        this.nextNoteTime += stepDuration;
        this.currentStep = (this.currentStep + 1) % 64;
      }
    };

    scheduler();
    this.timerId = window.setInterval(scheduler, lookaheadMs);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    try {
      this.keepAliveOsc?.stop();
      this.keepAliveOsc?.disconnect();
      this.keepAliveGain?.disconnect();
    } catch {
      // ignore
    }
    this.keepAliveOsc = null;
    this.keepAliveGain = null;
  }

  public triggerTransitionWhoosh(): void {
    if (this.muted && this.outputNode.gain.value < 0.005) return;
    try {
      const now = this.ctx.currentTime;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuf;

      const filter = this.ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.Q.setValueAtTime(1.6, now);
      filter.frequency.setValueAtTime(750, now);
      filter.frequency.exponentialRampToValueAtTime(2800, now + 0.06);
      filter.frequency.exponentialRampToValueAtTime(900, now + 0.14);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.035);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.compressor);

      src.start(now);
      src.stop(now + 0.16);
    } catch {
      // Ignore whoosh synthesis errors
    }
  }

  private scheduleStep(step: number, time: number): void {
    const barIdx = Math.floor(step / 16); // 0..3
    const stepInBar = step % 16; // 0..15
    const chord = this.track.chords[barIdx];
    const bassRoot = this.track.bassRoots[barIdx];

    this.scheduleDrums(stepInBar, barIdx, time);
    this.scheduleBass(stepInBar, bassRoot, time);
    this.scheduleChords(stepInBar, chord, time);

    const melodyFreq = this.track.melody[step];
    if (melodyFreq > 0) {
      this.playLead(time, melodyFreq);
    }
  }

  private scheduleDrums(stepInBar: number, barIdx: number, time: number): void {
    switch (this.track.drumStyle) {
      case "chillHop":
        // Laid-back boom-bap bounce
        if (stepInBar === 0 || stepInBar === 7 || stepInBar === 10) {
          this.playKick(time, stepInBar === 0 ? 0.85 : 0.65);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.playClap(time, 0.2);
        }
        if (stepInBar % 2 === 0) {
          this.playHiHat(time, stepInBar === 14, stepInBar % 4 === 2 ? 0.12 : 0.06);
        }
        break;

      case "twoStep":
        // UK-garage 2-step syncopation
        if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10 || (barIdx % 2 === 1 && stepInBar === 15)) {
          this.playKick(time, stepInBar === 0 ? 0.85 : 0.6);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.playClap(time, 0.22);
        }
        if (stepInBar === 2 || stepInBar === 7 || stepInBar === 10 || stepInBar === 14) {
          this.playHiHat(time, stepInBar === 14, 0.13);
        } else if (stepInBar % 2 === 1) {
          this.playHiHat(time, false, 0.05);
        }
        break;

      case "tropical":
        // Warm dembow/tropical house pulse
        if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12) {
          this.playKick(time, 0.78);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.playClap(time, 0.19);
        }
        if (stepInBar === 2 || stepInBar === 6 || stepInBar === 10 || stepInBar === 14) {
          this.playHiHat(time, false, 0.12);
        } else if (stepInBar === 3 || stepInBar === 11) {
          this.playHiHat(time, false, 0.06);
        }
        break;

      case "electro":
        // Driving retro-electro
        if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12) {
          this.playKick(time, 0.9);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.playClap(time, 0.28);
        }
        if (stepInBar % 2 === 0) {
          this.playHiHat(time, stepInBar === 2 || stepInBar === 10, 0.11);
        }
        break;

      case "popDrive":
        // Snappy synth-pop
        if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12 || stepInBar === 14) {
          this.playKick(time, stepInBar === 14 ? 0.52 : 0.84);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.playClap(time, 0.24);
        }
        if (stepInBar % 2 === 0) {
          this.playHiHat(time, stepInBar === 14, stepInBar % 4 === 2 ? 0.15 : 0.07);
        }
        break;

      case "discoGroove":
        // Funky disco with off-beat open hats
        if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12) {
          this.playKick(time, 0.86);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.playClap(time, 0.25);
        }
        if (stepInBar % 4 === 2) {
          this.playHiHat(time, true, 0.14);
        } else if (stepInBar % 2 === 0) {
          this.playHiHat(time, false, 0.06);
        }
        break;

      case "fourOnFloor":
      default:
        if (stepInBar === 0 || stepInBar === 4 || stepInBar === 8 || stepInBar === 12 || (barIdx % 2 === 1 && stepInBar === 14)) {
          this.playKick(time, stepInBar === 14 ? 0.55 : 0.85);
        }
        if (stepInBar === 4 || stepInBar === 12) {
          this.playClap(time, 0.24);
        }
        if (stepInBar === 14) {
          this.playHiHat(time, true, 0.16);
        } else if (stepInBar % 2 === 0) {
          this.playHiHat(time, false, stepInBar % 4 === 2 ? 0.14 : 0.07);
        } else if (stepInBar === 7 || stepInBar === 15) {
          this.playHiHat(time, false, 0.05);
        }
        break;
    }
  }

  private scheduleBass(stepInBar: number, bassRoot: number, time: number): void {
    switch (this.track.bassStyle) {
      case "synthwave":
        // Driving 8th-note synth bass
        if (stepInBar % 2 === 0) {
          const freq = stepInBar === 14 ? bassRoot * 1.5 : stepInBar % 4 === 2 ? bassRoot * 2 : bassRoot;
          this.playBass(time, freq, 0.16, 0.3, "sawtooth");
        }
        break;

      case "chill":
        // Warm sub-bass groove
        if (stepInBar === 0) this.playBass(time, bassRoot, 0.36, 0.36, "triangle");
        else if (stepInBar === 7) this.playBass(time, bassRoot * 1.5, 0.18, 0.24, "triangle");
        else if (stepInBar === 10) this.playBass(time, bassRoot, 0.24, 0.3, "triangle");
        break;

      case "drive":
        // Punchy future-funk octaves
        if (stepInBar === 0 || stepInBar === 8) this.playBass(time, bassRoot, 0.2, 0.34, "sawtooth");
        else if (stepInBar === 2 || stepInBar === 10) this.playBass(time, bassRoot * 2, 0.13, 0.22, "sawtooth");
        else if (stepInBar === 6 || stepInBar === 14) this.playBass(time, bassRoot * 1.5, 0.14, 0.25, "sawtooth");
        break;

      case "bounce":
        // Bouncy tropical sub
        if (stepInBar === 0) this.playBass(time, bassRoot, 0.26, 0.35, "triangle");
        else if (stepInBar === 3) this.playBass(time, bassRoot, 0.16, 0.25, "triangle");
        else if (stepInBar === 6) this.playBass(time, bassRoot * 1.5, 0.2, 0.28, "triangle");
        else if (stepInBar === 12) this.playBass(time, bassRoot * 2, 0.16, 0.24, "triangle");
        break;

      case "garage":
        // Syncopated 2-step bass
        if (stepInBar === 0) this.playBass(time, bassRoot, 0.24, 0.34, "triangle");
        else if (stepInBar === 6) this.playBass(time, bassRoot * 1.5, 0.18, 0.26, "triangle");
        else if (stepInBar === 10) this.playBass(time, bassRoot * 2, 0.16, 0.24, "triangle");
        else if (stepInBar === 14) this.playBass(time, bassRoot, 0.14, 0.25, "triangle");
        break;

      case "funk":
        // Disco-funk slap pattern
        if (stepInBar === 0) this.playBass(time, bassRoot, 0.2, 0.35, "sawtooth");
        else if (stepInBar === 2) this.playBass(time, bassRoot * 2, 0.12, 0.22, "sawtooth");
        else if (stepInBar === 6) this.playBass(time, bassRoot, 0.16, 0.3, "sawtooth");
        else if (stepInBar === 9) this.playBass(time, bassRoot * 1.5, 0.14, 0.24, "sawtooth");
        else if (stepInBar === 12) this.playBass(time, bassRoot * 2, 0.14, 0.24, "sawtooth");
        break;

      case "disco":
      default:
        if (stepInBar === 0) this.playBass(time, bassRoot, 0.24, 0.36, "sawtooth");
        else if (stepInBar === 3) this.playBass(time, bassRoot * 2, 0.12, 0.22, "sawtooth");
        else if (stepInBar === 6) this.playBass(time, bassRoot, 0.16, 0.3, "sawtooth");
        else if (stepInBar === 10) this.playBass(time, bassRoot * 1.5, 0.14, 0.24, "sawtooth");
        else if (stepInBar === 13) this.playBass(time, bassRoot * 2, 0.12, 0.22, "sawtooth");
        break;
    }
  }

  private scheduleChords(stepInBar: number, chord: number[], time: number): void {
    if (this.track.drumStyle === "tropical") {
      if (stepInBar === 0 || stepInBar === 3 || stepInBar === 6 || stepInBar === 10) {
        this.playChordStab(time, chord, 0.2, 0.11);
      }
    } else if (this.track.drumStyle === "electro") {
      if (stepInBar === 0 || stepInBar === 8) {
        this.playChordStab(time, chord, 0.42, 0.09);
      }
    } else {
      if (stepInBar === 0 || stepInBar === 6 || stepInBar === 12) {
        this.playChordStab(time, chord, stepInBar === 0 ? 0.34 : 0.18, stepInBar === 0 ? 0.13 : 0.09);
      }
    }
  }

  private playKick(time: number, velocity: number): void {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(145, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.075);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.46 * velocity, time + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);

    osc.connect(gain);
    gain.connect(this.compressor);
    osc.start(time);
    osc.stop(time + 0.2);
  }

  private playClap(time: number, volume = 0.24): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1650, time);
    filter.Q.setValueAtTime(1.1, time);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.12);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    src.start(time);
    src.stop(time + 0.13);

    const osc = this.ctx.createOscillator();
    const oGain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(220, time);
    osc.frequency.exponentialRampToValueAtTime(115, time + 0.05);
    oGain.gain.setValueAtTime(0.11, time);
    oGain.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
    osc.connect(oGain);
    oGain.connect(this.compressor);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  private playHiHat(time: number, open: boolean, volume: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const hp = this.ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.setValueAtTime(open ? 6200 : 7800, time);

    const dur = open ? 0.14 : 0.04;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    src.connect(hp);
    hp.connect(gain);
    gain.connect(this.compressor);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private playBass(
    time: number,
    freq: number,
    dur: number,
    volume: number,
    wave: OscillatorType = "sawtooth"
  ): void {
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = wave;
    osc.frequency.setValueAtTime(freq, time);

    filter.type = "lowpass";
    filter.frequency.setValueAtTime(wave === "sawtooth" ? 620 : 480, time);
    filter.frequency.exponentialRampToValueAtTime(200, time + dur);
    filter.Q.setValueAtTime(2.0, time);

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(volume, time + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playChordStab(time: number, freqs: number[], dur: number, volume: number): void {
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(this.track.chordOsc === "sawtooth" ? 1450 : 1900, time);
    filter.frequency.exponentialRampToValueAtTime(820, time + dur);

    const chordGain = this.ctx.createGain();
    chordGain.gain.setValueAtTime(0.001, time);
    chordGain.gain.linearRampToValueAtTime(volume, time + 0.015);
    chordGain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    filter.connect(chordGain);
    chordGain.connect(this.compressor);

    const perVoice = 1 / Math.max(1, freqs.length);
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const vGain = this.ctx.createGain();
      osc.type = this.track.chordOsc;
      osc.frequency.setValueAtTime(f, time);
      vGain.gain.setValueAtTime(perVoice, time);
      osc.connect(vGain);
      vGain.connect(filter);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }
  }

  private playLead(time: number, freq: number): void {
    const osc = this.ctx.createOscillator();
    const harmonic = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const hGain = this.ctx.createGain();

    let dur = 0.22;
    let peakVol = 0.11;

    switch (this.track.leadTimbre) {
      case "bell":
        osc.type = "sine";
        harmonic.type = "triangle";
        harmonic.frequency.setValueAtTime(freq * 3, time);
        hGain.gain.setValueAtTime(0.18, time);
        filter.frequency.setValueAtTime(4200, time);
        filter.frequency.exponentialRampToValueAtTime(1400, time + 0.26);
        dur = 0.26;
        peakVol = 0.12;
        break;

      case "marimba":
        osc.type = "sine";
        harmonic.type = "sine";
        harmonic.frequency.setValueAtTime(freq * 4, time);
        hGain.gain.setValueAtTime(0.12, time);
        filter.frequency.setValueAtTime(2800, time);
        filter.frequency.exponentialRampToValueAtTime(900, time + 0.17);
        dur = 0.17;
        peakVol = 0.15;
        break;

      case "arp":
        osc.type = "sawtooth";
        harmonic.type = "square";
        harmonic.frequency.setValueAtTime(freq * 2, time);
        hGain.gain.setValueAtTime(0.12, time);
        filter.frequency.setValueAtTime(3200, time);
        filter.frequency.exponentialRampToValueAtTime(950, time + 0.16);
        dur = 0.16;
        peakVol = 0.09;
        break;

      case "keys":
        osc.type = "sine";
        harmonic.type = "sine";
        harmonic.frequency.setValueAtTime(freq * 2, time);
        hGain.gain.setValueAtTime(0.24, time);
        filter.frequency.setValueAtTime(2600, time);
        filter.frequency.exponentialRampToValueAtTime(1100, time + 0.28);
        dur = 0.28;
        peakVol = 0.13;
        break;

      case "pluck":
      default:
        osc.type = "triangle";
        harmonic.type = "sine";
        harmonic.frequency.setValueAtTime(freq * 2, time);
        hGain.gain.setValueAtTime(0.22, time);
        filter.frequency.setValueAtTime(3400, time);
        filter.frequency.exponentialRampToValueAtTime(1100, time + 0.22);
        dur = 0.22;
        peakVol = 0.11;
        break;
    }

    osc.frequency.setValueAtTime(freq, time);
    filter.type = "lowpass";

    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(peakVol, time + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

    osc.connect(filter);
    harmonic.connect(hGain);
    hGain.connect(filter);
    filter.connect(gain);
    gain.connect(this.compressor);

    osc.start(time);
    harmonic.start(time);
    osc.stop(time + dur + 0.02);
    harmonic.stop(time + dur + 0.02);
  }
}
