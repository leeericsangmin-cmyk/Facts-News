import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Copy, Check, X } from "lucide-react";

export interface FiveWExportData {
  title: string;
  dateFormatted: string;
  publisher?: string;
  sourceUrl: string;
  who: string;
  what: string;
  where: string;
  when: string;
  why: string;
  how: string;
}

interface FiveWTextExportProps {
  data: FiveWExportData;
  compact?: boolean;
}

function buildPlainText(data: FiveWExportData): string {
  const sourceLabel = data.publisher ? data.publisher : "Verified Wire";
  return [
    data.title.trim(),
    `Date: ${data.dateFormatted} | Source: ${sourceLabel}`,
    "",
    `WHO: ${data.who.trim()}`,
    `WHAT: ${data.what.trim()}`,
    `WHERE: ${data.where.trim()}`,
    `WHEN: ${data.when.trim()}`,
    `WHY: ${data.why.trim()}`,
    `HOW: ${data.how.trim()}`,
    "",
    `Source: ${data.sourceUrl}`,
  ].join("\n");
}

export const FiveWTextExport: React.FC<FiveWTextExportProps> = ({
  data,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const copiedTimerRef = useRef<number | null>(null);

  const exportText = buildPlainText(data);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open]);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    let success = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(exportText);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success && textareaRef.current) {
      try {
        textareaRef.current.focus();
        textareaRef.current.select();
        textareaRef.current.setSelectionRange(0, exportText.length);
        success = document.execCommand("copy");
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <>
      {/* Deliberately small, subtle, unobtrusive trigger */}
      <button
        type="button"
        onClick={() => {
          setCopied(false);
          setOpen(true);
        }}
        title="Export 5W1H as plain text"
        aria-label="Export 5W1H summary as plain text"
        className={`inline-flex items-center gap-1 font-mono uppercase tracking-wider text-gray-400/75 hover:text-gray-700 transition-colors cursor-pointer shrink-0 ${
          compact ? "text-[9px] px-0.5 py-0.5" : "text-[10px] px-1 py-0.5"
        }`}
      >
        <Copy className="w-2.5 h-2.5 shrink-0" />
        <span>{compact ? "TXT" : "Export text"}</span>
      </button>

      {/* Plain-Text Export Modal (portaled to body so mobile 9:16 overflow-hidden never clips it) */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Export 5W1H as text"
            onClick={() => setOpen(false)}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg bg-[#faf9f6] border-2 border-[#1a1a1a] shadow-[6px_6px_0px_#1a1a1a] p-4 sm:p-5 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between gap-2 border-b border-gray-200 pb-2">
                <span className="font-mono text-[11px] font-bold uppercase tracking-widest text-[#1a1a1a]">
                  5W1H TEXT EXPORT
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close text export"
                  className="p-1 text-gray-500 hover:text-black transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <textarea
                ref={textareaRef}
                readOnly
                value={exportText}
                onFocus={(e) => e.currentTarget.select()}
                rows={12}
                aria-label="Formatted 5W1H plain text"
                className="w-full bg-white border border-gray-300 focus:border-[#1a1a1a] focus:outline-none p-3 font-mono text-xs leading-relaxed text-gray-900 resize-none select-text"
              />

              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-gray-500">
                  Copy or select text above to paste anywhere.
                </span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 border-2 border-[#1a1a1a] font-mono text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer active:scale-95 shrink-0 ${
                    copied
                      ? "bg-[#9e2a2b] text-[#faf9f6]"
                      : "bg-[#1a1a1a] text-[#faf9f6] hover:bg-black"
                  }`}
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>COPIED</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" />
                      <span>COPY TEXT</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
