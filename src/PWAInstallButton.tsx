import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePWAInstall } from './usePWAInstall.js';
import { Download, Smartphone, X, Share, MoreVertical, PlusSquare } from 'lucide-react';

type PlatformTab = 'apple' | 'android';

export const PWAInstallButton: React.FC<{ variant?: 'header' | 'welcome' }> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [activeTab, setActiveTab] = useState<PlatformTab>(() => {
    if (typeof window !== 'undefined') {
      const ua = window.navigator.userAgent.toLowerCase();
      if (/iphone|ipad|ipod/.test(ua)) return 'apple';
    }
    return 'android';
  });

  useEffect(() => {
    if (isIOS) {
      setActiveTab('apple');
    }
  }, [isIOS]);

  useEffect(() => {
    if (!showGuide) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showGuide]);

  // Suppress install guide when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleNativeInstall = async () => {
    const accepted = await install();
    if (accepted) {
      setShowGuide(false);
    }
  };

  const guideModal =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-guide-title"
            className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 select-text"
            onClick={() => setShowGuide(false)}
          >
            <div
              className="w-full max-w-md border-2 border-[#1a1a1a] bg-[#faf9f6] p-6 shadow-[6px_6px_0px_#1a1a1a] text-left space-y-5 max-h-[90vh] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex justify-between items-center border-b border-[#1a1a1a] pb-2.5">
                <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[#9e2a2b]">
                  MOBILE APP INSTALL GUIDE
                </span>
                <button
                  type="button"
                  aria-label="Close install guide"
                  onClick={() => setShowGuide(false)}
                  className="text-gray-600 hover:text-black transition-colors p-0.5 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Title & Intro */}
              <div className="space-y-1.5 text-center">
                <h3
                  id="pwa-install-guide-title"
                  className="font-serif text-2xl font-black tracking-tight text-[#1a1a1a]"
                >
                  Add Facts to Your Phone
                </h3>
                <p className="font-serif text-xs text-gray-600 leading-relaxed">
                  Install <strong>Facts</strong> on your home screen for quick, full-screen access like a native app.
                </p>
              </div>

              {/* Platform Selector Tabs: Android & Apple */}
              <div className="grid grid-cols-2 border-2 border-[#1a1a1a] bg-white">
                <button
                  type="button"
                  onClick={() => setActiveTab('android')}
                  className={`py-2.5 px-3 font-mono text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer ${
                    activeTab === 'android'
                      ? 'bg-[#1a1a1a] text-[#faf9f6]'
                      : 'bg-white text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  Android
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('apple')}
                  className={`py-2.5 px-3 font-mono text-xs font-bold uppercase tracking-wider border-l-2 border-[#1a1a1a] transition-colors cursor-pointer ${
                    activeTab === 'apple'
                      ? 'bg-[#1a1a1a] text-[#faf9f6]'
                      : 'bg-white text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  Apple (iPhone / iPad)
                </button>
              </div>

              {/* Platform Instructions */}
              {activeTab === 'android' ? (
                <div className="space-y-4">
                  {isInstallable && (
                    <div className="border border-[#1a1a1a] bg-white p-3.5 space-y-2 text-center">
                      <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-gray-600">
                        QUICK ONE-TAP INSTALL AVAILABLE
                      </p>
                      <button
                        type="button"
                        onClick={handleNativeInstall}
                        className="w-full py-2.5 px-4 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black font-mono text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Install Facts Now</span>
                      </button>
                    </div>
                  )}

                  <div className="border border-gray-300 bg-white p-4 space-y-3">
                    <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-gray-500 border-b border-gray-200 pb-1.5">
                      ANDROID (CHROME / EDGE / SAMSUNG INTERNET)
                    </div>
                    <ol className="space-y-3 font-serif text-xs sm:text-sm text-gray-800 leading-relaxed">
                      <li className="flex items-start gap-2.5">
                        <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                          1
                        </span>
                        <span>
                          Open <strong>Facts</strong> in <strong>Google Chrome</strong> on your Android phone.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                          2
                        </span>
                        <span>
                          Tap the <strong>Menu</strong> icon{' '}
                          <MoreVertical className="inline w-3.5 h-3.5 text-[#1a1a1a] -mt-0.5" /> (three dots) in the top-right corner of Chrome.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                          3
                        </span>
                        <span>
                          Tap <strong>Add to Home screen</strong> or <strong>Install app</strong>.
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                          4
                        </span>
                        <span>
                          Confirm by tapping <strong>Install</strong> or <strong>Add</strong> — the <strong>Facts</strong> icon will appear on your home screen.
                        </span>
                      </li>
                    </ol>
                  </div>
                </div>
              ) : (
                <div className="border border-gray-300 bg-white p-4 space-y-3">
                  <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-gray-500 border-b border-gray-200 pb-1.5">
                    APPLE IPHONE &amp; IPAD (SAFARI)
                  </div>
                  <ol className="space-y-3 font-serif text-xs sm:text-sm text-gray-800 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                        1
                      </span>
                      <span>
                        Open <strong>Facts</strong> in the <strong>Safari</strong> browser on your iPhone or iPad.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                        2
                      </span>
                      <span>
                        Tap the <strong>Share</strong> button{' '}
                        <Share className="inline w-3.5 h-3.5 text-[#1a1a1a] -mt-0.5" /> (square with upward arrow) at the bottom of Safari (or top right on iPad).
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                        3
                      </span>
                      <span>
                        Scroll down the share sheet and tap{' '}
                        <strong>
                          <PlusSquare className="inline w-3.5 h-3.5 text-[#1a1a1a] -mt-0.5 mr-0.5" />
                          Add to Home Screen
                        </strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="font-mono text-[11px] font-bold bg-[#1a1a1a] text-[#faf9f6] w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                        4
                      </span>
                      <span>
                        Tap <strong>Add</strong> in the top-right corner — <strong>Facts</strong> is now installed on your Home Screen.
                      </span>
                    </li>
                  </ol>
                </div>
              )}

              {/* Footer Action */}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full py-2.5 bg-[#1a1a1a] text-[#faf9f6] font-mono text-xs font-bold uppercase tracking-wider hover:bg-black transition-all cursor-pointer active:scale-95"
              >
                Got It
              </button>
            </div>
          </div>,
          document.body
        )
      : null;

  if (variant === 'welcome') {
    return (
      <>
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuide(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 border-2 border-[#1a1a1a] bg-white hover:bg-[#f0ede6] text-[#1a1a1a] font-mono text-xs font-bold uppercase tracking-wider transition-all shadow-[3px_3px_0px_#1a1a1a] active:scale-95 cursor-pointer"
            title="View step-by-step guide to install Facts on Android or iPhone"
          >
            <Smartphone className="w-4 h-4 text-[#9e2a2b] shrink-0" />
            <span>Install App on Phone (Android &amp; Apple)</span>
          </button>
        </div>
        {guideModal}
      </>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[#1a1a1a] font-bold uppercase tracking-wider border border-[#1a1a1a] px-2.5 py-1 bg-white hover:bg-[#f0ede6] transition-all cursor-pointer shadow-[2px_2px_0px_#1a1a1a] active:scale-95"
        title="How to install Facts as an app on Android or iPhone"
      >
        <Smartphone className="w-3.5 h-3.5 text-[#9e2a2b] shrink-0" />
        <span>Install on Phone</span>
      </button>
      {guideModal}
    </>
  );
};
