import React, { useState, useEffect, useCallback, useRef } from "react";
import { motion, AnimatePresence, PanInfo } from "motion/react";
import { ChevronLeft, ChevronRight, Play, Pause, ExternalLink } from "lucide-react";
import { NewsEvent } from "../types.js";
import { AutoFitText, HEADLINE_SIZE_LADDER } from "./AutoFitText.js";
import { unlockSwipeAudio, playSwipeSound, suspendSwipeAudio } from "../utils/swipeSound.js";

export interface ReportCardItem {
  id: string;
  index: number;
  title: string;
  publisher?: string;
  dateFormatted: string;
  directUrl: string;
  event: NewsEvent;
}

interface ReportCardDeckProps {
  topicKey: string;
  reports: ReportCardItem[];
  onSelectReport: (event: NewsEvent) => void;
  mobileNineSixteen?: boolean;
}

const AUTO_SWIPE_INTERVAL_MS = 4000;
const SWIPE_DISTANCE_THRESHOLD = 45;
const SWIPE_VELOCITY_THRESHOLD = 320;

const slideVariants = {
  enter: (direction: number) => ({
    x: direction >= 0 ? 180 : -180,
    opacity: 0,
  }),
  center: {
    x: 0,
    opacity: 1,
  },
  exit: (direction: number) => ({
    x: direction >= 0 ? -180 : 180,
    opacity: 0,
  }),
};

export const ReportCardDeck: React.FC<ReportCardDeckProps> = ({
  topicKey,
  reports,
  onSelectReport,
  mobileNineSixteen = false,
}) => {
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [direction, setDirection] = useState<number>(1);
  const [autoSwipe, setAutoSwipe] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [timerResetKey, setTimerResetKey] = useState<number>(0);
  const [isPageActive, setIsPageActive] = useState<boolean>(() =>
    typeof document === "undefined" ? true : !document.hidden
  );
  const didDragRef = useRef<boolean>(false);

  // Pause auto-swipe and immediately silence audio whenever the user exits/backgrounds the app
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const handleBackground = () => {
      setIsPageActive(false);
      suspendSwipeAudio();
    };

    const handleForeground = () => {
      if (!document.hidden && document.visibilityState === "visible") {
        setIsPageActive(true);
        setTimerResetKey((k) => k + 1);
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

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handleBackground);
      window.removeEventListener("blur", handleBackground);
      document.removeEventListener("freeze", handleBackground);
      window.removeEventListener("pageshow", handleForeground);
      window.removeEventListener("focus", handleForeground);
    };
  }, []);

  const total = reports.length;

  // Reset to Report 1 whenever the user switches to a different topic section
  useEffect(() => {
    setActiveIndex(0);
    setDirection(1);
    setTimerResetKey((k) => k + 1);
  }, [topicKey]);

  const goNext = useCallback(() => {
    if (total === 0) return;
    setDirection(1);
    setActiveIndex((prev) => (prev + 1) % total);
    setTimerResetKey((k) => k + 1);
  }, [total]);

  const goPrev = useCallback(() => {
    if (total === 0) return;
    setDirection(-1);
    setActiveIndex((prev) => (prev - 1 + total) % total);
    setTimerResetKey((k) => k + 1);
  }, [total]);

  const goToIndex = useCallback(
    (nextIndex: number) => {
      if (nextIndex === activeIndex || nextIndex < 0 || nextIndex >= total) return;
      setDirection(nextIndex > activeIndex ? 1 : -1);
      setActiveIndex(nextIndex);
      setTimerResetKey((k) => k + 1);
    },
    [activeIndex, total]
  );

  useEffect(() => {
    if (!autoSwipe || isDragging || !isPageActive || total <= 1) return;
    const id = window.setInterval(() => {
      if (typeof document !== "undefined" && (document.hidden || document.visibilityState !== "visible")) {
        suspendSwipeAudio();
        return;
      }
      playSwipeSound();
      setDirection(1);
      setActiveIndex((prev) => (prev + 1) % total);
    }, AUTO_SWIPE_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [autoSwipe, isDragging, isPageActive, total, timerResetKey]);

  const handleDragStart = () => {
    setIsDragging(true);
    didDragRef.current = false;
  };

  const handleDragEnd = (_event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setIsDragging(false);
    const { offset, velocity } = info;
    if (Math.abs(offset.x) > 8) {
      didDragRef.current = true;
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 120);
    }
    if (offset.x < -SWIPE_DISTANCE_THRESHOLD || velocity.x < -SWIPE_VELOCITY_THRESHOLD) {
      goNext();
    } else if (offset.x > SWIPE_DISTANCE_THRESHOLD || velocity.x > SWIPE_VELOCITY_THRESHOLD) {
      goPrev();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      goNext();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      goPrev();
    }
  };

  if (total === 0) {
    return (
      <div
        className={
          mobileNineSixteen
            ? "flex-1 flex items-center justify-center p-6 text-center font-serif text-gray-500 italic"
            : "text-center py-12 font-serif text-gray-500 italic"
        }
      >
        No reports logged under this directory today.
      </div>
    );
  }

  const currentReport = reports[activeIndex] || reports[0];

  const handleOpenCurrent = () => {
    if (didDragRef.current) return;
    onSelectReport(currentReport.event);
  };

  /* MOBILE 9:16 FULL-VIEWPORT DECK */
  if (mobileNineSixteen) {
    return (
      <div
        tabIndex={0}
        onKeyDown={handleKeyDown}
        aria-label="Topic Reports Title Cards"
        className="flex-1 min-h-0 flex flex-col gap-2.5 focus:outline-none w-full"
      >
        {/* Compact Single-Row Top Controls: Report Tabs + Auto-Swipe Toggle */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <div
            className="grid grid-cols-5 gap-1 flex-1 min-w-0"
            role="tablist"
            aria-label="Select report card"
          >
            {reports.map((report, idx) => {
              const isActive = idx === activeIndex;
              return (
                <button
                  key={`${report.id}-${idx}`}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => goToIndex(idx)}
                  className={`h-8 font-mono text-[11px] font-bold uppercase border text-center transition-all cursor-pointer tabular-nums ${
                    isActive
                      ? "bg-[#1a1a1a] text-[#faf9f6] border-[#1a1a1a] shadow-[2px_2px_0px_#9e2a2b]"
                      : "bg-white text-gray-700 border-gray-300 hover:border-[#1a1a1a] hover:text-black"
                  }`}
                >
                  R{idx + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={autoSwipe}
            aria-label={autoSwipe ? "Turn off auto swipe" : "Turn on auto swipe"}
            onClick={() => {
              if (!autoSwipe) unlockSwipeAudio();
              setAutoSwipe((prev) => !prev);
              setTimerResetKey((k) => k + 1);
            }}
            className={`h-8 shrink-0 inline-flex items-center justify-center gap-1.5 px-2.5 border-2 border-[#1a1a1a] font-mono text-[10px] font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${
              autoSwipe
                ? "bg-[#9e2a2b] text-[#faf9f6] border-[#1a1a1a] shadow-[2px_2px_0px_#1a1a1a]"
                : "bg-white text-[#1a1a1a] hover:bg-[#f4f2ec] shadow-[2px_2px_0px_#1a1a1a]"
            }`}
          >
            {autoSwipe ? <Pause className="w-3 h-3 shrink-0" /> : <Play className="w-3 h-3 shrink-0" />}
            <span>AUTO: {autoSwipe ? "ON" : "OFF"}</span>
          </button>
        </div>

        {/* Full-Height Consistent 9:16 Swipeable Title Card Stage */}
        <div className="flex-1 min-h-0 relative overflow-hidden bg-white border-2 border-[#1a1a1a] shadow-[4px_4px_0px_#1a1a1a] select-none touch-none w-full flex flex-col">
          <div className="flex-1 min-h-0 flex items-stretch relative overflow-hidden">
            <AnimatePresence initial={false} custom={direction} mode="wait">
              <motion.article
                key={`${topicKey}-${currentReport.id}-${activeIndex}`}
                custom={direction}
                variants={slideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.22, ease: "easeOut" }}
                drag="x"
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.22}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onClick={handleOpenCurrent}
                className="w-full h-full min-w-0 p-4 flex flex-col justify-between cursor-grab active:cursor-grabbing group"
              >
                {/* Card Header */}
                <div className="flex items-center justify-between gap-2 border-b border-gray-200 pb-2 shrink-0">
                  <span className="font-mono text-xs font-black text-[#9e2a2b] tracking-widest uppercase">
                    REPORT {currentReport.index + 1}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-gray-500 tracking-widest tabular-nums shrink-0">
                    {String(activeIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
                  </span>
                </div>

                {/* Card Body: Unboxed Metadata + Auto-Fitting Headline */}
                <div className="flex-1 min-h-0 flex flex-col justify-center py-3 gap-2.5 min-w-0">
                  <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-gray-500 truncate shrink-0">
                    {currentReport.publisher && (
                      <span className="text-gray-900 font-bold">
                        {currentReport.publisher} &middot;{" "}
                      </span>
                    )}
                    <span>FILED {currentReport.dateFormatted}</span>
                  </div>

                  <div className="flex-1 min-h-0 w-full">
                    <AutoFitText
                      text={currentReport.title}
                      sizes={HEADLINE_SIZE_LADDER}
                      className="clickable-headline font-serif font-extrabold tracking-tight text-gray-900 group-hover:underline"
                      containerClassName="items-center"
                      as="h4"
                    />
                  </div>
                </div>

                {/* Thumb-Friendly Card Actions */}
                <div className="shrink-0 flex flex-col gap-2 pb-2.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectReport(currentReport.event);
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black font-mono text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-[0.98]"
                  >
                    <span>EXAMINE 5W1H BRIEF</span>
                    <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  <a
                    href={currentReport.directUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="w-full min-h-[40px] py-2 px-4 bg-white text-[#1a1a1a] border border-[#1a1a1a] hover:bg-[#f4f2ec] font-mono text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    title="Read original reporting directly on publisher website"
                  >
                    <span>READ FULL STORY DIRECTLY</span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </a>
                </div>

                {/* Card Footer */}
                <div className="flex items-center justify-between gap-2 border-t border-gray-100 pt-2 shrink-0">
                  <span className="font-mono text-[9px] uppercase tracking-wider text-gray-400 font-semibold truncate">
                    Swipe card or tap for brief
                  </span>
                  <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                    {reports.map((report, idx) => (
                      <span
                        key={`${report.id}-${idx}`}
                        className={`h-1.5 transition-all duration-200 ${
                          idx === activeIndex ? "w-5 bg-[#9e2a2b]" : "w-1.5 bg-gray-300"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </motion.article>
            </AnimatePresence>
          </div>

          {autoSwipe && !isDragging && isPageActive && (
            <motion.div
              key={`report-progress-${topicKey}-${activeIndex}-${timerResetKey}`}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: AUTO_SWIPE_INTERVAL_MS / 1000, ease: "linear" }}
              className="absolute bottom-0 left-0 right-0 h-1 bg-[#9e2a2b] origin-left z-10 pointer-events-none"
            />
          )}
        </div>

        {/* Bottom Thumb-Zone Prev / Next Controls */}
        <div className="shrink-0 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous report"
            className="min-h-[42px] inline-flex items-center gap-1 px-3.5 bg-white border border-[#1a1a1a] hover:bg-[#f4f2ec] font-mono text-[11px] font-bold uppercase tracking-wider text-[#1a1a1a] transition-colors cursor-pointer active:scale-95 shrink-0"
          >
            <ChevronLeft className="w-4 h-4 shrink-0" />
            <span>PREV</span>
          </button>

          <span className="font-mono text-[10px] uppercase tracking-widest text-gray-500 font-semibold text-center truncate min-w-0 tabular-nums">
            REPORT {activeIndex + 1} OF {total}
          </span>

          <button
            type="button"
            onClick={goNext}
            aria-label="Next report"
            className="min-h-[42px] inline-flex items-center gap-1 px-3.5 bg-[#1a1a1a] text-[#faf9f6] border border-[#1a1a1a] hover:bg-black font-mono text-[11px] font-bold uppercase tracking-wider transition-colors cursor-pointer active:scale-95 shrink-0"
          >
            <span>NEXT</span>
            <ChevronRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      </div>
    );
  }

  /* DESKTOP & TABLET LAYOUT (UNCHANGED) */
  return (
    <div
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label="Topic Reports Title Cards"
      className="max-w-4xl mx-auto space-y-3 sm:space-y-4 focus:outline-none w-full"
    >
      {/* Top Controls Bar: Report Index Tabs + Auto-Swipe Toggle */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div
          className="grid grid-cols-5 gap-1 w-full sm:w-auto sm:flex sm:flex-wrap sm:items-center sm:gap-1.5"
          role="tablist"
          aria-label="Select report card"
        >
          {reports.map((report, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={`${report.id}-${idx}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => goToIndex(idx)}
                className={`px-1 py-1.5 sm:px-2.5 font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-normal sm:tracking-wider border text-center transition-all cursor-pointer ${
                  isActive
                    ? "bg-[#1a1a1a] text-[#faf9f6] border-[#1a1a1a] shadow-[2px_2px_0px_#9e2a2b]"
                    : "bg-white text-gray-700 border-gray-300 hover:border-[#1a1a1a] hover:text-black"
                }`}
              >
                <span className="sm:hidden">RPT {idx + 1}</span>
                <span className="hidden sm:inline">REPORT {idx + 1}</span>
              </button>
            );
          })}
        </div>

        {/* Auto-Swipe Toggle */}
        <button
          type="button"
          role="switch"
          aria-checked={autoSwipe}
          onClick={() => {
            if (!autoSwipe) unlockSwipeAudio();
            setAutoSwipe((prev) => !prev);
            setTimerResetKey((k) => k + 1);
          }}
          className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-3.5 py-1.5 border-2 border-[#1a1a1a] font-mono text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 ${
            autoSwipe
              ? "bg-[#9e2a2b] text-[#faf9f6] border-[#1a1a1a] shadow-[2px_2px_0px_#1a1a1a]"
              : "bg-white text-[#1a1a1a] hover:bg-[#f4f2ec] shadow-[2px_2px_0px_#1a1a1a]"
          }`}
        >
          {autoSwipe ? <Pause className="w-3.5 h-3.5 shrink-0" /> : <Play className="w-3.5 h-3.5 shrink-0" />}
          <span>AUTO SWIPE: {autoSwipe ? "ON" : "OFF"}</span>
        </button>
      </div>

      {/* Fixed-Height Swipeable Report Title Card Stage */}
      <div className="relative overflow-hidden bg-white border-2 border-[#1a1a1a] shadow-[3px_3px_0px_#1a1a1a] sm:shadow-[5px_5px_0px_#1a1a1a] select-none touch-pan-y w-full">
        <div className="h-[340px] sm:h-[350px] flex items-stretch relative overflow-hidden">
          <AnimatePresence initial={false} custom={direction} mode="wait">
            <motion.article
              key={`${topicKey}-${currentReport.id}-${activeIndex}`}
              custom={direction}
              variants={slideVariants}
              initial="enter"
              animate="center"
              exit="exit"
              transition={{ duration: 0.24, ease: "easeOut" }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.22}
              onDragStart={handleDragStart}
              onDragEnd={handleDragEnd}
              onClick={handleOpenCurrent}
              className="w-full h-full min-w-0 p-4 sm:p-8 flex flex-col justify-between cursor-grab active:cursor-grabbing group"
            >
              {/* Card Header: Report Index + Publisher & Counter */}
              <div className="flex items-center justify-between gap-2 border-b border-gray-200 pb-2.5 shrink-0">
                <div className="flex items-center gap-1.5 sm:gap-2 font-mono text-xs sm:text-sm font-black tracking-wider uppercase min-w-0">
                  <span className="text-[#9e2a2b] shrink-0">REPORT {currentReport.index + 1}</span>
                  {currentReport.publisher && (
                    <>
                      <span className="text-gray-400 font-semibold hidden sm:inline">&middot;</span>
                      <span className="text-gray-700 font-semibold text-[11px] tracking-wider hidden sm:inline truncate">
                        {currentReport.publisher}
                      </span>
                    </>
                  )}
                </div>
                <span className="font-mono text-[10px] sm:text-[11px] font-bold text-gray-500 tracking-wider sm:tracking-widest tabular-nums shrink-0">
                  {String(activeIndex + 1).padStart(2, "0")} / {String(total).padStart(2, "0")}
                </span>
              </div>

              {/* Card Body: Unboxed Metadata + Auto-Fitting Report Headline */}
              <div className="flex-1 min-h-0 flex flex-col py-3 sm:py-5 gap-2 min-w-0">
                <div className="font-mono text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-gray-500 truncate shrink-0">
                  {currentReport.publisher && (
                    <span className="text-gray-800 font-bold sm:hidden">
                      {currentReport.publisher} &middot;{" "}
                    </span>
                  )}
                  <span>FILED: {currentReport.dateFormatted}</span>
                </div>
                <div className="flex-1 min-h-0 w-full">
                  <AutoFitText
                    text={currentReport.title}
                    sizes={HEADLINE_SIZE_LADDER}
                    className="clickable-headline font-serif font-extrabold tracking-tight text-gray-900 group-hover:underline"
                    containerClassName="items-center"
                    as="h4"
                  />
                </div>
              </div>

              {/* Card Actions */}
              <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pb-2.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectReport(currentReport.event);
                  }}
                  className="flex-1 py-2 sm:py-2.5 px-4 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                >
                  <span>EXAMINE 5W1H BRIEF</span>
                  <ChevronRight className="w-3.5 h-3.5 shrink-0" />
                </button>

                <a
                  href={currentReport.directUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="sm:flex-1 py-2 sm:py-2.5 px-4 bg-white text-[#1a1a1a] border border-[#1a1a1a] hover:bg-[#f4f2ec] font-mono text-[10px] sm:text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                  title="Read original reporting directly on publisher website"
                >
                  <span>READ FULL STORY DIRECTLY</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </a>
              </div>

              {/* Card Footer: Swipe Hint + Step Progress Indicators */}
              <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-2 shrink-0">
                <span className="font-mono text-[9px] sm:text-[10px] uppercase tracking-wider sm:tracking-widest text-gray-400 font-semibold truncate">
                  Swipe card or tap for 5W1H brief
                </span>
                <div className="flex items-center gap-1 sm:gap-1.5 shrink-0" aria-hidden="true">
                  {reports.map((report, idx) => (
                    <span
                      key={`${report.id}-${idx}`}
                      className={`h-1.5 transition-all duration-200 ${
                        idx === activeIndex ? "w-5 sm:w-6 bg-[#9e2a2b]" : "w-1.5 sm:w-2 bg-gray-300"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </motion.article>
          </AnimatePresence>
        </div>

        {/* Auto-Swipe Interval Progress Line */}
        {autoSwipe && !isDragging && isPageActive && (
          <motion.div
            key={`report-progress-${topicKey}-${activeIndex}-${timerResetKey}`}
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: AUTO_SWIPE_INTERVAL_MS / 1000, ease: "linear" }}
            className="h-1 w-full bg-[#9e2a2b] origin-left"
          />
        )}
      </div>

      {/* Bottom Prev / Next Controls */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous report"
          className="inline-flex items-center gap-1 sm:gap-1.5 px-3 py-2 sm:px-4 bg-white border border-[#1a1a1a] hover:bg-[#f4f2ec] font-mono text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#1a1a1a] transition-colors cursor-pointer active:scale-95 shrink-0"
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span>PREV</span>
        </button>

        <span className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider sm:tracking-widest text-gray-500 font-semibold text-center truncate min-w-0 tabular-nums">
          REPORT {activeIndex + 1} ({activeIndex + 1} of {total})
        </span>

        <button
          type="button"
          onClick={goNext}
          aria-label="Next report"
          className="inline-flex items-center gap-1 sm:gap-1.5 px-3 py-2 sm:px-4 bg-[#1a1a1a] text-[#faf9f6] border border-[#1a1a1a] hover:bg-black font-mono text-[11px] sm:text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer active:scale-95 shrink-0"
        >
          <span>NEXT</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </button>
      </div>
    </div>
  );
};
