import React, { useLayoutEffect, useRef, useState, useEffect } from "react";

export const FIVE_W_SIZE_LADDER = [
  "text-[28px] leading-[1.24]",
  "text-[25px] leading-[1.26]",
  "text-[22px] leading-[1.28]",
  "text-[20px] leading-[1.3]",
  "text-[18px] leading-[1.34]",
  "text-[16px] leading-[1.36]",
  "text-[14.5px] leading-[1.38]",
  "text-[13.5px] leading-[1.4]",
  "text-[12.5px] leading-[1.4]",
  "text-[11.5px] leading-[1.38]",
  "text-[10.5px] leading-[1.35]",
];

export const HEADLINE_SIZE_LADDER = [
  "text-[30px] leading-[1.18]",
  "text-[26px] leading-[1.2]",
  "text-[23px] leading-[1.22]",
  "text-[20px] leading-[1.25]",
  "text-[18px] leading-[1.28]",
  "text-[16px] leading-[1.32]",
  "text-[14.5px] leading-[1.35]",
  "text-[13px] leading-[1.36]",
  "text-[12px] leading-[1.36]",
  "text-[11px] leading-[1.34]",
];

export const PREVIEW_SIZE_LADDER = [
  "text-[17px] leading-[1.32]",
  "text-[15.5px] leading-[1.34]",
  "text-[14px] leading-[1.36]",
  "text-[13px] leading-[1.38]",
  "text-[12px] leading-[1.38]",
  "text-[11px] leading-[1.35]",
];

export const DETAIL_HEADLINE_LADDER = [
  "text-[22px] leading-[1.16]",
  "text-[20px] leading-[1.18]",
  "text-[18px] leading-[1.2]",
  "text-[16px] leading-[1.22]",
  "text-[14.5px] leading-[1.24]",
  "text-[13px] leading-[1.25]",
  "text-[12px] leading-[1.25]",
  "text-[11px] leading-[1.22]",
];

interface AutoFitTextProps {
  text: string;
  sizes?: string[];
  className?: string;
  containerClassName?: string;
  as?: "p" | "h3" | "h4" | "div";
}

export const AutoFitText: React.FC<AutoFitTextProps> = ({
  text,
  sizes = FIVE_W_SIZE_LADDER,
  className = "",
  containerClassName = "items-center",
  as = "p",
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLElement | null>(null);
  const lastSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const [measureTick, setMeasureTick] = useState<number>(0);
  const [fitState, setFitState] = useState<{ key: string; idx: number }>({
    key: "",
    idx: 0,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);
      if (w !== lastSizeRef.current.w || h !== lastSizeRef.current.h) {
        lastSizeRef.current = { w, h };
        setMeasureTick((t) => t + 1);
      }
    });

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const currentKey = `${text}::${measureTick}::${sizes.length}`;
  const activeIdx = fitState.key === currentKey ? fitState.idx : 0;

  useLayoutEffect(() => {
    const container = containerRef.current;
    const textEl = textRef.current;
    if (!container || !textEl) return;
    if (container.clientHeight <= 0 || container.clientWidth <= 0) return;

    const overflows =
      textEl.scrollHeight > container.clientHeight + 1 ||
      textEl.scrollWidth > container.clientWidth + 1;

    if (overflows && activeIdx < sizes.length - 1) {
      setFitState({ key: currentKey, idx: activeIdx + 1 });
    }
  }, [currentKey, activeIdx, sizes.length]);

  const sizeClass = sizes[Math.min(activeIdx, sizes.length - 1)] || sizes[sizes.length - 1];
  const combinedClass = `w-full break-words ${sizeClass} ${className}`.trim();

  const setTextNode = (node: HTMLElement | null) => {
    textRef.current = node;
  };

  return (
    <div
      ref={containerRef}
      className={`w-full h-full min-h-0 overflow-hidden flex ${containerClassName}`}
    >
      {as === "h3" && (
        <h3 ref={setTextNode} className={combinedClass}>
          {text}
        </h3>
      )}
      {as === "h4" && (
        <h4 ref={setTextNode} className={combinedClass}>
          {text}
        </h4>
      )}
      {as === "div" && (
        <div ref={setTextNode} className={combinedClass}>
          {text}
        </div>
      )}
      {as === "p" && (
        <p ref={setTextNode} className={combinedClass}>
          {text}
        </p>
      )}
    </div>
  );
};
