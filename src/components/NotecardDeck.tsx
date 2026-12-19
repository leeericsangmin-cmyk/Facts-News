import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ChevronLeft,
  ChevronRight,
  RotateCw,
  ExternalLink,
  Layers,
  HelpCircle,
  CheckCircle2,
  Bookmark,
  FileText
} from "lucide-react";
import { NewsEvent } from "../types.js";
import { getDirectArticleUrl } from "../fallbackData.js";

interface NotecardDeckProps {
  event: NewsEvent;
}

interface InquiryCardData {
  key: "who" | "what" | "where" | "when" | "why" | "how";
  index: number;
  label: string;
  role: string;
  question: string;
  description: string;
  value: string;
  angle: string;
  criteria: string;
}

export function NotecardDeck({ event }: NotecardDeckProps) {
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<"deck" | "grid">("deck");
  const cardContainerRef = useRef<HTMLDivElement>(null);
  const scrollRailRef = useRef<HTMLDivElement>(null);

  // Define the 6 inquiry items
  const cards: InquiryCardData[] = [
    {
      key: "who",
      index: 1,
      label: "WHO",
      role: "Subject Entity & Key Figures",
      question: "Who is the primary actor, institution, or party responsible?",
      description: "Direct subject entity verified across factual reports.",
      value: event.fiveWs.who || "Entity under investigation",
      angle: "Accountability & Actor Identity",
      criteria: "Identifies central entities and responsible parties without bias."
    },
    {
      key: "what",
      index: 2,
      label: "WHAT",
      role: "Incident, Action & Occurrence",
      question: "What specific event, decision, or action transpired?",
      description: "Core verb-and-noun factual development on the record.",
      value: event.fiveWs.what || "Incident logged on wire",
      angle: "Concrete Occurrence",
      criteria: "Establishes concrete incident mechanics without speculative adjectives."
    },
    {
      key: "where",
      index: 3,
      label: "WHERE",
      role: "Location, Facility & Jurisdiction",
      question: "Where did this development physically or legally occur?",
      description: "Geographic territory, facility, or institutional theater.",
      value: event.fiveWs.where || "Regional jurisdiction",
      angle: "Spatial Context & Boundaries",
      criteria: "Pins the report to an unequivocal municipal or sovereign boundary."
    },
    {
      key: "when",
      index: 4,
      label: "WHEN",
      role: "Timeline, Cycle & Chronology",
      question: "When did this event happen, break, or take effect?",
      description: "Temporal window confirmed on public journalistic record.",
      value: event.fiveWs.when || "Recent cycle",
      angle: "Chronological Sequence",
      criteria: "Anchors the event to an exact date or active news cycle."
    },
    {
      key: "why",
      index: 5,
      label: "WHY",
      role: "Motive, Catalyst & Objective",
      question: "Why was this done, or what underlying catalyst prompted it?",
      description: "Stated motive, official rationale, or policy cause.",
      value: event.fiveWs.why || "Catalyst under review",
      angle: "Causal Mechanism",
      criteria: "Uncovers structural incentives, legislative aims, or drivers."
    },
    {
      key: "how",
      index: 6,
      label: "HOW",
      role: "Mechanism, Means & Enforcement",
      question: "How was the action executed, structured, or facilitated?",
      description: "Operational means, statutory powers, or technical tools.",
      value: event.fiveWs.how || "Procedure detailed in dispatch",
      angle: "Execution Framework",
      criteria: "Documents the exact procedural or technical steps taken."
    }
  ];

  const currentCard = cards[currentIndex];

  // Navigation handlers
  const handleNext = () => {
    setIsFlipped(false);
    setDirection(1);
    setCurrentIndex((prev) => (prev < cards.length - 1 ? prev + 1 : 0));
  };

  const handlePrev = () => {
    setIsFlipped(false);
    setDirection(-1);
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : cards.length - 1));
  };

  const handleSelectCard = (index: number) => {
    if (index === currentIndex) return;
    setIsFlipped(false);
    setDirection(index > currentIndex ? 1 : -1);
    setCurrentIndex(index);
  };

  const toggleFlip = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsFlipped((prev) => !prev);
  };

  // Keyboard navigation (Left / Right arrow keys & Space to flip)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if an input is focused
      if (["INPUT", "TEXTAREA"].includes((document.activeElement?.tagName || ""))) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        handleNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handlePrev();
      } else if (e.key === " " && e.target === cardContainerRef.current) {
        e.preventDefault();
        toggleFlip();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex]);

  // Wheel scroll event listener to allow flipping cards via scroll wheel / touchpad gestures
  useEffect(() => {
    const container = cardContainerRef.current;
    if (!container) return;

    let isThrottled = false;
    const handleWheel = (e: WheelEvent) => {
      // Only handle if delta is significant and not within a scrollable inner element
      if (Math.abs(e.deltaY) < 30 && Math.abs(e.deltaX) < 30) return;
      if (isThrottled) return;

      const isNext = e.deltaY > 30 || e.deltaX > 30;
      const isPrev = e.deltaY < -30 || e.deltaX < -30;

      if (isNext) {
        e.preventDefault();
        isThrottled = true;
        handleNext();
        setTimeout(() => {
          isThrottled = false;
        }, 350);
      } else if (isPrev) {
        e.preventDefault();
        isThrottled = true;
        handlePrev();
        setTimeout(() => {
          isThrottled = false;
        }, 350);
      }
    };

    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [currentIndex]);

  // Sync horizontal scroll rail when current card changes
  useEffect(() => {
    if (scrollRailRef.current) {
      const activeElement = scrollRailRef.current.children[currentIndex] as HTMLElement;
      if (activeElement) {
        activeElement.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
      }
    }
  }, [currentIndex]);

  const directUrl = getDirectArticleUrl(
    event.title,
    event.sourceUrl || event.source_url,
    event.publisher
  );

  return (
    <div className="space-y-6">
      
      {/* Top Header: Title & Controls */}
      <div className="flex flex-col items-center justify-center text-center space-y-2">
        <h3 className="font-mono text-base md:text-lg font-black tracking-[0.25em] uppercase text-gray-900">
          WHO, WHAT, WHERE, WHEN, WHY, HOW
        </h3>
        <p className="text-xs font-mono text-gray-500 max-w-xl">
          Each inquiry item is structured as an index notecard. Press <span className="font-bold text-gray-800">Next</span>, use arrow keys, or scroll to flip through the analysis cards.
        </p>
      </div>

      {/* Index Tabs (Physical Tab Folder Look) */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 pt-2">
        {cards.map((c, i) => {
          const isActive = i === currentIndex;
          return (
            <button
              key={c.key}
              onClick={() => handleSelectCard(i)}
              className={`px-3 py-1.5 font-mono text-xs font-bold uppercase tracking-wider transition-all cursor-pointer rounded-t-sm border-t-2 border-l-2 border-r-2 ${
                isActive
                  ? "bg-[#fdfbf7] text-black border-[#1a1a1a] shadow-[0px_-2px_0px_0px_#9e2a2b] font-black -translate-y-0.5"
                  : "bg-[#ece9df] text-gray-600 border-gray-300 hover:bg-[#e4e1d6] hover:text-black"
              }`}
              title={`Jump to ${c.label} notecard`}
            >
              <span className="text-[10px] opacity-60 mr-1.5">0{c.index}</span>
              {c.label}
            </button>
          );
        })}
        
        {/* Toggle View Mode (Flipping Deck vs All Cards Grid) */}
        <button
          onClick={() => setViewMode(viewMode === "deck" ? "grid" : "deck")}
          className="ml-2 px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase tracking-wider border border-gray-400 bg-white hover:bg-gray-100 text-gray-700 transition-colors flex items-center gap-1.5 cursor-pointer rounded-sm"
          title={viewMode === "deck" ? "View all cards at once" : "Switch back to flipping notecard deck"}
        >
          <Layers className="w-3.5 h-3.5 text-gray-600" />
          <span className="hidden sm:inline">{viewMode === "deck" ? "GRID VIEW" : "DECK FLIP"}</span>
        </button>
      </div>

      {/* VIEW MODE 1: FLIPPING NOTECARD DECK */}
      {viewMode === "deck" && (
        <div className="max-w-2xl mx-auto space-y-6">
          
          {/* Notecard Stage with Realistic Stack Effect */}
          <div 
            ref={cardContainerRef}
            role="button"
            tabIndex={0}
            aria-label={`Inquiry card: ${currentCard.label} - ${currentCard.role}. Click to flip.`}
            className="interactive-card relative focus:outline-none select-none cursor-pointer group"
            onClick={toggleFlip}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                toggleFlip();
              }
            }}
            title="Click notecard to flip over and read inquiry notes"
            style={{ perspective: 1200 }}
          >
            {/* Visual Under-cards (gives depth of a physical deck of 6 cards on a desk) */}
            <div 
              className="absolute inset-0 bg-[#e8e4d8] border-2 border-[#1a1a1a] rounded-sm transform rotate-1.5 translate-y-2 translate-x-1 shadow-sm pointer-events-none transition-transform group-hover:rotate-2"
              aria-hidden="true"
            />
            <div 
              className="absolute inset-0 bg-[#f4f0e6] border-2 border-[#1a1a1a] rounded-sm transform -rotate-1 translate-y-1 -translate-x-1 shadow-sm pointer-events-none transition-transform group-hover:-rotate-1.5"
              aria-hidden="true"
            />

            {/* Active Interactive Notecard with 3D Flip */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${currentIndex}-${isFlipped ? "back" : "front"}`}
                initial={{
                  rotateY: direction > 0 ? 75 : -75,
                  opacity: 0,
                  scale: 0.96,
                  y: 10
                }}
                animate={{
                  rotateY: 0,
                  opacity: 1,
                  scale: 1,
                  y: 0
                }}
                exit={{
                  rotateY: direction > 0 ? -75 : 75,
                  opacity: 0,
                  scale: 0.96,
                  y: -10
                }}
                transition={{
                  duration: 0.32,
                  ease: [0.22, 1, 0.36, 1]
                }}
                style={{ transformStyle: "preserve-3d" }}
                className="relative bg-[#fdfbf7] border-2 border-[#1a1a1a] rounded-sm shadow-[6px_6px_0px_0px_#1a1a1a] min-h-[360px] md:min-h-[380px] p-6 md:p-8 flex flex-col justify-between overflow-hidden"
              >
                {/* Red Margin Divider Line (Classic Index Card style) */}
                <div className="absolute top-14 left-0 right-0 h-[2px] bg-red-500/80 pointer-events-none" />

                {/* Ruled lines pattern in background for authentic index card texture */}
                <div 
                  className="absolute inset-0 top-16 opacity-35 pointer-events-none"
                  style={{
                    backgroundImage: "repeating-linear-gradient(to bottom, transparent, transparent 27px, #d5d1c2 28px)"
                  }}
                />

                {/* FRONT SIDE CONTENT */}
                {!isFlipped ? (
                  <div className="relative z-10 flex flex-col justify-between h-full space-y-6">
                    
                    {/* Header Row: Tab Stamp & Card Counter */}
                    <div className="flex items-center justify-between pb-4">
                      <div className="flex items-center gap-2">
                        <span className="bg-[#1a1a1a] text-[#faf9f6] font-mono text-[11px] font-black tracking-widest px-2.5 py-0.5 rounded-xs uppercase">
                          INDEX 0{currentCard.index} &bull; {currentCard.label}
                        </span>
                        <span className="font-mono text-[10px] font-bold text-gray-500 uppercase tracking-wider hidden sm:inline">
                          PRESS DISPATCH NOTE
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-black text-[#9e2a2b] tracking-wider">
                          0{currentCard.index} / 06
                        </span>
                        <button
                          onClick={toggleFlip}
                          className="p-1 hover:bg-gray-200 rounded-sm text-gray-600 transition-colors cursor-pointer"
                          title="Flip card over for reporter inquiry details"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Middle Section: Big Question & Large Extracted Fact */}
                    <div className="space-y-4 my-auto pt-2">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-[#9e2a2b]" />
                        <span className="font-mono text-xs md:text-sm font-bold uppercase tracking-wider text-gray-700">
                          {currentCard.role}
                        </span>
                      </div>

                      {/* Main Big Extracted Fact Text */}
                      <div className="pl-4 border-l-2 border-[#1a1a1a]">
                        <h4 className="font-serif text-2xl md:text-3xl lg:text-4xl font-extrabold text-gray-950 leading-tight tracking-tight">
                          {currentCard.value}
                        </h4>
                      </div>

                      {/* Guiding Question / Angle */}
                      <p className="font-serif italic text-xs md:text-sm text-gray-600 pl-4">
                        &ldquo;{currentCard.question}&rdquo;
                      </p>
                    </div>

                    {/* Footer Row: Flip Hint & Quick Next Button */}
                    <div className="pt-4 border-t border-gray-200 flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-gray-600">
                      <button
                        onClick={toggleFlip}
                        className="inline-flex items-center gap-1.5 text-[11px] font-mono text-gray-600 hover:text-black underline underline-offset-4 decoration-gray-400 cursor-pointer"
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>Flip card over (Desk Notes)</span>
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleNext();
                        }}
                        className="py-1.5 px-3 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black font-mono text-[11px] font-bold uppercase tracking-wider rounded-xs flex items-center gap-1 shadow-sm transition-transform active:scale-95 cursor-pointer ml-auto"
                      >
                        <span>Next: {cards[(currentIndex + 1) % 6].label}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                  </div>
                ) : (
                  /* BACK SIDE CONTENT (FLIPPED NOTECARD) */
                  <div className="relative z-10 flex flex-col justify-between h-full space-y-5">
                    
                    {/* Reverse Header */}
                    <div className="flex items-center justify-between pb-4">
                      <div className="flex items-center gap-2">
                        <span className="bg-[#9e2a2b] text-white font-mono text-[11px] font-black tracking-widest px-2.5 py-0.5 rounded-xs uppercase flex items-center gap-1">
                          <Bookmark className="w-3 h-3" /> INQUIRY NOTES (REVERSE)
                        </span>
                        <span className="font-mono text-[10px] text-gray-500 uppercase tracking-wider font-bold">
                          CARD 0{currentCard.index} &bull; {currentCard.label}
                        </span>
                      </div>

                      <button
                        onClick={toggleFlip}
                        className="p-1 hover:bg-gray-200 rounded-sm text-gray-600 transition-colors cursor-pointer"
                        title="Flip back to front"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Reverse Body Notes */}
                    <div className="space-y-4 my-auto pt-2 bg-white/70 p-4 border border-[#1a1a1a]/20 rounded-xs">
                      <div className="space-y-1">
                        <span className="font-mono text-[10px] font-bold uppercase text-gray-500 tracking-wider">
                          INQUIRY OBJECTIVE
                        </span>
                        <p className="font-serif text-sm font-semibold text-gray-900 leading-snug">
                          {currentCard.criteria}
                        </p>
                      </div>

                      <div className="space-y-1 pt-2 border-t border-gray-200">
                        <span className="font-mono text-[10px] font-bold uppercase text-gray-500 tracking-wider">
                          EDITORIAL ANGLE
                        </span>
                        <p className="font-serif text-xs italic text-gray-700 leading-relaxed">
                          {currentCard.description} &bull; Filtered for minimal noun-and-verb factual clarity.
                        </p>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-800 bg-emerald-50 px-2.5 py-1 border border-emerald-200">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Bare factual point in public domain (17 U.S.C. § 102(b))</span>
                      </div>
                    </div>

                    {/* Reverse Footer */}
                    <div className="pt-4 border-t border-gray-200 flex items-center justify-between gap-3 text-xs font-mono">
                      <button
                        onClick={toggleFlip}
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-gray-600 hover:text-black underline underline-offset-4 cursor-pointer"
                      >
                        &larr; Flip back to fact
                      </button>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleNext();
                        }}
                        className="py-1.5 px-3 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black font-mono text-[11px] font-bold uppercase tracking-wider rounded-xs flex items-center gap-1 shadow-sm cursor-pointer"
                      >
                        <span>Next Card</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>

                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Controls Bar: Previous & Next Buttons + Card Counter */}
          <div className="flex items-center justify-between gap-4 pt-2">
            <button
              onClick={handlePrev}
              className="py-2.5 px-4 md:px-5 border-2 border-[#1a1a1a] bg-white hover:bg-gray-100 font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 shadow-[2px_2px_0px_0px_#1a1a1a] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>PREV CARD</span>
            </button>

            {/* Center dots / counter */}
            <div className="flex flex-col items-center gap-1.5">
              <div className="flex items-center gap-1.5">
                {cards.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => handleSelectCard(i)}
                    className={`h-2 transition-all rounded-full cursor-pointer ${
                      i === currentIndex ? "w-6 bg-[#9e2a2b]" : "w-2 bg-gray-300 hover:bg-gray-400"
                    }`}
                    title={`Card ${i + 1}`}
                  />
                ))}
              </div>
              <span className="font-mono text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                CARD 0{currentIndex + 1} OF 06 &bull; {currentCard.label}
              </span>
            </div>

            <button
              onClick={handleNext}
              className="py-2.5 px-4 md:px-5 border-2 border-[#1a1a1a] bg-[#1a1a1a] text-[#faf9f6] hover:bg-black font-mono text-xs font-bold uppercase tracking-wider transition-all flex items-center gap-2 shadow-[2px_2px_0px_0px_#1a1a1a] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
            >
              <span>NEXT CARD</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Horizontal Scroll Snap Rail: Allows the user to also freely scroll across cards */}
          <div className="pt-4 border-t border-gray-200">
            <div className="flex items-center justify-between text-[11px] font-mono text-gray-500 uppercase tracking-wider pb-2">
              <span className="flex items-center gap-1">
                <FileText className="w-3.5 h-3.5 text-gray-700" />
                <span>Scroll or click any notecard below:</span>
              </span>
              <span className="text-gray-400 font-bold">HORIZONTAL RAIL</span>
            </div>

            <div 
              ref={scrollRailRef}
              className="flex gap-3 overflow-x-auto pb-3 pt-1 snap-x snap-mandatory scroll-smooth no-scrollbar"
              style={{ scrollbarWidth: "thin" }}
            >
              {cards.map((card, idx) => {
                const isSelected = idx === currentIndex;
                return (
                  <div
                    key={card.key}
                    role="button"
                    tabIndex={0}
                    aria-label={`Select inquiry card ${card.label}: ${card.role}`}
                    onClick={() => handleSelectCard(idx)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleSelectCard(idx);
                      }
                    }}
                    className={`interactive-card shrink-0 w-44 md:w-48 p-3.5 border-2 rounded-sm snap-center cursor-pointer transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1a1a1a] ${
                      isSelected
                        ? "bg-[#fdfbf7] border-[#1a1a1a] shadow-[4px_4px_0px_0px_#9e2a2b] scale-[1.02]"
                        : "bg-white border-gray-300 hover:border-black hover:bg-[#faf8f2] opacity-75 hover:opacity-100"
                    }`}
                  >
                    <div className="flex items-center justify-between font-mono text-[10px] pb-1.5 border-b border-gray-200">
                      <span className={`clickable-headline font-black ${isSelected ? "text-[#9e2a2b]" : "text-gray-500"}`}>
                        0{card.index}. {card.label}
                      </span>
                      {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-[#9e2a2b]" />}
                    </div>
                    <div className="pt-2">
                      <p className="clickable-headline font-serif text-xs font-bold text-gray-900 line-clamp-2 leading-tight">
                        {card.value}
                      </p>
                      <p className="font-mono text-[9px] text-gray-500 mt-1 uppercase tracking-wide truncate">
                        {card.role}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

        </div>
      )}

      {/* VIEW MODE 2: ALL 6 CARDS GRID VIEW */}
      {viewMode === "grid" && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
          {cards.map((card) => (
            <div
              key={card.key}
              role="region"
              aria-label={`Inquiry card ${card.label}: ${card.role}`}
              tabIndex={0}
              className="interactive-card bg-[#fdfbf7] border-2 border-[#1a1a1a] p-5 shadow-[4px_4px_0px_0px_#1a1a1a] flex flex-col justify-between relative group hover:-translate-y-1 transition-transform"
            >
              {/* Red line */}
              <div className="absolute top-10 left-0 right-0 h-[2px] bg-red-500/70" />

              <div className="space-y-3">
                <div className="flex items-center justify-between font-mono text-xs pb-3">
                  <span className="font-black bg-[#1a1a1a] text-[#faf9f6] px-2 py-0.5 rounded-xs">
                    0{card.index} &bull; {card.label}
                  </span>
                  <span className="text-[#9e2a2b] font-bold">INQUIRY NOTE</span>
                </div>

                <div className="pt-2">
                  <span className="font-mono text-[11px] font-bold text-gray-500 uppercase tracking-wider block">
                    {card.role}
                  </span>
                  <h5 className="font-serif text-xl font-bold text-gray-950 mt-1 leading-snug">
                    {card.value}
                  </h5>
                </div>

                <p className="font-serif italic text-xs text-gray-600 pt-1">
                  &ldquo;{card.question}&rdquo;
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-gray-200 flex items-center justify-between text-[10px] font-mono text-gray-500">
                <span>VERIFIED WIRE ENTRY</span>
                <button
                  onClick={() => {
                    handleSelectCard(card.index - 1);
                    setViewMode("deck");
                  }}
                  className="font-bold text-black hover:underline cursor-pointer"
                >
                  Inspect Card &rarr;
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

    </div>
  );
}
