import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import {
  Film,
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Download,
  Shuffle,
  Volume2,
  VolumeX,
  Check,
  FileText,
  Square,
  Music,
  Share2,
} from "lucide-react";
import { NewsEvent } from "../types.js";
import {
  ReelMusicEngine,
  ReelTrackPreset,
  getDailyReelTrack,
  getLocalDayIndex,
} from "../utils/reelMusic.js";

export interface DailySummaryStory {
  topicKey: string;
  sectionNum: string;
  sectionLabel: string;
  event: NewsEvent;
  dateFormatted: string;
  directUrl: string;
  whenFormatted: string;
}

interface DailySummaryVideoModalProps {
  todayDate: string;
  stories: DailySummaryStory[];
  onShuffle: () => void;
}

type SlideKind = "intro" | "story-title" | "five-w" | "outro";

interface VideoSlide {
  id: string;
  kind: SlideKind;
  durationSec: number;
  startSec: number;
  endSec: number;
  storyIndex?: number;
  categoryName?: string;
  sectionNum?: string;
  sectionLabel?: string;
  headline?: string;
  publisher?: string;
  dateFormatted?: string;
  inquiryLabel?: string;
  inquirySubtitle?: string;
  inquiryValue?: string;
  subStepIndex?: number; // 0..6 within story
}

interface DailyReelTheme {
  id: string;
  name: string;
  bg: string;
  darkCard: string;
  cardBg: string;
  accent: string;
  glow: string;
  soft: string;
  accentTextClass: string;
  softTextClass: string;
  accentBgClass: string;
  accentHoverBgClass: string;
  sliderAccentClass: string;
}

const DAILY_REEL_THEMES: DailyReelTheme[] = [
  {
    id: "crimson-press",
    name: "Crimson Press",
    bg: "#111113",
    darkCard: "#18181b",
    cardBg: "#faf9f6",
    accent: "#e11d48",
    glow: "rgba(225, 29, 72, 0.34)",
    soft: "#fda4af",
    accentTextClass: "text-[#e11d48]",
    softTextClass: "text-[#fda4af]",
    accentBgClass: "bg-[#e11d48]",
    accentHoverBgClass: "hover:bg-[#be123c]",
    sliderAccentClass: "accent-[#e11d48]",
  },
  {
    id: "cobalt-pulse",
    name: "Cobalt Pulse",
    bg: "#0b1222",
    darkCard: "#131c31",
    cardBg: "#f8fafc",
    accent: "#2563eb",
    glow: "rgba(37, 99, 235, 0.36)",
    soft: "#93c5fd",
    accentTextClass: "text-[#2563eb]",
    softTextClass: "text-[#93c5fd]",
    accentBgClass: "bg-[#2563eb]",
    accentHoverBgClass: "hover:bg-[#1d4ed8]",
    sliderAccentClass: "accent-[#2563eb]",
  },
  {
    id: "emerald-wire",
    name: "Emerald Wire",
    bg: "#091713",
    darkCard: "#10241e",
    cardBg: "#f7fbf9",
    accent: "#059669",
    glow: "rgba(5, 150, 105, 0.34)",
    soft: "#6ee7b7",
    accentTextClass: "text-[#059669]",
    softTextClass: "text-[#6ee7b7]",
    accentBgClass: "bg-[#059669]",
    accentHoverBgClass: "hover:bg-[#047857]",
    sliderAccentClass: "accent-[#059669]",
  },
  {
    id: "amber-dispatch",
    name: "Amber Dispatch",
    bg: "#17110b",
    darkCard: "#241b12",
    cardBg: "#fdfaf3",
    accent: "#d97706",
    glow: "rgba(217, 119, 6, 0.34)",
    soft: "#fcd34d",
    accentTextClass: "text-[#d97706]",
    softTextClass: "text-[#fcd34d]",
    accentBgClass: "bg-[#d97706]",
    accentHoverBgClass: "hover:bg-[#b45309]",
    sliderAccentClass: "accent-[#d97706]",
  },
  {
    id: "violet-edition",
    name: "Violet Edition",
    bg: "#140e1f",
    darkCard: "#1f1630",
    cardBg: "#faf8ff",
    accent: "#7c3aed",
    glow: "rgba(124, 58, 237, 0.36)",
    soft: "#c4b5fd",
    accentTextClass: "text-[#7c3aed]",
    softTextClass: "text-[#c4b5fd]",
    accentBgClass: "bg-[#7c3aed]",
    accentHoverBgClass: "hover:bg-[#6d28d9]",
    sliderAccentClass: "accent-[#7c3aed]",
  },
  {
    id: "teal-bulletin",
    name: "Teal Bulletin",
    bg: "#09161b",
    darkCard: "#11242c",
    cardBg: "#f5fbfd",
    accent: "#0891b2",
    glow: "rgba(8, 145, 178, 0.34)",
    soft: "#67e8f9",
    accentTextClass: "text-[#0891b2]",
    softTextClass: "text-[#67e8f9]",
    accentBgClass: "bg-[#0891b2]",
    accentHoverBgClass: "hover:bg-[#0e7490]",
    sliderAccentClass: "accent-[#0891b2]",
  },
  {
    id: "coral-express",
    name: "Coral Express",
    bg: "#180f11",
    darkCard: "#26171a",
    cardBg: "#fdf9f6",
    accent: "#ea580c",
    glow: "rgba(234, 88, 12, 0.34)",
    soft: "#fdba74",
    accentTextClass: "text-[#ea580c]",
    softTextClass: "text-[#fdba74]",
    accentBgClass: "bg-[#ea580c]",
    accentHoverBgClass: "hover:bg-[#c2410c]",
    sliderAccentClass: "accent-[#ea580c]",
  },
];

function getDailyReelTheme(dayIndex: number): DailyReelTheme {
  const safeIdx = ((dayIndex % DAILY_REEL_THEMES.length) + DAILY_REEL_THEMES.length) % DAILY_REEL_THEMES.length;
  return DAILY_REEL_THEMES[safeIdx];
}

const VIDEO_W = 720;
const VIDEO_H = 1280;
const FPS = 30;
const TRANSITION_SEC = 0.28;

function getIsoDateSlug(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

// Beat-synced slide durations matched to today's track BPM so every cut lands cleanly on the beat!
function buildSlides(
  stories: DailySummaryStory[],
  beatSec: number
): { slides: VideoSlide[]; totalDurationSec: number } {
  const slides: VideoSlide[] = [];
  let cursor = 0;

  const pushSlide = (partial: Omit<VideoSlide, "startSec" | "endSec">) => {
    const startSec = cursor;
    const endSec = cursor + partial.durationSec;
    cursor = endSec;
    slides.push({ ...partial, startSec, endSec });
  };

  const featuredStory = stories[0];

  // Intro: 5 beats so the viewer clearly sees FACTS + the article's category right at the start
  pushSlide({
    id: "intro",
    kind: "intro",
    durationSec: beatSec * 5,
    storyIndex: 0,
    categoryName: featuredStory?.topicKey,
    sectionNum: featuredStory?.sectionNum,
    sectionLabel: featuredStory?.sectionLabel,
  });

  stories.forEach((story, idx) => {
    // Story Title Card: 5 beats
    pushSlide({
      id: `story-${idx}-title`,
      kind: "story-title",
      durationSec: beatSec * 5,
      storyIndex: idx,
      categoryName: story.topicKey,
      sectionNum: story.sectionNum,
      sectionLabel: story.sectionLabel,
      headline: story.event.title,
      publisher: story.event.publisher || "Verified Wire",
      dateFormatted: story.dateFormatted,
      subStepIndex: 0,
    });

    const fiveWs: { label: string; subtitle: string; value: string }[] = [
      { label: "WHO", subtitle: "Subject Entity", value: story.event.fiveWs.who || "" },
      { label: "WHAT", subtitle: "Incident & Action", value: story.event.fiveWs.what || "" },
      { label: "WHERE", subtitle: "Location & Facility", value: story.event.fiveWs.where || "" },
      { label: "WHEN", subtitle: "Timeline & News Cycle", value: story.whenFormatted || "" },
      { label: "WHY", subtitle: "Motive & Objective", value: story.event.fiveWs.why || "" },
      { label: "HOW", subtitle: "Mechanism & Means", value: story.event.fiveWs.how || "" },
    ];

    // Each 5W1H card: 4 beats — cuts right on the downbeat!
    fiveWs.forEach((item, wIdx) => {
      pushSlide({
        id: `story-${idx}-${item.label.toLowerCase()}`,
        kind: "five-w",
        durationSec: beatSec * 4,
        storyIndex: idx,
        categoryName: story.topicKey,
        sectionNum: story.sectionNum,
        sectionLabel: story.sectionLabel,
        headline: story.event.title,
        inquiryLabel: item.label,
        inquirySubtitle: item.subtitle,
        inquiryValue: item.value,
        subStepIndex: wIdx + 1,
      });
    });
  });

  // Outro: 4 beats
  pushSlide({
    id: "outro",
    kind: "outro",
    durationSec: beatSec * 4,
    categoryName: featuredStory?.topicKey,
    sectionNum: featuredStory?.sectionNum,
    sectionLabel: featuredStory?.sectionLabel,
  });

  return { slides, totalDurationSec: cursor };
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const cleaned = (text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return [""];
  const words = cleaned.split(" ");
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = "";
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

const fittedTextCache = new Map<string, { fontSize: number; lineHeight: number; lines: string[] }>();

function fitTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  fontSizes: number[],
  fontWeight: string,
  lineHeightRatio: number
): { fontSize: number; lineHeight: number; lines: string[] } {
  const cacheKey = `${maxWidth}|${maxHeight}|${fontWeight}|${lineHeightRatio}|${fontSizes.join(",")}|${text}`;
  const cached = fittedTextCache.get(cacheKey);
  if (cached) return cached;

  let result: { fontSize: number; lineHeight: number; lines: string[] } | null = null;
  for (const size of fontSizes) {
    ctx.font = `${fontWeight} ${size}px Georgia, "Times New Roman", serif`;
    const lines = wrapText(ctx, text, maxWidth);
    const lh = Math.round(size * lineHeightRatio);
    if (lines.length * lh <= maxHeight) {
      result = { fontSize: size, lineHeight: lh, lines };
      break;
    }
  }
  if (!result) {
    const fallbackSize = fontSizes[fontSizes.length - 1];
    ctx.font = `${fontWeight} ${fallbackSize}px Georgia, "Times New Roman", serif`;
    const lines = wrapText(ctx, text, maxWidth);
    const lh = Math.round(fallbackSize * lineHeightRatio);
    const maxLines = Math.max(1, Math.floor(maxHeight / lh));
    result = { fontSize: fallbackSize, lineHeight: lh, lines: lines.slice(0, maxLines) };
  }

  if (fittedTextCache.size > 120) {
    fittedTextCache.clear();
  }
  fittedTextCache.set(cacheKey, result);
  return result;
}

let cachedDotTileCanvas: HTMLCanvasElement | null = null;
function getDotPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (typeof document === "undefined") return null;
  if (!cachedDotTileCanvas) {
    const tile = document.createElement("canvas");
    tile.width = 36;
    tile.height = 36;
    const tctx = tile.getContext("2d");
    if (tctx) {
      tctx.fillStyle = "rgba(255, 255, 255, 0.045)";
      tctx.fillRect(24, 24, 2, 2);
    }
    cachedDotTileCanvas = tile;
  }
  return ctx.createPattern(cachedDotTileCanvas, "repeat");
}

function truncateCanvasLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let out = clean;
  while (out.length > 3 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trimEnd()}…`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawReelFrame(
  ctx: CanvasRenderingContext2D,
  tSec: number,
  slides: VideoSlide[],
  totalDurationSec: number,
  todayDate: string,
  totalStories: number,
  theme: DailyReelTheme,
  track: ReelTrackPreset
): number {
  const clampedT = Math.min(Math.max(0, tSec), Math.max(0, totalDurationSec - 0.001));
  let slideIdx = slides.findIndex((s) => clampedT >= s.startSec && clampedT < s.endSec);
  if (slideIdx === -1) slideIdx = Math.max(0, slides.length - 1);
  const slide = slides[slideIdx];
  if (!slide) return 0;

  const localT = Math.max(0, clampedT - slide.startSec);
  const slideProgress = Math.min(1, localT / Math.max(0.01, slide.durationSec));

  // Beat pulse calculation matched to today's track BPM (sharp attack on downbeat, smooth decay)
  const beatPhase = (clampedT / track.beatSec) % 1;
  const beatPulse = Math.pow(1 - beatPhase, 3.2);

  // Kinetic spring-like entrance
  const rawEnter = Math.min(1, localT / TRANSITION_SEC);
  const easeOut = 1 - Math.pow(1 - rawEnter, 3);
  const cardScale = 0.93 + 0.07 * easeOut;
  const cardSlideY = (1 - easeOut) * 38;
  const cardAlpha = 0.2 + 0.8 * easeOut;

  // 1. Dark Cinematic Editorial Backdrop (daily color scheme)
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

  // Beat-reactive ambient radial glow (top-right & bottom-left)
  const glowRadiusTop = 360 + beatPulse * 55;
  const topGlow = ctx.createRadialGradient(
    VIDEO_W * 0.82,
    VIDEO_H * 0.16,
    20,
    VIDEO_W * 0.82,
    VIDEO_H * 0.16,
    glowRadiusTop
  );
  topGlow.addColorStop(0, theme.glow);
  topGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

  const bottomGlow = ctx.createRadialGradient(
    VIDEO_W * 0.18,
    VIDEO_H * 0.84,
    20,
    VIDEO_W * 0.18,
    VIDEO_H * 0.84,
    340 + beatPulse * 45
  );
  bottomGlow.addColorStop(0, "rgba(250, 249, 246, 0.09)");
  bottomGlow.addColorStop(1, "rgba(17, 17, 19, 0)");
  ctx.fillStyle = bottomGlow;
  ctx.fillRect(0, 0, VIDEO_W, VIDEO_H);

  // Subtle moving dot-grid editorial texture (single GPU pattern fill instead of ~660 fillRect calls)
  const dotPattern = getDotPattern(ctx);
  if (dotPattern) {
    const driftY = (clampedT * 14) % 36;
    ctx.save();
    ctx.translate(0, driftY);
    ctx.fillStyle = dotPattern;
    ctx.fillRect(0, -36, VIDEO_W, VIDEO_H + 72);
    ctx.restore();
  }

  // Giant subtle sliding kinetic watermark behind the card
  const watermarkLabel =
    slide.kind === "intro"
      ? "FACTS"
      : slide.kind === "outro"
        ? "DAILY"
        : slide.kind === "story-title"
          ? `0${(slide.storyIndex ?? 0) + 1}`
          : slide.inquiryLabel || "5W1H";
  ctx.save();
  ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
  ctx.font = '900 220px Georgia, "Times New Roman", serif';
  ctx.textAlign = "center";
  ctx.fillText(watermarkLabel, VIDEO_W / 2 - (1 - easeOut) * 40, VIDEO_H * 0.56);
  ctx.restore();

  // 2. Instagram-Style Multi-Segment Top Progress Bar
  const padX = 36;
  const segY = 30;
  const segGap = 6;
  const totalSegs = slides.length;
  const segW = (VIDEO_W - padX * 2 - segGap * (totalSegs - 1)) / totalSegs;

  for (let i = 0; i < totalSegs; i++) {
    const sx = padX + i * (segW + segGap);
    ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
    drawRoundedRect(ctx, sx, segY, segW, 5, 2.5);
    ctx.fill();

    if (i < slideIdx) {
      ctx.fillStyle = "#faf9f6";
      drawRoundedRect(ctx, sx, segY, segW, 5, 2.5);
      ctx.fill();
    } else if (i === slideIdx) {
      ctx.fillStyle = theme.accent;
      drawRoundedRect(ctx, sx, segY, Math.max(4, segW * slideProgress), 5, 2.5);
      ctx.fill();
    }
  }

  // 3. Top Reel Masthead Row (Brand Badge + Date + Slide Counter)
  const headerTopY = 74;
  ctx.fillStyle = "#faf9f6";
  ctx.textAlign = "left";
  ctx.font = '900 32px Georgia, "Times New Roman", serif';
  ctx.fillText("FACTS", padX, headerTopY);

  // Accent live beat dot next to FACTS
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(padX + 124, headerTopY - 11, 5 + beatPulse * 2.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(250, 249, 246, 0.72)";
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.fillText("DAILY REEL", padX + 140, headerTopY - 6);

  ctx.textAlign = "right";
  ctx.fillStyle = "rgba(250, 249, 246, 0.65)";
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(todayDate.toUpperCase(), VIDEO_W - padX, headerTopY - 6);

  // 4. Main Animated Card Layer
  ctx.save();
  ctx.globalAlpha = cardAlpha;
  ctx.translate(VIDEO_W / 2, VIDEO_H / 2 + cardSlideY);
  ctx.scale(cardScale, cardScale);
  ctx.translate(-VIDEO_W / 2, -VIDEO_H / 2);

  if (slide.kind === "intro") {
    const cardX = 44;
    const cardY = 200;
    const cardW = VIDEO_W - 88;
    const cardH = 810;

    // Accent offset drop shadow
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, cardX + 12, cardY + 12, cardW, cardH, 20);
    ctx.fill();

    // Crisp editorial paper card (daily tinted card surface)
    ctx.fillStyle = theme.cardBg;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 3;
    ctx.stroke();

    const cx = VIDEO_W / 2;
    ctx.textAlign = "center";

    // Kicker pill
    ctx.fillStyle = theme.darkCard;
    drawRoundedRect(ctx, cx - 165, cardY + 76, 330, 42, 21);
    ctx.fill();
    ctx.fillStyle = "#faf9f6";
    ctx.font = 'bold 17px "Courier New", monospace';
    ctx.fillText("DAILY NEWS REEL  \u00B7  5W1H", cx, cardY + 103);

    // Big kinetic FACTS title
    const pulseScale = 1 + beatPulse * 0.025;
    ctx.save();
    ctx.translate(cx, cardY + 258);
    ctx.scale(pulseScale, pulseScale);
    ctx.fillStyle = "#111113";
    ctx.font = '900 116px Georgia, "Times New Roman", serif';
    ctx.fillText("FACTS", 0, 0);
    ctx.restore();

    // Accent rule
    ctx.fillStyle = theme.accent;
    ctx.fillRect(cx - 64, cardY + 292, 128, 6);

    // Prominent Category Callout Box right at the start of the reel
    const catBoxX = cardX + 40;
    const catBoxY = cardY + 340;
    const catBoxW = cardW - 80;
    const catBoxH = 210;

    ctx.fillStyle = theme.darkCard;
    drawRoundedRect(ctx, catBoxX, catBoxY, catBoxW, catBoxH, 16);
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3;
    ctx.stroke();

    // Category Eyebrow
    const sectionPrefix = slide.sectionNum ? `CATEGORY  \u00B7  ${slide.sectionNum}` : "TODAY'S CATEGORY";
    ctx.fillStyle = theme.soft;
    ctx.font = 'bold 17px "Courier New", monospace';
    ctx.fillText(sectionPrefix, cx, catBoxY + 48);

    // Auto-fitted Category Name (e.g., "Science & Technology")
    const categoryText = (slide.categoryName || slide.sectionLabel || "Featured Report").toUpperCase();
    const fittedCat = fitTextBlock(ctx, categoryText, catBoxW - 48, 120, [40, 35, 30, 26, 22], "900", 1.2);
    const catTotalH = fittedCat.lines.length * fittedCat.lineHeight;
    let catY = catBoxY + 68 + Math.max(0, (124 - catTotalH) / 2) + fittedCat.fontSize;
    ctx.fillStyle = "#faf9f6";
    ctx.font = `900 ${fittedCat.fontSize}px Georgia, "Times New Roman", serif`;
    fittedCat.lines.forEach((line) => {
      ctx.fillText(line, cx, catY);
      catY += fittedCat.lineHeight;
    });

    ctx.fillStyle = "#4b5563";
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillText("WHO \u00B7 WHAT \u00B7 WHERE \u00B7 WHEN \u00B7 WHY \u00B7 HOW", cx, cardY + 622);

    ctx.fillStyle = "#6b7280";
    ctx.font = 'bold 17px "Courier New", monospace';
    ctx.fillText(todayDate.toUpperCase(), cx, cardY + 706);
  } else if (slide.kind === "outro") {
    const cardX = 44;
    const cardY = 230;
    const cardW = VIDEO_W - 88;
    const cardH = 740;
    const cx = VIDEO_W / 2;

    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, cardX + 12, cardY + 12, cardW, cardH, 20);
    ctx.fill();

    ctx.fillStyle = theme.darkCard;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = theme.soft;
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.fillText("THAT'S YOUR DAILY BRIEF", cx, cardY + 195);

    ctx.fillStyle = "#faf9f6";
    ctx.font = '900 108px Georgia, "Times New Roman", serif';
    ctx.fillText("FACTS", cx, cardY + 340);

    ctx.fillStyle = theme.accent;
    ctx.fillRect(cx - 58, cardY + 375, 116, 6);

    ctx.fillStyle = "#e5e7eb";
    ctx.font = 'italic 30px Georgia, "Times New Roman", serif';
    ctx.fillText("Fast facts. Zero noise.", cx, cardY + 455);

    ctx.fillStyle = "#9ca3af";
    ctx.font = 'bold 16px "Courier New", monospace';
    ctx.fillText(todayDate.toUpperCase(), cx, cardY + 560);
  } else {
    // Story Title Card OR 5W1H Card (Crisp Instagram Editorial Card)
    const storyNum = (slide.storyIndex ?? 0) + 1;
    const cardX = 40;
    const cardY = 175;
    const cardW = VIDEO_W - 80;
    const cardH = 895;
    const innerPad = 42;
    const innerW = cardW - innerPad * 2;

    // Floating Story Tag Above Card
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, cardX, 118, 206, 38, 19);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.textAlign = "center";
    ctx.font = 'bold 15px "Courier New", monospace';
    ctx.fillText(
      totalStories <= 1 ? "FEATURED BRIEF" : `STORY 0${storyNum} / 0${totalStories}`,
      cardX + 103,
      143
    );

    ctx.textAlign = "right";
    ctx.fillStyle = "#faf9f6";
    ctx.font = 'bold 15px "Courier New", monospace';
    const categoryBadge = `${slide.sectionNum || ""}  \u00B7  ${(
      slide.categoryName ||
      slide.sectionLabel ||
      ""
    ).toUpperCase()}`;
    ctx.fillText(truncateCanvasLine(ctx, categoryBadge, cardW - 222), cardX + cardW, 143);

    // Colored editorial shadow
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, cardX + 10, cardY + 10, cardW, cardH, 22);
    ctx.fill();

    // Main Crisp Paper Card (daily tinted card surface)
    ctx.fillStyle = theme.cardBg;
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
    ctx.fill();
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 3;
    ctx.stroke();

    // Accent top bar inside card
    ctx.save();
    drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
    ctx.clip();
    ctx.fillStyle = theme.accent;
    ctx.fillRect(cardX, cardY, cardW, 12);
    ctx.restore();

    // Card Header Row
    const headerY = cardY + 68;
    ctx.textAlign = "left";
    if (slide.kind === "story-title") {
      ctx.fillStyle = theme.accent;
      ctx.font = 'bold 24px "Courier New", monospace';
      ctx.fillText(`HEADLINE BRIEF`, cardX + innerPad, headerY);
    } else {
      // Bold colored Inquiry Pill
      ctx.fillStyle = theme.accent;
      drawRoundedRect(ctx, cardX + innerPad, headerY - 30, 126, 40, 8);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "center";
      ctx.font = 'bold 24px "Courier New", monospace';
      ctx.fillText(slide.inquiryLabel || "", cardX + innerPad + 63, headerY - 2);

      ctx.textAlign = "left";
      ctx.fillStyle = "#4b5563";
      ctx.font = 'bold 16px "Courier New", monospace';
      ctx.fillText(
        (slide.inquirySubtitle || "").toUpperCase(),
        cardX + innerPad + 142,
        headerY - 4
      );
    }

    ctx.textAlign = "right";
    ctx.fillStyle = "#6b7280";
    ctx.font = 'bold 17px "Courier New", monospace';
    const stepText =
      slide.kind === "story-title" ? "REPORT" : `0${slide.subStepIndex ?? 1} / 06`;
    ctx.fillText(stepText, cardX + cardW - innerPad, headerY - 4);

    // Header divider
    ctx.strokeStyle = "#e5e2da";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cardX + innerPad, cardY + 96);
    ctx.lineTo(cardX + cardW - innerPad, cardY + 96);
    ctx.stroke();

    // Context Line inside card
    ctx.textAlign = "left";
    if (slide.kind === "story-title") {
      ctx.fillStyle = "#4b5563";
      ctx.font = 'bold 17px "Courier New", monospace';
      const meta = `${(slide.publisher || "VERIFIED WIRE").toUpperCase()}  \u00B7  ${(
        slide.dateFormatted || ""
      ).toUpperCase()}`;
      ctx.fillText(truncateCanvasLine(ctx, meta, innerW), cardX + innerPad, cardY + 140);
    } else {
      ctx.fillStyle = "#6b7280";
      ctx.font = 'italic 19px Georgia, "Times New Roman", serif';
      ctx.fillText(
        truncateCanvasLine(ctx, slide.headline || "", innerW),
        cardX + innerPad,
        cardY + 140
      );
    }

    // Staggered Kinetic Line Reveal for Main Editorial Text
    const bodyTop = cardY + 174;
    const bodyBottom = cardY + cardH - 102;
    const bodyMaxH = bodyBottom - bodyTop;
    const mainText = slide.kind === "story-title" ? slide.headline || "" : slide.inquiryValue || "";
    const fontLadder =
      slide.kind === "story-title"
        ? [56, 48, 42, 36, 32, 28, 24]
        : [48, 42, 38, 34, 30, 27, 24, 21];

    const fitted = fitTextBlock(ctx, mainText, innerW, bodyMaxH, fontLadder, "bold", 1.32);
    const totalTextH = fitted.lines.length * fitted.lineHeight;
    let textY = bodyTop + Math.max(0, (bodyMaxH - totalTextH) / 2) + fitted.fontSize;

    ctx.textAlign = "left";
    ctx.font = `bold ${fitted.fontSize}px Georgia, "Times New Roman", serif`;

    fitted.lines.forEach((line, lineIdx) => {
      const lineDelay = 0.04 + lineIdx * 0.045;
      const lineProg = Math.min(1, Math.max(0, (localT - lineDelay) / 0.22));
      const lineEase = 1 - Math.pow(1 - lineProg, 3);
      const dy = (1 - lineEase) * 16;

      ctx.save();
      ctx.globalAlpha = cardAlpha * (0.15 + 0.85 * lineEase);
      ctx.fillStyle = "#111113";
      ctx.fillText(line, cardX + innerPad, textY + dy);
      ctx.restore();

      textY += fitted.lineHeight;
    });

    // Card Footer Divider + Step Dots
    const footerRuleY = cardY + cardH - 74;
    ctx.strokeStyle = "#e5e2da";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + innerPad, footerRuleY);
    ctx.lineTo(cardX + cardW - innerPad, footerRuleY);
    ctx.stroke();

    ctx.fillStyle = "#6b7280";
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.textAlign = "left";
    ctx.fillText(
      slide.kind === "story-title" ? "NEXT \u2192 WHO · WHAT · WHERE · WHEN · WHY · HOW" : `${(slide.sectionLabel || "").toUpperCase()} · 5W1H`,
      cardX + innerPad,
      cardY + cardH - 34
    );

    // 7 Step Progress Pills on right
    const activeStep = slide.subStepIndex ?? 0;
    let barX = cardX + cardW - innerPad;
    for (let i = 6; i >= 0; i--) {
      const w = i === activeStep ? 30 : 10;
      barX -= w;
      ctx.fillStyle = i === activeStep ? theme.accent : "#d1d5db";
      drawRoundedRect(ctx, barX, cardY + cardH - 44, w, 8, 4);
      ctx.fill();
      barX -= 7;
    }
  }

  ctx.restore();

  // 5. Instagram Reel Bottom Overlay: Animated Audio Equalizer + Scrolling News Ticker
  const audioBarY = VIDEO_H - 134;
  ctx.fillStyle = "rgba(255, 255, 255, 0.11)";
  drawRoundedRect(ctx, padX, audioBarY, 315, 42, 21);
  ctx.fill();

  // 5 dancing equalizer bars synced to today's track BPM
  for (let b = 0; b < 5; b++) {
    const wave = Math.abs(Math.sin(clampedT * 8.5 + b * 1.15));
    const h = 6 + (wave * 10 + beatPulse * 10);
    const bx = padX + 18 + b * 7;
    ctx.fillStyle = theme.accent;
    drawRoundedRect(ctx, bx, audioBarY + 21 - h / 2, 4, h, 2);
    ctx.fill();
  }

  ctx.textAlign = "left";
  ctx.fillStyle = "#faf9f6";
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(
    truncateCanvasLine(ctx, `Original Audio \u00B7 ${track.name}`, 236),
    padX + 64,
    audioBarY + 26
  );

  // Slide counter pill on bottom right
  ctx.fillStyle = "rgba(255, 255, 255, 0.11)";
  drawRoundedRect(ctx, VIDEO_W - padX - 108, audioBarY, 108, 42, 21);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.fillStyle = "#faf9f6";
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillText(
    `${String(slideIdx + 1).padStart(2, "0")} / ${String(slides.length).padStart(2, "0")}`,
    VIDEO_W - padX - 54,
    audioBarY + 26
  );

  // Kinetic Scrolling Bottom Ticker Tape
  const tickerY = VIDEO_H - 64;
  ctx.fillStyle = "rgba(255, 255, 255, 0.08)";
  ctx.fillRect(0, tickerY, VIDEO_W, 38);
  ctx.fillStyle = theme.accent;
  ctx.fillRect(0, tickerY, VIDEO_W, 2);

  const tickerCategory = (slide.categoryName || slide.sectionLabel || "FEATURED STORY").toUpperCase();
  const tickerText = `  FACTS DAILY REEL  \u2022  CATEGORY: ${tickerCategory}  \u2022  5W1H EXPRESS BRIEFING  \u2022  ${todayDate.toUpperCase()}  \u2022  `;
  ctx.save();
  ctx.font = 'bold 15px "Courier New", monospace';
  ctx.fillStyle = "rgba(250, 249, 246, 0.82)";
  ctx.textAlign = "left";
  const textWidth = ctx.measureText(tickerText).width;
  const scrollOffset = (clampedT * 95) % Math.max(1, textWidth);
  for (let x = -scrollOffset; x < VIDEO_W + textWidth; x += textWidth) {
    ctx.fillText(tickerText, x, tickerY + 24);
  }
  ctx.restore();

  return slideIdx;
}

function selectSupportedVideoMime(): { mimeType: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates: { mimeType: string; ext: "mp4" | "webm" }[] = [
    { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", ext: "mp4" },
    { mimeType: "video/mp4;codecs=avc1,mp4a.40.2", ext: "mp4" },
    { mimeType: "video/mp4", ext: "mp4" },
    // Prioritize hardware-accelerated VP8 over heavy software VP9 on mobile Android devices
    { mimeType: "video/webm;codecs=vp8,opus", ext: "webm" },
    { mimeType: "video/webm;codecs=vp9,opus", ext: "webm" },
    { mimeType: "video/webm", ext: "webm" },
  ];
  for (const c of candidates) {
    if (typeof MediaRecorder.isTypeSupported === "function" && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: "", ext: "webm" };
}

function triggerDownloadFromUrl(url: string, filename: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  triggerDownloadFromUrl(url, filename);
  // Give mobile browsers plenty of time to hand the blob off to the OS download manager
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function buildDailySummaryPlainText(todayDate: string, stories: DailySummaryStory[]): string {
  const divider = "============================================================";
  const lines: string[] = [
    "FACTS — DAILY SUMMARY REEL (1 FEATURED BRIEF)",
    `Edition: ${todayDate}`,
    divider,
    "",
  ];
  stories.forEach((story) => {
    lines.push(`CATEGORY: ${story.topicKey} (${story.sectionNum})`);
    lines.push(`HEADLINE: ${story.event.title}`);
    lines.push(`Date: ${story.dateFormatted} | Source: ${story.event.publisher || "Verified Wire"}`);
    lines.push(`WHO: ${story.event.fiveWs.who || ""}`);
    lines.push(`WHAT: ${story.event.fiveWs.what || ""}`);
    lines.push(`WHERE: ${story.event.fiveWs.where || ""}`);
    lines.push(`WHEN: ${story.whenFormatted || ""}`);
    lines.push(`WHY: ${story.event.fiveWs.why || ""}`);
    lines.push(`HOW: ${story.event.fiveWs.how || ""}`);
    lines.push(`Link: ${story.directUrl}`);
    lines.push("");
  });
  return lines.join("\n");
}

export const DailySummaryVideoModal: React.FC<DailySummaryVideoModalProps> = ({
  todayDate,
  stories,
  onShuffle,
}) => {
  const [open, setOpen] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [exportedVideo, setExportedVideo] = useState<{
    blob: Blob;
    url: string;
    filename: string;
    ext: "mp4" | "webm";
  } | null>(null);
  const [savedTxt, setSavedTxt] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const currentTimeRef = useRef<number>(0);
  const lastSlideIdxRef = useRef<number>(-1);
  const exportCancelRef = useRef<boolean>(false);
  const activeRecorderRef = useRef<MediaRecorder | null>(null);
  const previewAudioCtxRef = useRef<AudioContext | null>(null);
  const previewMusicRef = useRef<ReelMusicEngine | null>(null);
  const exportAudioCtxRef = useRef<AudioContext | null>(null);
  const exportMusicRef = useRef<ReelMusicEngine | null>(null);
  const rafRef = useRef<number | null>(null);

  // Automatically rotate color scheme & catchy background music each calendar day
  const dailyDayIndex = useMemo(() => getLocalDayIndex(), [todayDate]);
  const dailyTheme = useMemo(() => getDailyReelTheme(dailyDayIndex), [dailyDayIndex]);
  const dailyTrack = useMemo(() => getDailyReelTrack(dailyDayIndex), [dailyDayIndex]);

  const { slides, totalDurationSec } = useMemo(
    () => buildSlides(stories, dailyTrack.beatSec),
    [stories, dailyTrack.beatSec]
  );

  const stopPreviewMusic = useCallback(() => {
    try {
      previewMusicRef.current?.stop();
    } catch {
      // ignore
    }
    previewMusicRef.current = null;
    try {
      if (previewAudioCtxRef.current && previewAudioCtxRef.current.state === "running") {
        void previewAudioCtxRef.current.suspend();
      }
    } catch {
      // ignore
    }
  }, []);

  const ensurePreviewMusicRunning = useCallback(
    (mutedState: boolean) => {
      if (typeof window === "undefined") return;
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtxCtor) return;

        if (!previewAudioCtxRef.current || previewAudioCtxRef.current.state === "closed") {
          previewAudioCtxRef.current = new AudioCtxCtor();
        }
        const ctx = previewAudioCtxRef.current;
        if (ctx.state === "suspended") {
          void ctx.resume();
        }
        if (!previewMusicRef.current) {
          previewMusicRef.current = new ReelMusicEngine(ctx, ctx.destination, mutedState, dailyTrack);
        } else {
          previewMusicRef.current.setMuted(mutedState);
        }
        const stepOffset = Math.floor((currentTimeRef.current / dailyTrack.beatSec) * 4);
        previewMusicRef.current.start(stepOffset);
      } catch {
        // ignore audio init errors
      }
    },
    [dailyTrack]
  );

  // Reset playback and clean up previous exported blob URL whenever stories change or modal closes
  const storiesSig = stories.map((s) => `${s.topicKey}:${s.event.id}`).join("|");
  useEffect(() => {
    currentTimeRef.current = 0;
    lastSlideIdxRef.current = -1;
    setCurrentTime(0);
    setExportStatus(null);
    setExportedVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });
  }, [storiesSig, open]);

  // Stop export safely on cancel/unmount/close
  const cancelActiveExport = useCallback(() => {
    exportCancelRef.current = true;
    try {
      exportMusicRef.current?.stop();
    } catch {
      // ignore
    }
    exportMusicRef.current = null;
    try {
      if (activeRecorderRef.current && activeRecorderRef.current.state !== "inactive") {
        activeRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    activeRecorderRef.current = null;
    try {
      if (exportAudioCtxRef.current) {
        void exportAudioCtxRef.current.close();
      }
    } catch {
      // ignore
    }
    exportAudioCtxRef.current = null;
    setIsExporting(false);
    setExportProgress(0);
  }, []);

  // Sync preview music with open / isPlaying / isExporting / isMuted
  useEffect(() => {
    if (!open || !isPlaying || isExporting) {
      stopPreviewMusic();
      return;
    }
    ensurePreviewMusicRunning(isMuted);
    return () => {
      stopPreviewMusic();
    };
  }, [open, isPlaying, isExporting, isMuted, ensurePreviewMusicRunning, stopPreviewMusic]);

  // Update mute immediately without restarting loop
  useEffect(() => {
    previewMusicRef.current?.setMuted(isMuted);
  }, [isMuted]);

  // Pause & mute automatically if the user exits/backgrounds the app
  useEffect(() => {
    if (!open || typeof window === "undefined" || typeof document === "undefined") return;
    const handleBg = () => {
      setIsPlaying(false);
      stopPreviewMusic();
    };
    const handleVis = () => {
      if (document.hidden || document.visibilityState !== "visible") {
        handleBg();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        cancelActiveExport();
        stopPreviewMusic();
        setOpen(false);
      }
    };
    document.addEventListener("visibilitychange", handleVis);
    window.addEventListener("pagehide", handleBg);
    window.addEventListener("blur", handleBg);
    document.addEventListener("freeze", handleBg);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("visibilitychange", handleVis);
      window.removeEventListener("pagehide", handleBg);
      window.removeEventListener("blur", handleBg);
      document.removeEventListener("freeze", handleBg);
      window.removeEventListener("keydown", handleKey);
    };
  }, [open, cancelActiveExport, stopPreviewMusic]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      cancelActiveExport();
      stopPreviewMusic();
      try {
        if (previewAudioCtxRef.current && previewAudioCtxRef.current.state !== "closed") {
          void previewAudioCtxRef.current.close();
        }
      } catch {
        // ignore
      }
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [cancelActiveExport, stopPreviewMusic]);

  // Live 30fps Instagram Reel Playback Loop
  useEffect(() => {
    if (!open || isExporting) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const initialSlide = drawReelFrame(
      ctx,
      currentTimeRef.current,
      slides,
      totalDurationSec,
      todayDate,
      stories.length,
      dailyTheme,
      dailyTrack
    );
    if (lastSlideIdxRef.current === -1) {
      lastSlideIdxRef.current = initialSlide;
    }

    if (!isPlaying) return;

    let lastTs = performance.now();
    let uiSyncAccum = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      let nextT = currentTimeRef.current + dt;
      if (nextT >= totalDurationSec) {
        nextT = 0; // Loop smoothly like an Instagram Reel
      }
      currentTimeRef.current = nextT;

      const slideIdx = drawReelFrame(
        ctx,
        nextT,
        slides,
        totalDurationSec,
        todayDate,
        stories.length,
        dailyTheme,
        dailyTrack
      );
      if (slideIdx !== lastSlideIdxRef.current) {
        lastSlideIdxRef.current = slideIdx;
        if (!isMuted) {
          previewMusicRef.current?.triggerTransitionWhoosh();
        }
      }

      uiSyncAccum += dt;
      if (uiSyncAccum >= 0.1) {
        uiSyncAccum = 0;
        setCurrentTime(nextT);
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [open, isPlaying, isMuted, isExporting, slides, totalDurationSec, todayDate, stories.length, dailyTheme, dailyTrack]);

  const jumpToSlideOffset = (delta: number) => {
    if (slides.length === 0) return;
    const curIdx = Math.max(
      0,
      slides.findIndex((s) => currentTimeRef.current >= s.startSec && currentTimeRef.current < s.endSec)
    );
    const nextIdx = (curIdx + delta + slides.length) % slides.length;
    const targetSec = slides[nextIdx].startSec;
    currentTimeRef.current = targetSec;
    lastSlideIdxRef.current = nextIdx;
    setCurrentTime(targetSec);
    if (!isMuted) {
      previewMusicRef.current?.triggerTransitionWhoosh();
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      if (ctx) {
        drawReelFrame(ctx, targetSec, slides, totalDurationSec, todayDate, stories.length, dailyTheme, dailyTrack);
      }
    }
  };

  const handleScrub = (nextSec: number) => {
    currentTimeRef.current = nextSec;
    setCurrentTime(nextSec);
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext("2d");
      if (ctx) {
        const sIdx = drawReelFrame(
          ctx,
          nextSec,
          slides,
          totalDurationSec,
          todayDate,
          stories.length,
          dailyTheme,
          dailyTrack
        );
        lastSlideIdxRef.current = sIdx;
      }
    }
  };

  const handleSaveOrShareExported = async () => {
    if (!exportedVideo) return;
    try {
      const file = new File([exportedVideo.blob], exportedVideo.filename, {
        type: exportedVideo.blob.type || `video/${exportedVideo.ext}`,
      });
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
        share?: (data: { files?: File[]; title?: string }) => Promise<void>;
      };
      if (typeof nav.share === "function" && typeof nav.canShare === "function" && nav.canShare({ files: [file] })) {
        await nav.share({
          files: [file],
          title: "FACTS Daily Reel",
        });
        return;
      }
    } catch (err) {
      // If user dismissed native share sheet, don't force a duplicate download
      if (err instanceof Error && err.name === "AbortError") {
        return;
      }
    }
    triggerDownloadFromUrl(exportedVideo.url, exportedVideo.filename);
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isExporting) return;

    const mimeChoice = selectSupportedVideoMime();
    if (!mimeChoice || typeof canvas.captureStream !== "function") {
      setExportStatus("Video export isn't supported in this browser — use TXT export below.");
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    stopPreviewMusic();
    exportCancelRef.current = false;
    setIsPlaying(false);
    setIsExporting(true);
    setExportProgress(0);
    setExportStatus("Recording full 9:16 Reel with music...");
    setExportedVideo((prev) => {
      if (prev) URL.revokeObjectURL(prev.url);
      return null;
    });

    // Keep mobile screen awake during the ~19s real-time recording if supported
    let wakeLock: { release: () => Promise<void> } | null = null;
    try {
      const navWithWakeLock = navigator as Navigator & {
        wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
      };
      if (navWithWakeLock.wakeLock) {
        wakeLock = await navWithWakeLock.wakeLock.request("screen");
      }
    } catch {
      wakeLock = null;
    }

    try {
      const videoStream = canvas.captureStream(FPS);
      const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

      // Bake the catchy 118 BPM background music + whoosh transitions directly into the exported video!
      let audioCtx: AudioContext | null = null;
      let musicEngine: ReelMusicEngine | null = null;
      try {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          audioCtx = new AudioCtxCtor();
          exportAudioCtxRef.current = audioCtx;
          if (audioCtx.state === "suspended") {
            await audioCtx.resume();
          }
          const audioDest = audioCtx.createMediaStreamDestination();
          musicEngine = new ReelMusicEngine(audioCtx, audioDest, false, dailyTrack);
          exportMusicRef.current = musicEngine;
          tracks.push(...audioDest.stream.getAudioTracks());
        }
      } catch {
        audioCtx = null;
        musicEngine = null;
      }

      const combinedStream = new MediaStream(tracks);
      const recorderOptions: MediaRecorderOptions = mimeChoice.mimeType
        ? { mimeType: mimeChoice.mimeType, videoBitsPerSecond: 2_200_000 }
        : { videoBitsPerSecond: 2_200_000 };

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(combinedStream, recorderOptions);
      } catch {
        recorder = new MediaRecorder(combinedStream);
      }
      activeRecorderRef.current = recorder;

      const chunks: BlobPart[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      const recordingDone = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
        recorder.onerror = () => resolve();
      });

      let prevSlide = drawReelFrame(
        ctx,
        0,
        slides,
        totalDurationSec,
        todayDate,
        stories.length,
        dailyTheme,
        dailyTrack
      );
      currentTimeRef.current = 0;

      // IMPORTANT FOR MOBILE PHONES:
      // Call recorder.start() WITHOUT a small timeslice (e.g. 250ms) so mobile iOS/Android
      // muxers write ONE complete, valid MP4/WebM container with the full duration header
      // instead of fragmented chunks that mobile players cut off after ~2-4 seconds.
      recorder.start();
      musicEngine?.start(0);

      const startPerf = performance.now();
      let lastDrawPerf = 0;
      let lastUiPerf = 0;
      let lastPct = -1;
      const frameIntervalMs = 1000 / FPS;

      await new Promise<void>((resolve) => {
        const step = (now: number) => {
          if (exportCancelRef.current || recorder.state === "inactive") {
            resolve();
            return;
          }

          const elapsed = (now - startPerf) / 1000;
          const clamped = Math.min(elapsed, totalDurationSec);

          // Pace canvas draws to 30 FPS (prevents 60/120Hz mobile displays from starving the encoder)
          if (now - lastDrawPerf >= frameIntervalMs - 2 || elapsed >= totalDurationSec) {
            lastDrawPerf = now;
            const sIdx = drawReelFrame(
              ctx,
              clamped,
              slides,
              totalDurationSec,
              todayDate,
              stories.length,
              dailyTheme,
              dailyTrack
            );
            if (sIdx !== prevSlide) {
              prevSlide = sIdx;
              musicEngine?.triggerTransitionWhoosh();
            }
            currentTimeRef.current = clamped;
          }

          // Throttle React progress updates to 4x/sec so React re-renders never stall mobile video encoding
          if (now - lastUiPerf >= 250 || elapsed >= totalDurationSec) {
            lastUiPerf = now;
            const pct = Math.min(99, Math.round((clamped / totalDurationSec) * 100));
            if (pct !== lastPct) {
              lastPct = pct;
              setExportProgress(pct);
            }
          }

          if (elapsed >= totalDurationSec) {
            resolve();
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });

      // Brief 250ms tail buffer so the hardware encoder flushes final video & audio frames cleanly
      if (!exportCancelRef.current && recorder.state === "recording") {
        await new Promise((r) => window.setTimeout(r, 250));
      }

      musicEngine?.stop();
      exportMusicRef.current = null;

      if (recorder.state !== "inactive") {
        recorder.stop();
      }
      await recordingDone;

      if (audioCtx) {
        void audioCtx.close();
        exportAudioCtxRef.current = null;
      }
      tracks.forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      activeRecorderRef.current = null;

      if (!exportCancelRef.current && chunks.length > 0) {
        const actualMime = recorder.mimeType || mimeChoice.mimeType || `video/${mimeChoice.ext}`;
        const actualExt: "mp4" | "webm" = actualMime.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(chunks, { type: actualMime });
        const url = URL.createObjectURL(blob);
        const filename = `facts-daily-reel-${getIsoDateSlug()}.${actualExt}`;

        setCurrentTime(totalDurationSec);
        setExportedVideo({ blob, url, filename, ext: actualExt });
        setExportProgress(100);
        setExportStatus(
          `Full ${Math.round(totalDurationSec)}s .${actualExt.toUpperCase()} Reel ready — downloading now (or tap Save/Share below).`
        );

        // Trigger automatic download while keeping the blob URL alive for mobile download managers
        triggerDownloadFromUrl(url, filename);
      } else {
        setExportStatus(null);
      }
    } catch {
      setExportStatus("Video export failed on this browser — try TXT export.");
    } finally {
      if (wakeLock) {
        try {
          await wakeLock.release();
        } catch {
          // ignore
        }
      }
      setIsExporting(false);
    }
  };

  const handleDownloadTxt = () => {
    const text = buildDailySummaryPlainText(todayDate, stories);
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    triggerDownload(blob, `facts-daily-reel-${getIsoDateSlug()}.txt`);
    setSavedTxt(true);
    window.setTimeout(() => setSavedTxt(false), 2000);
  };

  if (stories.length === 0) return null;

  return (
    <>
      {/* Small, Clean Icon Button on Main Page */}
      <button
        type="button"
        onClick={() => {
          setIsPlaying(true);
          setOpen(true);
          ensurePreviewMusicRunning(isMuted);
        }}
        title="Watch & Export Daily Summary Reel (1 random 5W1H brief with music)"
        aria-label="Open Daily Summary Reel"
        className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white border border-[#1a1a1a] hover:bg-[#1a1a1a] hover:text-[#faf9f6] text-[#1a1a1a] font-mono text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 shadow-[2px_2px_0px_#1a1a1a]"
      >
        <Film className="w-3.5 h-3.5 shrink-0 text-[#9e2a2b]" />
        <span>DAILY REEL</span>
      </button>

      {/* Pop-Up Instagram-Style Reel Modal */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Daily Summary Reel"
            onClick={() => {
              if (!isExporting) {
                stopPreviewMusic();
                setOpen(false);
              }
            }}
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[390px] max-h-[94dvh] bg-[#141416] text-[#faf9f6] border-2 border-[#faf9f6]/20 shadow-[0_20px_50px_rgba(0,0,0,0.6)] flex flex-col overflow-hidden"
            >
              {/* Modal Top Bar */}
              <div className="shrink-0 flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/10 bg-[#18181b]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Film className={`w-3.5 h-3.5 ${dailyTheme.accentTextClass} shrink-0`} />
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#faf9f6] truncate">
                    DAILY REEL
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[9px] text-white/60 uppercase truncate">
                    <Music className="w-2.5 h-2.5 shrink-0" /> {dailyTrack.name} · {dailyTrack.bpm} BPM
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => {
                      onShuffle();
                      setIsPlaying(true);
                    }}
                    title="Pick a new random article"
                    className="inline-flex items-center gap-1 px-2 py-1 border border-white/20 hover:border-white/60 bg-white/5 font-mono text-[10px] font-bold uppercase text-white/90 hover:text-white transition-colors cursor-pointer disabled:opacity-40"
                  >
                    <Shuffle className="w-3 h-3 shrink-0" />
                    <span>NEW STORY</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      cancelActiveExport();
                      stopPreviewMusic();
                      setOpen(false);
                    }}
                    aria-label="Close daily reel"
                    className="p-1 text-white/60 hover:text-white transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* 9:16 Instagram Reel Canvas Stage */}
              <div className="flex-1 min-h-0 flex items-center justify-center bg-[#09090b] p-2.5 sm:p-3 overflow-hidden">
                <div className="relative h-full max-h-[58dvh] aspect-[9/16] bg-[#111113] border border-white/15 shadow-2xl overflow-hidden">
                  <canvas
                    ref={canvasRef}
                    width={VIDEO_W}
                    height={VIDEO_H}
                    onClick={() => {
                      if (!isExporting) {
                        setIsPlaying((p) => {
                          const next = !p;
                          if (next) ensurePreviewMusicRunning(isMuted);
                          return next;
                        });
                      }
                    }}
                    className="w-full h-full block cursor-pointer"
                  />

                  {/* Subtle center Play badge when paused */}
                  {!isPlaying && !isExporting && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(true);
                        ensurePreviewMusicRunning(isMuted);
                      }}
                      aria-label="Resume reel"
                      className="absolute inset-0 flex items-center justify-center bg-black/25 cursor-pointer"
                    >
                      <span className="w-12 h-12 rounded-full bg-black/70 border border-white/30 flex items-center justify-center text-white">
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      </span>
                    </button>
                  )}

                  {isExporting && (
                    <div className="absolute inset-x-3 bottom-3 bg-black/90 text-[#faf9f6] px-3 py-2 border border-white/20 space-y-1.5">
                      <div className="flex items-center justify-between font-mono text-[10px] font-bold uppercase tracking-wider">
                        <span>EXPORTING REEL...</span>
                        <span className="tabular-nums">{exportProgress}%</span>
                      </div>
                      <div className="h-1.5 w-full bg-white/20 overflow-hidden">
                        <div
                          className={`h-full ${dailyTheme.accentBgClass} transition-all duration-150`}
                          style={{ width: `${exportProgress}%` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Scrubber & Playback Controls */}
              <div className="shrink-0 px-3.5 pt-2.5 pb-2 border-t border-white/10 bg-[#18181b] space-y-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[10px] font-bold text-white/75 tabular-nums w-8 shrink-0">
                    {formatTime(currentTime)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, totalDurationSec)}
                    step={0.1}
                    disabled={isExporting}
                    value={Math.min(currentTime, totalDurationSec)}
                    onChange={(e) => handleScrub(parseFloat(e.target.value))}
                    aria-label="Reel timeline"
                    className={`flex-1 ${dailyTheme.sliderAccentClass} h-1.5 cursor-pointer disabled:opacity-40`}
                  />
                  <span className="font-mono text-[10px] font-bold text-white/50 tabular-nums w-8 text-right shrink-0">
                    {formatTime(totalDurationSec)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => jumpToSlideOffset(-1)}
                      aria-label="Previous slide"
                      className="p-2 border border-white/20 bg-white/5 hover:bg-white/10 text-white cursor-pointer disabled:opacity-40"
                    >
                      <SkipBack className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => {
                        setIsPlaying((p) => {
                          const next = !p;
                          if (next) ensurePreviewMusicRunning(isMuted);
                          return next;
                        });
                      }}
                      aria-label={isPlaying ? "Pause reel" : "Play reel"}
                      className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#faf9f6] text-[#111113] hover:bg-white font-mono text-[10px] font-bold uppercase tracking-wider cursor-pointer disabled:opacity-40"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? "PAUSE" : "PLAY"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={() => jumpToSlideOffset(1)}
                      aria-label="Next slide"
                      className="p-2 border border-white/20 bg-white/5 hover:bg-white/10 text-white cursor-pointer disabled:opacity-40"
                    >
                      <SkipForward className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={() => {
                      const nextMuted = !isMuted;
                      setIsMuted(nextMuted);
                      if (!nextMuted && isPlaying) {
                        ensurePreviewMusicRunning(false);
                      }
                    }}
                    aria-label={isMuted ? "Unmute background music" : "Mute background music"}
                    className="inline-flex items-center gap-1.5 px-2.5 py-2 border border-white/20 hover:border-white/50 bg-white/5 text-white/90 font-mono text-[10px] font-bold uppercase cursor-pointer disabled:opacity-40"
                    title={isMuted ? "Unmute background music" : "Mute background music"}
                  >
                    {isMuted ? (
                      <VolumeX className="w-3.5 h-3.5" />
                    ) : (
                      <Volume2 className={`w-3.5 h-3.5 ${dailyTheme.accentTextClass}`} />
                    )}
                    <span>{isMuted ? "MUTED" : "MUSIC"}</span>
                  </button>
                </div>
              </div>

              {/* Export Controls Footer */}
              <div className="shrink-0 px-3.5 py-2.5 border-t border-white/10 bg-[#141416] space-y-1.5">
                <div className="flex items-center gap-2">
                  {isExporting ? (
                    <button
                      type="button"
                      onClick={cancelActiveExport}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 ${dailyTheme.accentBgClass} text-white font-mono text-[11px] font-bold uppercase tracking-wider cursor-pointer`}
                    >
                      <Square className="w-3.5 h-3.5 shrink-0" />
                      <span>CANCEL EXPORT ({exportProgress}%)</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleExportVideo}
                      className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 ${dailyTheme.accentBgClass} ${dailyTheme.accentHoverBgClass} text-white font-mono text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer active:scale-[0.98]`}
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>EXPORT REEL VIDEO</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={isExporting}
                    onClick={handleDownloadTxt}
                    title="Download plain-text version"
                    className="inline-flex items-center justify-center gap-1 px-2.5 py-2.5 bg-white/5 text-white/90 border border-white/25 hover:border-white/60 font-mono text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-40 shrink-0"
                  >
                    {savedTxt ? <Check className={`w-3.5 h-3.5 ${dailyTheme.softTextClass}`} /> : <FileText className="w-3.5 h-3.5" />}
                    <span>TXT</span>
                  </button>
                </div>

                {exportedVideo && !isExporting && (
                  <button
                    type="button"
                    onClick={handleSaveOrShareExported}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#faf9f6] hover:bg-white text-[#111113] font-mono text-[10px] font-bold uppercase tracking-wider transition-colors cursor-pointer"
                  >
                    <Share2 className={`w-3.5 h-3.5 shrink-0 ${dailyTheme.accentTextClass}`} />
                    <span>SAVE / SHARE FULL REEL (.{exportedVideo.ext.toUpperCase()})</span>
                  </button>
                )}

                {exportStatus && !isExporting && (
                  <p className={`font-mono text-[10px] text-center ${dailyTheme.softTextClass} font-bold leading-snug`}>
                    {exportStatus}
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
