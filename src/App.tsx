import React, { useEffect, useState, useMemo, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowLeft,
  ExternalLink,
  Calendar,
  Globe,
  Clock,
  AlertTriangle,
  ChevronRight,
  Activity,
  X,
  CheckCircle2
} from "lucide-react";
import { DashboardData, NewsEvent, TopicData } from "./types.js";
import { getDirectArticleUrl } from "./fallbackData.js";
import { resolveCanonicalArticleDate, reconcileWhenWithArticleDate } from "./sanitizer.js";
import { PWAInstallButton } from "./PWAInstallButton.js";
import { FiveWCardDeck } from "./components/FiveWCardDeck.js";
import { ReportCardDeck } from "./components/ReportCardDeck.js";
import { AutoFitText, DETAIL_HEADLINE_LADDER } from "./components/AutoFitText.js";
import { FiveWTextExport } from "./components/FiveWTextExport.js";
import { DailySummaryVideoModal, DailySummaryStory } from "./components/DailySummaryVideoModal.js";
import {
  initKillSwitch,
  evaluateKillSwitch,
  isAppDiscontinued,
  isUnpublishResponse,
  RETIREMENT_NOTICE_TEXT,
  KillSwitchState
} from "./killSwitch.js";

// 32-bit FNV-1a / Murmur-inspired string hashing for deterministic PRNG seed derivation
function hashString(str: string): number {
  let hash = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    hash = Math.imul(hash ^ str.charCodeAt(i), 3432918353);
    hash = (hash << 13) | (hash >>> 19);
  }
  return hash >>> 0;
}

// Mulberry32 deterministic 32-bit pseudo-random number generator
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Helper: retrieve or create stable per-session identifier in sessionStorage
function createSessionId(): string {
  try {
    let sid = sessionStorage.getItem("press_session_id");
    if (!sid) {
      sid = "press_sess_" + Math.random().toString(36).substring(2, 10) + "_" + Date.now().toString(36);
      sessionStorage.setItem("press_session_id", sid);
    }
    return sid;
  } catch {
    return "press_default_session";
  }
}

// Fisher-Yates shuffle algorithm using seeded Mulberry32 PRNG
function shuffleArrayWithSeed<T>(items: T[], seedValue: number): T[] {
  const rng = mulberry32(seedValue);
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

// Single overwriting backup copy of the last verified good AI edition (public summaries only, 72h TTL)
const LAST_VERIFIED_EDITION_STORAGE_KEY = "facts_last_verified_ai_edition_v1";
const LAST_VERIFIED_EDITION_TTL_MS = 72 * 60 * 60 * 1000;

function clearLastVerifiedAiEdition(): void {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(LAST_VERIFIED_EDITION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

function saveLastVerifiedAiEdition(data: DashboardData): void {
  if (isAppDiscontinued()) return;
  if (!data || !data.topics || data.isFallback || data.compiling || data.aiDegraded) return;
  if (Object.keys(data.topics).length !== 9) return;
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const payload = {
        savedAt: Date.now(),
        edition: {
          ...data,
          isFallback: false,
          compiling: false,
          aiDegraded: false
        }
      };
      window.localStorage.setItem(LAST_VERIFIED_EDITION_STORAGE_KEY, JSON.stringify(payload));
    }
  } catch {
    // ignore quota or private-mode storage errors
  }
}

function loadLastVerifiedAiEdition(): DashboardData | null {
  if (isAppDiscontinued()) {
    clearLastVerifiedAiEdition();
    return null;
  }
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LAST_VERIFIED_EDITION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { savedAt?: number; edition?: DashboardData };
    const savedAt = typeof parsed?.savedAt === "number" ? parsed.savedAt : 0;
    const edition = parsed?.edition;
    if (!edition || !edition.topics || Object.keys(edition.topics).length !== 9) {
      clearLastVerifiedAiEdition();
      return null;
    }
    const now = Date.now();
    const savedAge = now - savedAt;
    const editionTs = edition.lastUpdated ? new Date(edition.lastUpdated).getTime() : savedAt;
    const editionAge = Number.isFinite(editionTs) ? now - editionTs : savedAge;

    if (
      savedAge < -60_000 ||
      savedAge > LAST_VERIFIED_EDITION_TTL_MS ||
      editionAge > LAST_VERIFIED_EDITION_TTL_MS
    ) {
      clearLastVerifiedAiEdition();
      return null;
    }
    return {
      ...edition,
      isFallback: true,
      isPreviousGoodAi: true,
      aiDegraded: true,
      compiling: false
    };
  } catch {
    clearLastVerifiedAiEdition();
    return null;
  }
}

export default function App() {
  // Strict Fail-Closed Unpublish Kill Switch state (always starts checking live on mount)
  const [killSwitchState, setKillSwitchState] = useState<KillSwitchState>("checking");
  const [decommissionReason, setDecommissionReason] = useState<string>("");
  const [isRetryingConnection, setIsRetryingConnection] = useState<boolean>(false);

  const isDiscontinued = killSwitchState === "discontinued";
  const isKillSwitchReady = killSwitchState === "active";

  // Evaluate live server nonce handshake immediately on mount before rendering main UI
  useEffect(() => {
    const unsubscribe = initKillSwitch(
      (reason) => {
        clearLastVerifiedAiEdition();
        setDecommissionReason(reason);
        setKillSwitchState("discontinued");
      },
      (nextState) => {
        if (nextState === "discontinued") {
          clearLastVerifiedAiEdition();
        }
        if (nextState !== "checking") {
          setKillSwitchState(nextState);
        }
      }
    );
    return unsubscribe;
  }, []);

  const handleRetryConnection = async () => {
    if (isRetryingConnection) return;
    setIsRetryingConnection(true);
    try {
      await evaluateKillSwitch(
        (reason) => {
          clearLastVerifiedAiEdition();
          setDecommissionReason(reason);
          setKillSwitchState("discontinued");
        },
        (nextState) => {
          if (nextState === "discontinued") {
            clearLastVerifiedAiEdition();
          }
          if (nextState !== "checking") {
            setKillSwitchState(nextState);
          }
        }
      );
    } finally {
      setIsRetryingConnection(false);
    }
  };

  const [activeView, setActiveView] = useState<"dashboard" | "topic" | "detail">("dashboard");
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<NewsEvent | null>(null);
  const [newsData, setNewsData] = useState<DashboardData | null>(null);
  const [pendingNewsData, setPendingNewsData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState<boolean>(false);

  // Stable PRNG seed: derived from today's ISO date string (YYYY-MM-DD) + sessionStorage press_session_id
  const sessionSeed = useMemo(() => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const sid = (typeof window !== "undefined" && window.sessionStorage?.getItem("press_session_id")) || createSessionId();
    return hashString(todayStr + sid);
  }, []);

  // Seeded Per-Session Randomized Display (Solution 4)
  // Shuffles the 5 daily cards per category using Fisher-Yates with the seeded PRNG when newsData loads.
  // This guarantees that navigating back and forth between a 5W1H brief and the topic directory does not abruptly
  // reshuffle cards during the same visit, while providing a fresh layout on each new day/session without issuing new API requests.
  const displayNewsData = useMemo<DashboardData | null>(() => {
    if (!newsData || !newsData.topics) return null;
    const shuffledTopics: Record<string, TopicData> = {};
    for (const [topicKey, topic] of Object.entries(newsData.topics) as [string, TopicData][]) {
      const topicSeed = hashString(sessionSeed + "_" + topicKey);
      const shuffledEvents = shuffleArrayWithSeed(topic.events, topicSeed).slice(0, 5);
      shuffledTopics[topicKey] = {
        ...topic,
        events: shuffledEvents
      };
    }
    return {
      ...newsData,
      topics: shuffledTopics
    };
  }, [newsData, sessionSeed]);

  // Welcome page state (Requirement 2)
  const [isWelcomeScreen, setIsWelcomeScreen] = useState<boolean>(true);
  const [isWelcomeRefreshing, setIsWelcomeRefreshing] = useState<boolean>(false);
  const [dailySummaryRoll, setDailySummaryRoll] = useState<number>(0);

  // Mobile-only viewport detection (< 768px) so tablet & desktop keep their exact existing layout
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(max-width: 767px)").matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 767px)");
    const update = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsMobileViewport(e.matches);
    };
    update(mq);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", update);
      return () => mq.removeEventListener("change", update);
    }
    mq.addListener(update);
    return () => mq.removeListener(update);
  }, []);

  // Refs to prevent stale closures during background polling / visibility sync
  const activeViewRef = useRef(activeView);
  const isWelcomeScreenRef = useRef(isWelcomeScreen);
  const newsDataRef = useRef(newsData);
  useEffect(() => { activeViewRef.current = activeView; }, [activeView]);
  useEffect(() => { isWelcomeScreenRef.current = isWelcomeScreen; }, [isWelcomeScreen]);
  useEffect(() => { newsDataRef.current = newsData; }, [newsData]);

  // Apply fresh news immediately on welcome/dashboard, or defer while the user is browsing a topic/report detail.
  // Saves verified live AI editions locally (72h TTL) and uses that saved copy during a rare AI outage fallback.
  const applyOrDeferNewsUpdate = (data: DashboardData) => {
    if (isAppDiscontinued()) {
      clearLastVerifiedAiEdition();
      return;
    }

    let resolvedData = data;
    const isVerifiedLiveAi = Boolean(data && data.topics && !data.isFallback && !data.compiling && !data.aiDegraded);

    if (isVerifiedLiveAi) {
      saveLastVerifiedAiEdition(data);
    } else if (data?.isFallback) {
      const current = newsDataRef.current;
      const todayUtc = new Date().toISOString().slice(0, 10);
      const currentIsTodayVerified = Boolean(
        current &&
        !current.isFallback &&
        !current.compiling &&
        !current.aiDegraded &&
        current.lastUpdated?.slice(0, 10) === todayUtc
      );
      if (currentIsTodayVerified) {
        return;
      }

      const cachedGoodAi = loadLastVerifiedAiEdition();
      if (cachedGoodAi) {
        const cachedTs = cachedGoodAi.lastUpdated ? new Date(cachedGoodAi.lastUpdated).getTime() : 0;
        const serverTs = data.lastUpdated ? new Date(data.lastUpdated).getTime() : 0;
        if (!data.isPreviousGoodAi || cachedTs > serverTs) {
          resolvedData = {
            ...cachedGoodAi,
            isFallback: true,
            isPreviousGoodAi: true,
            aiDegraded: Boolean(data.aiDegraded ?? !data.compiling),
            compiling: Boolean(data.compiling)
          };
        }
      }
    }

    const isViewingTopicOrDetail =
      !isWelcomeScreenRef.current &&
      (activeViewRef.current === "topic" || activeViewRef.current === "detail");

    if (isViewingTopicOrDetail && newsDataRef.current) {
      setPendingNewsData(resolvedData);
      return;
    }

    setNewsData(resolvedData);
    setUsingFallback(Boolean(resolvedData.isFallback));
    setPendingNewsData(null);
  };

  // Promote any deferred background update once the user returns to the front page or welcome screen
  useEffect(() => {
    if (pendingNewsData && (isWelcomeScreen || activeView === "dashboard")) {
      setNewsData(pendingNewsData);
      setUsingFallback(Boolean(pendingNewsData.isFallback));
      setPendingNewsData(null);
    }
  }, [pendingNewsData, isWelcomeScreen, activeView]);

  // Visual toast notifications state for system updates & notices
  const [toasts, setToasts] = useState<{ id: string; message: string; type: "error" | "success" | "info" }[]>([]);

  // Helper to add visual slide-in toast notification
  const addToast = (message: string, type: "error" | "success" | "info" = "info") => {
    const id = Date.now().toString() + Math.random().toString().substring(2, 6);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 6000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Format today's date in a traditional, prestigious print style
  const getTodayDateString = () => {
    const options: Intl.DateTimeFormatOptions = {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    };
    return new Date().toLocaleDateString("en-US", options).toUpperCase();
  };

  const todayDate = getTodayDateString();

  // Always display the report's authentic publication date matching its canonical article link
  const formatReportDate = (dateString: string | undefined, sourceUrl?: string): string => {
    return resolveCanonicalArticleDate(dateString, sourceUrl);
  };

  // Ensure 'When' timeline stays consistent with the report's authentic publication date
  const formatWhen = (whenStr: string | undefined, dateStr: string | undefined, sourceUrl?: string): string => {
    const canonicalDate = resolveCanonicalArticleDate(dateStr, sourceUrl);
    return reconcileWhenWithArticleDate(whenStr, canonicalDate, sourceUrl);
  };

  // Fetch news data on mount or regular loads (supports background silent sync)
  const fetchNews = async (silent: boolean = false) => {
    if (isAppDiscontinued()) return;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/news?_t=${Date.now()}`, {
        cache: "no-store",
        credentials: "include",
        redirect: "follow",
        headers: {
          "Cache-Control": "no-cache"
        }
      });
      if (isUnpublishResponse(response)) {
        await evaluateKillSwitch();
        return;
      }
      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
      const data = (await response.json()) as DashboardData;
      applyOrDeferNewsUpdate(data);
    } catch (err: any) {
      console.warn("Could not fetch live RSS news. Re-verifying service connection.", err);
      if (!isAppDiscontinued()) {
        await evaluateKillSwitch();
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Load news on mount only after kill-switch check confirms app is active
  useEffect(() => {
    if (!isKillSwitchReady || isDiscontinued) return;

    fetchNews();
  }, [isKillSwitchReady, isDiscontinued]);

  // Automatically poll /api/news in the background while server is compiling (up to ~30s+ post-cap)
  // or holding a temporary fallback (covering the 2-minute AI retry cooldown), silently swapping in
  // today's finished live AI edition with no manual reload required.
  useEffect(() => {
    if (!isKillSwitchReady || isDiscontinued) return;
    if (!newsData || (!newsData.isFallback && !newsData.compiling)) {
      return;
    }

    let cancelled = false;
    let attempts = 0;
    const isActivelyCompiling = Boolean(newsData.compiling);
    const pollIntervalMs = isActivelyCompiling ? 2000 : 15000;
    const maxAttempts = isActivelyCompiling ? 16 : 10;

    const timer = setInterval(async () => {
      if (cancelled || isAppDiscontinued()) return;
      attempts++;
      if (attempts > maxAttempts) {
        clearInterval(timer);
        return;
      }
      try {
        const response = await fetch(`/api/news?_t=${Date.now()}`, {
          cache: "no-store",
          credentials: "include",
          redirect: "follow",
          headers: { "Cache-Control": "no-cache" }
        });
        if (isUnpublishResponse(response)) {
          clearInterval(timer);
          await evaluateKillSwitch();
          return;
        }
        if (!response.ok) return;
        const data = (await response.json()) as DashboardData;
        if (!cancelled && data && data.topics) {
          if (!data.isFallback && !data.compiling) {
            applyOrDeferNewsUpdate(data);
            clearInterval(timer);
          } else if (isActivelyCompiling && !data.compiling) {
            applyOrDeferNewsUpdate(data);
            clearInterval(timer);
          }
        }
      } catch {
        // Ignore transient network poll error
      }
    }, pollIntervalMs);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isKillSwitchReady, isDiscontinued, newsData?.isFallback, newsData?.compiling]);

  // Silently re-sync news when reopening/resuming the app after idle time or across day boundaries
  useEffect(() => {
    if (!isKillSwitchReady || isDiscontinued) return;

    const checkAndSyncStaleData = () => {
      if (isAppDiscontinued()) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      if (!newsData) {
        fetchNews(true);
        return;
      }
      const todayUtc = new Date().toISOString().slice(0, 10);
      const dataDate = newsData.lastUpdated ? newsData.lastUpdated.slice(0, 10) : "";
      const ageMs = newsData.lastUpdated ? Date.now() - new Date(newsData.lastUpdated).getTime() : Infinity;
      const isStale = dataDate !== todayUtc || ageMs > 2 * 60 * 60 * 1000 || Boolean(newsData.isFallback) || Boolean(newsData.compiling);
      if (isStale) {
        fetchNews(true);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        checkAndSyncStaleData();
      }
    };
    const handlePageShow = () => {
      checkAndSyncStaleData();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pageshow", handlePageShow);
    window.addEventListener("online", checkAndSyncStaleData);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pageshow", handlePageShow);
      window.removeEventListener("online", checkAndSyncStaleData);
    };
  }, [isKillSwitchReady, isDiscontinued, newsData?.lastUpdated, newsData?.isFallback, newsData?.compiling]);

  // Handle Android Hardware & Gesture Back Navigation (History API synchronization)
  useEffect(() => {
    // Initialize base history state on mount if absent
    if (typeof window !== "undefined" && (!window.history.state || !window.history.state.view)) {
      window.history.replaceState(
        {
          view: isWelcomeScreen ? "welcome" : "dashboard",
          section: selectedTopic,
          articleId: selectedEventId,
        },
        ""
      );
    }

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (state && state.view) {
        if (state.view === "welcome") {
          setIsWelcomeScreen(true);
          setActiveView("dashboard");
          setSelectedTopic(null);
          setSelectedEventId(null);
          setSelectedEvent(null);
        } else if (state.view === "dashboard" || state.view === "front") {
          setIsWelcomeScreen(false);
          setActiveView("dashboard");
          setSelectedTopic(null);
          setSelectedEventId(null);
          setSelectedEvent(null);
        } else if (state.view === "topic") {
          setIsWelcomeScreen(false);
          setActiveView("topic");
          setSelectedTopic(state.section || null);
          setSelectedEventId(null);
          setSelectedEvent(null);
        } else if (state.view === "detail") {
          setIsWelcomeScreen(false);
          setActiveView("detail");
          setSelectedTopic(state.section || null);
          setSelectedEventId(state.articleId || null);
          setSelectedEvent(state.article || null);
        }
      } else {
        // Fallback to front page if state is empty/root
        setIsWelcomeScreen(false);
        setActiveView("dashboard");
        setSelectedTopic(null);
        setSelectedEventId(null);
        setSelectedEvent(null);
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Handle entering from welcome page: instant entry if today's verified live AI edition is already ready;
  // otherwise hold on "Preparing Latest Facts" and poll GET /api/news every ~1.5s up to 45s ONLY while
  // the server is actively compiling (exiting immediately if compilation finishes early with a fallback).
  const handleEnterWelcome = async () => {
    if (isWelcomeRefreshing || isAppDiscontinued()) return;

    const currentData = newsDataRef.current;
    const isLiveReady = Boolean(
      currentData && currentData.topics && !currentData.isFallback && !currentData.compiling && !currentData.aiDegraded
    );

    if (!isLiveReady) {
      setIsWelcomeRefreshing(true);
      const MAX_WAIT_MS = 45000;
      const POLL_INTERVAL_MS = 1500;
      const deadline = Date.now() + MAX_WAIT_MS;

      try {
        while (Date.now() < deadline) {
          if (isAppDiscontinued()) return;

          const remainingBeforeFetch = deadline - Date.now();
          if (remainingBeforeFetch <= 0) break;

          try {
            const response = await fetch(`/api/news?_t=${Date.now()}`, {
              cache: "no-store",
              credentials: "include",
              redirect: "follow",
              headers: { "Cache-Control": "no-cache" },
              signal: AbortSignal.timeout(Math.min(8000, remainingBeforeFetch))
            });

            if (isUnpublishResponse(response)) {
              await evaluateKillSwitch();
              if (isAppDiscontinued()) return;
            } else if (response.ok) {
              const data = (await response.json()) as DashboardData;
              if (data && data.topics) {
                applyOrDeferNewsUpdate(data);
                if (!data.isFallback && !data.compiling) {
                  break;
                }
                // Exit loading screen right away if server finished early with a degraded/fallback result
                if (data.compiling === false) {
                  break;
                }
              }
            }
          } catch {
            // Re-check service connection if offline/errored, otherwise continue polling within 45s ceiling
            if (typeof navigator !== "undefined" && navigator.onLine === false) {
              await evaluateKillSwitch();
              return;
            }
          }

          const remainingAfterFetch = deadline - Date.now();
          if (remainingAfterFetch <= 0) break;
          await new Promise((resolve) => setTimeout(resolve, Math.min(POLL_INTERVAL_MS, remainingAfterFetch)));
        }
      } finally {
        setIsWelcomeRefreshing(false);
      }
    }

    if (isAppDiscontinued()) return;

    setIsWelcomeScreen(false);
    try {
      window.history.pushState({ view: "dashboard", section: null, articleId: null }, "");
    } catch {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Helper: Retrieve active topic and event from session-shuffled display data
  const getActiveTopicData = (): TopicData | null => {
    if (!displayNewsData || !selectedTopic) return null;
    return displayNewsData.topics[selectedTopic] || null;
  };

  const getActiveEventData = (): NewsEvent | null => {
    if (selectedEvent) return selectedEvent;
    const topic = getActiveTopicData();
    if (!topic || !selectedEventId) return null;
    return topic.events.find((e) => e.id === selectedEventId) || null;
  };

  // Compile a flat list of all events for highlights/tickers
  const getAllEvents = (): { topicName: string; event: NewsEvent }[] => {
    if (!displayNewsData) return [];
    const list: { topicName: string; event: NewsEvent }[] = [];
    Object.keys(displayNewsData.topics).forEach((topicName) => {
      const topic = displayNewsData.topics[topicName];
      topic.events.forEach((event) => {
        list.push({ topicName, event });
      });
    });
    return list;
  };

  const allEvents = getAllEvents();
  const editorialSpotlight = allEvents[0] || null; // Choose the very first item as main story

  // Navigate to top of page on state transitions with History API synchronization
  const handleNavigateToTopic = (topicName: string) => {
    setSelectedTopic(topicName);
    setSelectedEventId(null);
    setSelectedEvent(null);
    setActiveView("topic");
    try {
      window.history.pushState(
        { view: "topic", section: topicName, articleId: null },
        ""
      );
    } catch {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleNavigateToDetail = (topicName: string, event: NewsEvent) => {
    setSelectedTopic(topicName);
    setSelectedEventId(event.id);
    setSelectedEvent(event);
    setActiveView("detail");
    try {
      window.history.pushState(
        { view: "detail", section: topicName, articleId: event.id, article: event },
        ""
      );
    } catch {}
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackToDashboard = () => {
    if (
      typeof window !== "undefined" &&
      window.history.state &&
      window.history.state.view &&
      window.history.state.view !== "dashboard" &&
      window.history.state.view !== "front"
    ) {
      window.history.back();
    } else {
      setActiveView("dashboard");
      setSelectedTopic(null);
      setSelectedEventId(null);
      setSelectedEvent(null);
      try {
        window.history.replaceState({ view: "dashboard", section: null, articleId: null }, "");
      } catch {}
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleBackToTopic = () => {
    if (
      typeof window !== "undefined" &&
      window.history.state &&
      window.history.state.view === "detail"
    ) {
      window.history.back();
    } else {
      setActiveView("topic");
      setSelectedEventId(null);
      setSelectedEvent(null);
      try {
        window.history.replaceState({ view: "topic", section: selectedTopic, articleId: null }, "");
      } catch {}
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  // Custom visual descriptions for topics to enrich minimalist look
  const getTopicMeta = (name: string) => {
    switch (name) {
      case "Politics & Government":
        return { desc: "Legislative acts, world leadership, and public policies.", num: "SEC. I" };
      case "Business & Economy":
        return { desc: "Market index updates, financial assets, and industrial growth.", num: "SEC. II" };
      case "Science & Technology":
        return { desc: "Quantum computers, machine learning, and space flight.", num: "SEC. III" };
      case "Health & Medicine":
        return { desc: "Clinical studies, pharmaceutical breakthroughs, and wellness.", num: "SEC. IV" };
      case "Sports":
        return { desc: "Championship results, speed records, and athletic honors.", num: "SEC. V" };
      case "Entertainment & Culture":
        return { desc: "Cinematic arts, museum reviews, and literary accolades.", num: "SEC. VI" };
      case "Environment & Climate":
        return { desc: "Solar generation, conservation programs, and ecological state.", num: "SEC. VII" };
      case "Crime & Justice":
        return { desc: "Court hearings, cyber indictments, and legal precedents.", num: "SEC. VIII" };
      case "World & Local News":
        return { desc: "Municipal architectures, regional transport, and global aid.", num: "SEC. IX" };
      default:
        return { desc: "Recent news updates and reports from reporters.", num: "SEC. X" };
    }
  };

  // Daily Summary News: randomly pick 1 article from all sections (re-rollable on demand)
  const dailySummaryStories = useMemo<DailySummaryStory[]>(() => {
    if (!displayNewsData || !displayNewsData.topics) return [];
    const topicEntries = (Object.entries(displayNewsData.topics) as [string, TopicData][]).filter(
      ([, topic]) => topic && Array.isArray(topic.events) && topic.events.length > 0
    );
    if (topicEntries.length === 0) return [];

    const rollSeed = hashString(`${sessionSeed}_daily_summary_${dailySummaryRoll}`);
    const pickedTopics = shuffleArrayWithSeed(topicEntries, rollSeed).slice(0, 1);
    const prng = mulberry32(rollSeed ^ 0x9e3779b9);

    return pickedTopics.map(([topicKey, topic]) => {
      const idx = Math.floor(prng() * topic.events.length);
      const event = topic.events[idx] || topic.events[0];
      const meta = getTopicMeta(topicKey);
      const urlRef = event.sourceUrl || event.source_url;
      return {
        topicKey,
        sectionNum: meta.num,
        sectionLabel: topic.buttonLabel,
        event,
        dateFormatted: formatReportDate(event.date, urlRef),
        directUrl: getDirectArticleUrl(event.title, urlRef, event.publisher),
        whenFormatted: formatWhen(event.fiveWs.when, event.date, urlRef),
      };
    });
  }, [displayNewsData, sessionSeed, dailySummaryRoll]);

  // Hold main UI render until mount-time live handshake verification finishes
  if (killSwitchState === "checking") {
    return (
      <div
        aria-busy="true"
        className="fixed inset-0 min-h-screen w-full bg-[#faf9f6] text-[#1a1a1a]"
      />
    );
  }

  // Permanent Archival Decommission Screen (Terminal Lock)
  if (killSwitchState === "discontinued") {
    return (
      <main
        role="alert"
        aria-live="assertive"
        className="fixed inset-0 z-[999999] min-h-screen w-full bg-[#faf9f6] text-[#1a1a1a] flex flex-col items-center justify-center p-6 text-center select-none"
      >
        <div className="max-w-lg w-full border-2 border-[#1a1a1a] bg-white p-8 sm:p-10 shadow-[6px_6px_0px_#1a1a1a] space-y-5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-[#9e2a2b]">
            ARCHIVAL DISPATCH &bull; PUBLIC PRESS RECORD
          </div>
          <div className="w-12 h-1 bg-[#1a1a1a] mx-auto"></div>
          <h1 className="font-serif text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#1a1a1a] leading-tight">
            Notice of Retirement
          </h1>
          <div className="w-16 h-0.5 bg-[#1a1a1a] mx-auto"></div>
          <p className="font-serif text-sm sm:text-base text-gray-800 leading-relaxed border-y border-gray-200 py-5">
            {RETIREMENT_NOTICE_TEXT}
          </p>
          <p className="font-mono text-[11px] text-gray-500 uppercase tracking-widest font-semibold">
            {decommissionReason || "SERVICE CONCLUDED"} &bull; LOCAL STORAGE &amp; CACHES PURGED
          </p>
        </div>
      </main>
    );
  }

  // Fail-Closed Connection Gate (blocks offline/cached access whenever server cannot be verified)
  if (killSwitchState === "offline") {
    return (
      <main
        role="status"
        aria-live="polite"
        className="fixed inset-0 z-[999998] min-h-screen w-full bg-[#faf9f6] text-[#1a1a1a] flex flex-col items-center justify-center p-6 text-center select-none"
      >
        <div className="max-w-lg w-full border-2 border-[#1a1a1a] bg-white p-8 sm:p-10 shadow-[6px_6px_0px_#1a1a1a] space-y-5">
          <div className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-gray-500">
            SERVICE VERIFICATION REQUIRED
          </div>
          <div className="w-12 h-1 bg-[#1a1a1a] mx-auto"></div>
          <h1 className="font-serif text-2xl sm:text-3xl font-black uppercase tracking-tight text-[#1a1a1a] leading-tight">
            Connection Required to Verify Service
          </h1>
          <div className="w-16 h-0.5 bg-[#1a1a1a] mx-auto"></div>
          <p className="font-serif text-sm sm:text-base text-gray-800 leading-relaxed border-y border-gray-200 py-5">
            An active internet connection is required to verify that FACTS is currently published and available. Please reconnect to the internet and try again.
          </p>
          <button
            type="button"
            onClick={handleRetryConnection}
            disabled={isRetryingConnection}
            className="w-full sm:w-auto min-w-[220px] px-6 py-3 bg-[#1a1a1a] text-[#faf9f6] font-mono text-xs sm:text-sm font-bold uppercase tracking-wider border-2 border-[#1a1a1a] shadow-[3px_3px_0px_#1a1a1a] hover:bg-black active:scale-95 transition-all cursor-pointer disabled:opacity-60"
          >
            {isRetryingConnection ? "Verifying Connection..." : "Retry Connection"}
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-[#faf9f6] text-[#1a1a1a] selection:bg-[#1a1a1a] selection:text-[#faf9f6] font-sans relative">
      
      {/* Toast Alert System - Clean popup triggers */}
      <div className="fixed top-4 right-4 z-50 max-w-sm w-full space-y-3 pointer-events-none">
        <AnimatePresence>
          {toasts.map((toast) => (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9, y: 10 }}
              transition={{ type: "spring", stiffness: 350, damping: 25 }}
              className={`pointer-events-auto p-4 border-2 border-black bg-white shadow-[4px_4px_0px_0px_#000] flex items-start gap-3 relative overflow-hidden`}
            >
              {toast.type === "error" ? (
                <div className="bg-red-50 text-red-700 p-1.5 border border-red-200 shrink-0">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                </div>
              ) : toast.type === "success" ? (
                <div className="bg-emerald-50 text-emerald-700 p-1.5 border border-emerald-200 shrink-0">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                </div>
              ) : (
                <div className="bg-blue-50 text-blue-700 p-1.5 border border-blue-200 shrink-0">
                  <Activity className="w-5 h-5 shrink-0" />
                </div>
              )}

              <div className="flex-1 space-y-1">
                <div className="text-xs font-mono font-bold uppercase tracking-wider text-gray-500">
                  {toast.type === "error" ? "CRITICAL BULLETIN" : "SYSTEM MESSAGE"}
                </div>
                <p className="text-xs font-serif font-semibold leading-relaxed text-gray-900">
                  {toast.message}
                </p>
              </div>

              <button
                onClick={() => removeToast(toast.id)}
                className="text-gray-400 hover:text-black transition-colors shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Red line indicator for Rate Limits */}
              {toast.type === "error" && (
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-red-600 animate-[shrink_7000ms_linear]"></div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* WELCOME PAGE (Requirement 2 & 5): In a blank, blurred page, the app name "Facts" appears, with "Get the latest facts!" button */}
      {isWelcomeScreen ? (
        <div className="min-h-screen w-full relative flex flex-col items-center justify-center p-6 bg-[#faf9f6] text-[#1a1a1a] select-none overflow-hidden">
          {/* Frosted blurred layer creating the blank, blurred look */}
          <div className="absolute inset-0 bg-[#faf9f6]/85 backdrop-blur-2xl z-10" />

          {/* Faint subtle gridlines beneath blur */}
          <div className="absolute inset-0 opacity-[0.05] bg-[radial-gradient(#1a1a1a_1px,transparent_1px)] [background-size:24px_24px] pointer-events-none" />

          {/* Central Welcome Card */}
          <div className="relative z-20 max-w-lg w-full text-center flex flex-col items-center justify-center">
            {isWelcomeRefreshing ? (
              /* While preparing: blurred page with refreshing notice (Requirement 5) */
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                className="max-w-md w-full border-2 border-[#1a1a1a] bg-[#faf9f6] p-8 shadow-[6px_6px_0px_#1a1a1a] space-y-5"
              >
                <div className="w-12 h-12 border-3 border-[#1a1a1a] border-t-transparent rounded-full animate-spin mx-auto"></div>
                <h3 className="font-serif text-3xl font-black uppercase tracking-tight text-[#1a1a1a]">
                  Preparing Latest Facts
                </h3>
                <div className="w-16 h-0.5 bg-[#1a1a1a] mx-auto"></div>

                {/* Text box: Fetching & Verifying Up-To-Date Reports */}
                <div className="border-2 border-[#1a1a1a] bg-white px-4 py-3 shadow-[3px_3px_0px_#1a1a1a]">
                  <p className="font-mono text-xs sm:text-sm text-[#1a1a1a] uppercase tracking-wider font-bold">
                    Fetching &amp; Verifying Up-To-Date Reports
                  </p>
                </div>

                {/* Text box: Updating reports across all sections... */}
                <div className="border-2 border-[#1a1a1a] bg-[#f4f2ec] px-4 py-3 shadow-[3px_3px_0px_#1a1a1a]">
                  <p className="font-mono text-xs sm:text-sm text-gray-800 tracking-normal font-medium">
                    Updating live reports across all sections. Fresh loads typically take 15&ndash;30 seconds (up to 45 seconds during a cold start).
                  </p>
                </div>
              </motion.div>
            ) : (
              /* Initial Welcome View */
              <div className="space-y-8 w-full flex flex-col items-center">
                {/* The app name "Facts" */}
                <div className="space-y-4">
                  <h1 
                    className="font-serif text-7xl sm:text-8xl md:text-9xl font-black uppercase tracking-tight text-[#1a1a1a] select-none leading-none"
                    style={{ letterSpacing: "-0.04em" }}
                  >
                    Facts
                  </h1>
                  <div className="w-24 h-1 bg-[#1a1a1a] mx-auto"></div>
                </div>

                {/* The button: "Get the latest facts!" */}
                <div className="pt-2 flex flex-col items-center gap-4 w-full">
                  <button
                    type="button"
                    onClick={handleEnterWelcome}
                    className="w-full sm:w-auto min-w-[280px] px-8 py-4.5 bg-[#1a1a1a] text-[#faf9f6] font-mono text-sm sm:text-base font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-3 border-2 border-[#1a1a1a] shadow-[4px_4px_0px_#1a1a1a] hover:bg-black hover:shadow-[6px_6px_0px_#1a1a1a] active:scale-95 cursor-pointer"
                  >
                    <span>Get the latest facts!</span>
                    <ChevronRight className="w-5 h-5 shrink-0" />
                  </button>

                  {/* Install App as standalone PWA */}
                  <div className="pt-2">
                    <PWAInstallButton variant="welcome" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : isMobileViewport && !loading && displayNewsData && (activeView === "topic" || activeView === "detail") ? (
        /* MOBILE-ONLY 9:16 FULL-VIEWPORT EDITORIAL STAGE (POST-INDEX TOPIC & 5W1H VIEWS) */
        <div className="h-[100dvh] w-full overflow-hidden bg-[#f2efe8] flex items-center justify-center">
          <div className="w-full h-full max-w-[calc(100dvh*9/16)] bg-[#faf9f6] flex flex-col overflow-hidden">
            <AnimatePresence mode="wait">
              {/* VIEW 2 (MOBILE 9:16): TOPIC REPORTS PAGE */}
              {activeView === "topic" && selectedTopic && (
                <motion.div
                  key={`mobile-topic-stage-${selectedTopic}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex-1 min-h-0 flex flex-col px-3.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] gap-2.5"
                >
                  {/* Compact Top Navigation Bar */}
                  <header className="shrink-0 h-10 flex items-center justify-between gap-2 border-b-2 border-[#1a1a1a]">
                    <button
                      type="button"
                      onClick={handleBackToDashboard}
                      className="min-h-[40px] inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider text-gray-800 hover:text-black transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                      <span>INDEX</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleBackToDashboard();
                        setIsWelcomeScreen(true);
                      }}
                      className="font-serif text-lg font-black uppercase tracking-tight text-[#1a1a1a] cursor-pointer"
                      title="Return to Welcome Screen"
                    >
                      FACTS
                    </button>

                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-[#9e2a2b] shrink-0">
                      {getTopicMeta(selectedTopic).num}
                    </span>
                  </header>

                  {/* Compact Single-Row Topic Switcher */}
                  <nav
                    aria-label="Topic sections"
                    className="shrink-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
                  >
                    {Object.keys(displayNewsData.topics).map((topicKey) => {
                      const isCurrent = topicKey === selectedTopic;
                      const tData = displayNewsData.topics[topicKey];
                      return (
                        <button
                          key={topicKey}
                          type="button"
                          aria-pressed={isCurrent}
                          onClick={() => handleNavigateToTopic(topicKey)}
                          className={`shrink-0 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                            isCurrent
                              ? "bg-[#1a1a1a] text-[#faf9f6] border-[#1a1a1a]"
                              : "bg-white text-gray-700 border-gray-300 hover:border-[#1a1a1a] hover:text-black"
                          }`}
                        >
                          {tData.buttonLabel}
                        </button>
                      );
                    })}
                  </nav>

                  {/* Compact Topic Masthead */}
                  <div className="shrink-0 text-center pb-2 border-b border-[#1a1a1a]/25">
                    <h2 className="font-serif text-xl font-black tracking-tight uppercase text-gray-900 leading-tight truncate">
                      {selectedTopic}
                    </h2>
                    <p className="font-serif text-[11px] italic text-gray-600 mt-0.5 truncate">
                      {getTopicMeta(selectedTopic).desc}
                    </p>
                  </div>

                  {/* Swipeable 9:16 Report Title Cards */}
                  <ReportCardDeck
                    mobileNineSixteen
                    topicKey={selectedTopic}
                    reports={(getActiveTopicData()?.events || []).map((event, index) => ({
                      id: `${event.id}-${event.sourceUrl || event.title}`,
                      index,
                      title: event.title,
                      publisher: event.publisher,
                      dateFormatted: formatReportDate(event.date, event.sourceUrl || event.source_url),
                      directUrl: getDirectArticleUrl(
                        event.title,
                        event.sourceUrl || event.source_url,
                        event.publisher
                      ),
                      event,
                    }))}
                    onSelectReport={(event) => handleNavigateToDetail(selectedTopic, event)}
                  />
                </motion.div>
              )}

              {/* VIEW 3 (MOBILE 9:16): EVENT 5W1H DETAIL PAGE */}
              {activeView === "detail" && selectedTopic && selectedEventId && getActiveEventData() && (
                <motion.div
                  key={`mobile-detail-stage-${selectedTopic}-${selectedEventId}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="flex-1 min-h-0 flex flex-col px-3.5 pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] gap-2.5"
                >
                  {/* Compact Top Navigation Bar */}
                  <header className="shrink-0 h-10 flex items-center justify-between gap-2 border-b-2 border-[#1a1a1a]">
                    <button
                      type="button"
                      onClick={handleBackToTopic}
                      className="min-h-[40px] inline-flex items-center gap-1 font-mono text-[11px] font-bold uppercase tracking-wider text-gray-800 hover:text-black transition-colors cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                      <span>REPORTS</span>
                    </button>

                    <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-gray-600 truncate text-center">
                      {selectedTopic}
                    </span>

                    <button
                      type="button"
                      onClick={handleBackToDashboard}
                      className="min-h-[40px] inline-flex items-center font-mono text-[10px] font-bold uppercase tracking-wider text-gray-600 hover:text-black transition-colors cursor-pointer shrink-0"
                    >
                      INDEX
                    </button>
                  </header>

                  {/* Compact Auto-Fitting Article Headline + Unboxed Metadata */}
                  <div className="shrink-0 pb-2 border-b border-[#1a1a1a]/25 space-y-1.5">
                    <div className="h-[62px] w-full">
                      <AutoFitText
                        text={getActiveEventData()?.title || ""}
                        sizes={DETAIL_HEADLINE_LADDER}
                        className="font-serif font-black tracking-tight text-gray-900 text-center"
                        containerClassName="items-center justify-center"
                        as="h3"
                      />
                    </div>
                    <div className="flex items-center justify-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-gray-600 truncate">
                      <span className="text-[#9e2a2b] font-bold shrink-0">
                        {formatReportDate(
                          getActiveEventData()?.date,
                          getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url
                        )}
                      </span>
                      <span className="text-gray-400">&middot;</span>
                      <span className="truncate font-semibold text-gray-800">
                        {getActiveEventData()?.publisher
                          ? getActiveEventData()?.publisher?.toUpperCase()
                          : "VERIFIED WIRE"}
                      </span>
                      <span className="text-gray-300 shrink-0">&middot;</span>
                      <FiveWTextExport
                        compact
                        data={{
                          title: getActiveEventData()?.title || "",
                          dateFormatted: formatReportDate(
                            getActiveEventData()?.date,
                            getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url
                          ),
                          publisher: getActiveEventData()?.publisher,
                          sourceUrl: getDirectArticleUrl(
                            getActiveEventData()?.title || "",
                            getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url,
                            getActiveEventData()?.publisher
                          ),
                          who: getActiveEventData()?.fiveWs.who || "",
                          what: getActiveEventData()?.fiveWs.what || "",
                          where: getActiveEventData()?.fiveWs.where || "",
                          when: formatWhen(
                            getActiveEventData()?.fiveWs.when,
                            getActiveEventData()?.date,
                            getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url
                          ),
                          why: getActiveEventData()?.fiveWs.why || "",
                          how: getActiveEventData()?.fiveWs.how || "",
                        }}
                      />
                    </div>
                  </div>

                  {/* Swipeable 9:16 5W1H Summary Title Cards */}
                  <FiveWCardDeck
                    mobileNineSixteen
                    eventKey={`${selectedTopic}-${getActiveEventData()?.id || selectedEventId}`}
                    cards={[
                      {
                        key: "who",
                        label: "WHO",
                        subtitle: "Subject Entity",
                        value: getActiveEventData()?.fiveWs.who || "",
                      },
                      {
                        key: "what",
                        label: "WHAT",
                        subtitle: "Incident & Action",
                        value: getActiveEventData()?.fiveWs.what || "",
                      },
                      {
                        key: "where",
                        label: "WHERE",
                        subtitle: "Location & Facility",
                        value: getActiveEventData()?.fiveWs.where || "",
                      },
                      {
                        key: "when",
                        label: "WHEN",
                        subtitle: "Timeline & News Cycle",
                        value: formatWhen(
                          getActiveEventData()?.fiveWs.when,
                          getActiveEventData()?.date,
                          getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url
                        ),
                      },
                      {
                        key: "why",
                        label: "WHY",
                        subtitle: "Motive & Objective",
                        value: getActiveEventData()?.fiveWs.why || "",
                      },
                      {
                        key: "how",
                        label: "HOW",
                        subtitle: "Mechanism & Means",
                        value: getActiveEventData()?.fiveWs.how || "",
                      },
                    ]}
                  />

                  {/* Bottom Thumb-Zone Direct Source Citation CTA */}
                  <div className="shrink-0 pt-0.5">
                    <a
                      href={getDirectArticleUrl(
                        getActiveEventData()?.title || "",
                        getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url,
                        getActiveEventData()?.publisher
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[42px] py-2.5 px-4 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black transition-colors font-mono text-[11px] font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                      title="Read original reporting directly on publisher website"
                    >
                      <span>READ FULL STORY DIRECTLY</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      ) : (
        /* MAIN DASHBOARD CONTENT (DESKTOP/TABLET FULL UI + MOBILE FRONT PAGE) */
        <div className="max-w-7xl mx-auto px-4 md:px-8 pb-16">
          
          {/* Newspaper Header */}
          <header className="pt-8 pb-4 text-center">
            {/* Main Masthead Title: Click to return to welcome page */}
            <h1 
              role="button"
              tabIndex={0}
              aria-label="Return to Welcome Screen"
              onClick={() => {
                handleBackToDashboard();
                setIsWelcomeScreen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleBackToDashboard();
                  setIsWelcomeScreen(true);
                }
              }}
              className="interactive-card clickable-headline font-serif text-5xl md:text-7xl lg:text-8xl font-bold tracking-tight uppercase cursor-pointer hover:opacity-90 active:scale-[0.99] transition-all duration-300 select-none pb-2 pt-1 font-black"
              style={{ letterSpacing: "-0.04em" }}
              title="Return to Welcome Screen"
            >
              FACTS
            </h1>

            {/* Date & Dispatch Bar */}
            <div className="relative border-t-2 border-b-2 border-[#1a1a1a] py-2.5 my-3 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-0 text-xs font-mono uppercase tracking-wider text-gray-800">
              {activeView === "dashboard" && !loading && dailySummaryStories.length > 0 && (
                <div className="sm:absolute sm:left-0 flex items-center">
                  <DailySummaryVideoModal
                    todayDate={todayDate}
                    stories={dailySummaryStories}
                    onShuffle={() => setDailySummaryRoll((r) => r + 1)}
                  />
                </div>
              )}

              <div className="flex items-center justify-center gap-2 font-serif text-sm md:text-base tracking-widest font-bold text-center">
                <Calendar className="w-4 h-4 text-[#1a1a1a] shrink-0" />
                <span>{todayDate}</span>
              </div>

              <div className="sm:absolute sm:right-0 flex items-center">
                <PWAInstallButton variant="header" />
              </div>
            </div>
            <hr className="border-[#1a1a1a] opacity-25" />
          </header>

        {/* Global Loading Spinner */}
        <AnimatePresence mode="wait">
          {loading ? (
            <motion.div
              key="loading-screen"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="py-24 text-center flex flex-col items-center justify-center min-h-[40vh]"
            >
              <div className="w-12 h-12 border-2 border-[#1a1a1a] border-t-transparent rounded-full animate-spin mb-6"></div>
              <p className="font-serif text-xl italic tracking-wide text-gray-700">
                Setting printing plates and formatting digests...
              </p>
              <p className="font-mono text-xs text-gray-500 mt-2 tracking-wider">
                FETCHING UNBLOCKED HEADLINES FROM OPEN WIRE
              </p>
            </motion.div>
          ) : (
            <motion.main
              key={activeView}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="mt-6"
            >
              
              {/* VIEW 1: MAIN DASHBOARD */}
              {activeView === "dashboard" && displayNewsData && (
                <div className="space-y-12">
                  
                  {/* Topics Section */}
                  <div className="space-y-6">
                    <div className="text-center">
                      <span className="font-mono text-xs tracking-[0.2em] uppercase font-bold text-gray-500">
                        SELECT A DIRECTORY COLUMN BELOW
                      </span>
                      <h3 className="font-serif text-2xl md:text-3xl font-bold tracking-tight mt-1">
                        News Topic Index
                      </h3>
                      <div className="w-16 h-1 bg-[#1a1a1a] mx-auto mt-2"></div>
                    </div>

                    {/* Grid of 9 required topics */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 pt-4">
                      {Object.keys(displayNewsData.topics).map((topicKey) => {
                        const topic = displayNewsData.topics[topicKey];
                        const meta = getTopicMeta(topicKey);
                        const firstEvent = topic.events[0];
                        const firstEventTitle = firstEvent?.title || "Latest Briefs Inside";

                        return (
                          <div
                            key={topicKey}
                            role="button"
                            tabIndex={0}
                            aria-label={`Open topic section: ${topic.buttonLabel}`}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                handleNavigateToTopic(topicKey);
                              }
                            }}
                            onClick={() => handleNavigateToTopic(topicKey)}
                            className="interactive-card bg-white border border-[#1a1a1a] p-6 hover:shadow-md transition-all duration-300 flex flex-col justify-between cursor-pointer group active:bg-[#fcfbf9]"
                          >
                            <div className="space-y-4">
                              {/* Topic Header: Code/Section */}
                              <div className="flex items-center justify-between font-mono text-[11px] text-gray-500 border-b border-gray-200 pb-2">
                                <span>{meta.num}</span>
                                <span className="font-bold text-gray-700 tracking-widest uppercase">
                                  {topic.events.length} STORIES
                                </span>
                              </div>

                              {/* Topic Button Label: Max 3 words */}
                              <div className="space-y-2">
                                <h4 className="clickable-headline font-serif text-2xl font-extrabold tracking-tight group-hover:underline text-gray-900 group-hover:text-black">
                                  {topic.buttonLabel}
                                </h4>
                                <p className="text-xs text-gray-600 font-serif leading-relaxed line-clamp-2">
                                  {meta.desc}
                                </p>
                              </div>
                            </div>

                            {/* Preview section */}
                            <div className="mt-6 pt-4 border-t border-gray-100 space-y-3">
                              <div className="flex items-center justify-between font-mono text-[9px] font-bold tracking-widest uppercase">
                                <span className="text-[#9e2a2b]">LATEST &bull; {formatReportDate(firstEvent?.date, firstEvent?.sourceUrl || firstEvent?.source_url)}</span>
                                {firstEvent?.publisher && (
                                  <span className="text-gray-500 font-semibold lowercase tracking-normal">
                                    via {firstEvent.publisher}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center justify-between text-xs font-serif font-medium text-gray-800 italic group-hover:text-black">
                                <span className="clickable-headline line-clamp-1">{firstEventTitle}</span>
                                <ChevronRight className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-1" />
                              </div>

                              {firstEvent && (
                                <div className="pt-1">
                                  <a
                                    href={getDirectArticleUrl(firstEvent.title, firstEvent.sourceUrl || firstEvent.source_url, firstEvent.publisher)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="w-full py-2 px-3 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black font-mono text-[10px] font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 rounded-sm shadow-sm transition-all cursor-pointer"
                                    title="Read original reporting directly on publisher website"
                                  >
                                    <span>READ FULL STORY DIRECTLY</span>
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Footnote */}
                  <div className="border-t-2 border-[#1a1a1a] pt-8 text-center text-xs font-mono text-gray-500 space-y-1">
                    <div>FACTS BULLETINS &middot; ON-DEMAND WIRE DISPATCH</div>
                    <div>DATA PROTECTED &middot; NO TRACKING COOKIES &middot; EPHEMERAL FACTUAL INDEX</div>
                  </div>

                </div>
              )}

              {/* VIEW 2: TOPIC EVENTS PAGE */}
              {activeView === "topic" && selectedTopic && (
                <div className="space-y-8">
                  {/* Navigation breadcrumbs */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1a1a1a] pb-4">
                    <button
                      onClick={handleBackToDashboard}
                      className="inline-flex items-center gap-1.5 font-mono text-xs font-bold uppercase tracking-wider text-gray-700 hover:text-black transition-colors cursor-pointer"
                    >
                      <ArrowLeft className="w-4 h-4" /> RETURN TO FRONT PAGE
                    </button>
                    <span className="font-mono text-xs uppercase text-gray-500">
                      NEWS DIRECTORY &nbsp;/&nbsp; {selectedTopic}
                    </span>
                  </div>

                  {/* Topic Navigation Pills */}
                  <nav aria-label="Topic navigation pills" className="flex items-center gap-2 overflow-x-auto pb-2 pt-1 no-scrollbar" style={{ scrollbarWidth: "thin" }}>
                    <span className="font-mono text-[10px] text-gray-500 font-bold uppercase tracking-wider shrink-0">
                      SECTIONS:
                    </span>
                    {Object.keys(displayNewsData.topics).map((topicKey) => {
                      const isCurrent = topicKey === selectedTopic;
                      const tData = displayNewsData.topics[topicKey];
                      return (
                        <div
                          key={topicKey}
                          role="button"
                          tabIndex={0}
                          aria-label={`Navigate to section: ${tData.buttonLabel}`}
                          aria-pressed={isCurrent}
                          onClick={() => handleNavigateToTopic(topicKey)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.preventDefault();
                              handleNavigateToTopic(topicKey);
                            }
                          }}
                          className={`interactive-card clickable-headline shrink-0 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider border transition-all cursor-pointer ${
                            isCurrent
                              ? "bg-[#1a1a1a] text-[#faf9f6] border-[#1a1a1a] shadow-xs"
                              : "bg-white text-gray-700 border-gray-300 hover:border-black hover:text-black hover:bg-gray-50"
                          }`}
                        >
                          {tData.buttonLabel}
                        </div>
                      );
                    })}
                  </nav>

                  {/* Topic Title Masthead */}
                  <div className="text-center py-6 border-b border-[#1a1a1a] border-double">
                    <h2 className="font-serif text-4xl md:text-6xl font-black tracking-tight uppercase text-gray-900 mt-2">
                      {selectedTopic}
                    </h2>
                    <p className="font-serif text-sm md:text-base italic text-gray-600 mt-3 max-w-2xl mx-auto">
                      {getTopicMeta(selectedTopic).desc}
                    </p>
                  </div>

                  {/* Swipeable editorial title cards for topic reports */}
                  <div className="pt-2">
                    <ReportCardDeck
                      topicKey={selectedTopic}
                      reports={(getActiveTopicData()?.events || []).map((event, index) => ({
                        id: `${event.id}-${event.sourceUrl || event.title}`,
                        index,
                        title: event.title,
                        publisher: event.publisher,
                        dateFormatted: formatReportDate(event.date, event.sourceUrl || event.source_url),
                        directUrl: getDirectArticleUrl(
                          event.title,
                          event.sourceUrl || event.source_url,
                          event.publisher
                        ),
                        event,
                      }))}
                      onSelectReport={(event) => handleNavigateToDetail(selectedTopic, event)}
                    />
                  </div>

                  {/* Editorial Back Action */}
                  <div className="flex justify-center pt-8">
                    <button
                      onClick={handleBackToDashboard}
                      className="py-3 px-6 border-2 border-[#1a1a1a] font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#1a1a1a] hover:text-[#faf9f6] transition-all cursor-pointer active:scale-95"
                    >
                      RETURN TO FRONT PAGE
                    </button>
                  </div>
                </div>
              )}

              {/* VIEW 3: EVENT 5W1H DETAIL PAGE */}
              {activeView === "detail" && selectedTopic && selectedEventId && (
                <div className="space-y-8">
                  
                  {/* Breadcrumb Navigation */}
                  <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1a1a1a] pb-4">
                    <div className="flex gap-4">
                      <button
                        onClick={handleBackToTopic}
                        className="inline-flex items-center gap-1 font-mono text-xs font-bold uppercase tracking-wider text-gray-700 hover:text-black transition-colors cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> RETURN TO SECTION LIST
                      </button>
                      <span className="font-mono text-xs text-gray-300">|</span>
                      <button
                        onClick={handleBackToDashboard}
                        className="inline-flex items-center gap-1 font-mono text-xs font-medium uppercase tracking-wider text-gray-600 hover:text-black transition-colors cursor-pointer"
                      >
                        RETURN TO FRONT PAGE
                      </button>
                    </div>
                    <div className="font-mono text-xs uppercase text-gray-500">
                      ACTIVE DETAILED BRIEF &nbsp;/&nbsp; {selectedTopic}
                    </div>
                  </div>

                  {/* Main Event Article Title */}
                  {getActiveEventData() && (
                    <div className="max-w-4xl mx-auto space-y-8">
                      
                      <div className="text-center space-y-4">
                        {/* Event Title Headline */}
                        <h2 className="font-serif text-4xl md:text-5xl lg:text-6xl font-black tracking-tight leading-[1.05] text-gray-900 pt-2">
                          {getActiveEventData()?.title}
                        </h2>

                        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 text-xs font-mono text-gray-500 border-t border-b border-gray-200 py-2.5 max-w-xl mx-auto">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 animate-pulse text-red-600" /> DATE: {formatReportDate(getActiveEventData()?.date, getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url)}
                          </span>
                          <span className="hidden sm:inline">&bull;</span>
                          <span className="flex items-center gap-1">
                            <Globe className="w-3.5 h-3.5 text-blue-600" /> {getActiveEventData()?.publisher ? `SOURCE: ${getActiveEventData()?.publisher?.toUpperCase()}` : 'SOURCE: VERIFIED'}
                          </span>
                        </div>
                      </div>

                      {/* Swipeable 5W1H editorial title cards with auto-swipe option */}
                      <div className="space-y-6">
                        <FiveWCardDeck
                          eventKey={`${selectedTopic}-${getActiveEventData()?.id || selectedEventId}`}
                          cards={[
                            {
                              key: "who",
                              label: "WHO",
                              subtitle: "Subject Entity",
                              value: getActiveEventData()?.fiveWs.who || ""
                            },
                            {
                              key: "what",
                              label: "WHAT",
                              subtitle: "Incident & Action",
                              value: getActiveEventData()?.fiveWs.what || ""
                            },
                            {
                              key: "where",
                              label: "WHERE",
                              subtitle: "Location & Facility",
                              value: getActiveEventData()?.fiveWs.where || ""
                            },
                            {
                              key: "when",
                              label: "WHEN",
                              subtitle: "Timeline & News Cycle",
                              value: formatWhen(
                                getActiveEventData()?.fiveWs.when,
                                getActiveEventData()?.date,
                                getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url
                              )
                            },
                            {
                              key: "why",
                              label: "WHY",
                              subtitle: "Motive & Objective",
                              value: getActiveEventData()?.fiveWs.why || ""
                            },
                            {
                              key: "how",
                              label: "HOW",
                              subtitle: "Mechanism & Means",
                              value: getActiveEventData()?.fiveWs.how || ""
                            }
                          ]}
                        />
                        <div className="flex justify-end -mt-3">
                          <FiveWTextExport
                            data={{
                              title: getActiveEventData()?.title || "",
                              dateFormatted: formatReportDate(
                                getActiveEventData()?.date,
                                getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url
                              ),
                              publisher: getActiveEventData()?.publisher,
                              sourceUrl: getDirectArticleUrl(
                                getActiveEventData()?.title || "",
                                getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url,
                                getActiveEventData()?.publisher
                              ),
                              who: getActiveEventData()?.fiveWs.who || "",
                              what: getActiveEventData()?.fiveWs.what || "",
                              where: getActiveEventData()?.fiveWs.where || "",
                              when: formatWhen(
                                getActiveEventData()?.fiveWs.when,
                                getActiveEventData()?.date,
                                getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url
                              ),
                              why: getActiveEventData()?.fiveWs.why || "",
                              how: getActiveEventData()?.fiveWs.how || "",
                            }}
                          />
                        </div>
                      </div>

                      {/* Source Link Section - Placed bottom of the page */}
                      <div className="border-t border-[#1a1a1a] pt-8 flex flex-col items-center justify-center space-y-3">
                        <span className="font-mono text-[10px] text-gray-500 uppercase tracking-widest font-bold">
                          ORIGINAL PUBLISHER CITATION
                        </span>
                        <a
                          href={getDirectArticleUrl(getActiveEventData()?.title || "", getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url, getActiveEventData()?.publisher)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 py-3 px-6 bg-[#1a1a1a] text-[#faf9f6] hover:bg-black transition-colors font-mono text-xs font-bold uppercase tracking-wider rounded-sm shadow-sm cursor-pointer"
                        >
                          <span>READ FULL STORY DIRECTLY</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        </a>
                        <a
                          href={getDirectArticleUrl(getActiveEventData()?.title || "", getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url, getActiveEventData()?.publisher)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono text-[11px] text-gray-500 hover:text-black hover:underline transition-colors max-w-xl text-center truncate block w-full px-4"
                          title="Open canonical source article directly in new tab"
                        >
                          {getDirectArticleUrl(getActiveEventData()?.title || "", getActiveEventData()?.sourceUrl || getActiveEventData()?.source_url, getActiveEventData()?.publisher)}
                        </a>
                      </div>

                      {/* Navigation buttons */}
                      <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
                        <button
                          onClick={handleBackToTopic}
                          className="w-full sm:w-auto py-3 px-6 border border-[#1a1a1a] font-mono text-xs font-bold uppercase tracking-wider hover:bg-gray-100 transition-all cursor-pointer text-center"
                        >
                          RETURN TO SECTION LIST
                        </button>
                        <button
                          onClick={handleBackToDashboard}
                          className="w-full sm:w-auto py-3 px-6 border-2 border-[#1a1a1a] font-mono text-xs font-bold uppercase tracking-wider hover:bg-[#1a1a1a] hover:text-[#faf9f6] transition-all cursor-pointer text-center"
                        >
                          RETURN TO FRONT PAGE
                        </button>
                      </div>

                    </div>
                  )}

                </div>
              )}

            </motion.main>
          )}
        </AnimatePresence>

        {/* Global Compliance and Disclosure Footer */}
        <footer className="mt-12 pt-8 pb-12 border-t-2 border-[#1a1a1a] space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs text-gray-600 font-mono">
            {/* Column 1: Age Verification */}
            <div className="space-y-2 p-4 border border-neutral-300 bg-neutral-50 shadow-[2px_2px_0px_rgba(0,0,0,0.04)]">
              <span className="font-bold text-gray-900 block uppercase tracking-wider">I. AGE VERIFICATION</span>
              <p className="leading-relaxed font-serif text-gray-800">
                You must be at least 18 years old to access this application. By using this index, you represent and warrant that you meet this requirement.
              </p>
            </div>

            {/* Column 2: Privacy */}
            <div className="space-y-2 p-4 border border-neutral-300 bg-neutral-50 shadow-[2px_2px_0px_rgba(0,0,0,0.04)]">
              <span className="font-bold text-gray-900 block uppercase tracking-wider">II. PRIVACY</span>
              <p className="leading-relaxed font-serif text-gray-800">
                This application does not collect, track, or store personal user data. Search and query events are processed statelessly via Google AI APIs.
              </p>
            </div>

            {/* Column 3: Regional Availability */}
            <div className="space-y-2 p-4 border border-neutral-300 bg-neutral-50 shadow-[2px_2px_0px_rgba(0,0,0,0.04)]">
              <span className="font-bold text-[#991b1b] block uppercase tracking-wider">III. REGIONAL LIMITATIONS</span>
              <p className="leading-relaxed font-serif text-[#991b1b]/90 font-medium">
                Service Unavailable in the EEA, UK, and Switzerland due to regional free-tier API provider restrictions.
              </p>
            </div>
          </div>

          {/* Grid row for Box IV and Box V */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs text-gray-600 font-mono">
            {/* Column 4: Factual Index & Attribution Disclosure */}
            <div className="space-y-2 p-4 border border-neutral-300 bg-neutral-50 shadow-[2px_2px_0px_rgba(0,0,0,0.04)] flex flex-col justify-start">
              <span className="font-bold text-gray-900 block uppercase tracking-wider">
                IV. FACTUAL INDEX &amp; ATTRIBUTION DISCLOSURE
              </span>
              <p className="leading-relaxed font-serif text-gray-800 text-justify md:text-left">
                This service is an automated, non-commercial indexing tool that extracts bare factual data points. Facts and events are in the public domain and not subject to copyright (17 U.S.C. § 102(b)). Full journalistic expression remains the property of the respective publishers. Always click &apos;READ FULL STORY DIRECTLY&apos; to read original reporting at the source.
              </p>
            </div>

            {/* Column 5: Automated Extraction & Accuracy Disclaimer */}
            <div className="space-y-2 p-4 border border-neutral-300 bg-neutral-50 shadow-[2px_2px_0px_rgba(0,0,0,0.04)]">
              <span className="font-bold text-gray-900 block uppercase tracking-wider">
                V. AUTOMATED EXTRACTION &amp; ACCURACY DISCLAIMER
              </span>
              <div className="leading-relaxed font-serif text-gray-800 space-y-2 text-justify md:text-left">
                <p>
                  This application uses experimental artificial intelligence and automated language models to synthesize news metadata into structured factual data points. Machine extractions are provided on an &apos;AS IS&apos; and &apos;AS AVAILABLE&apos; basis without warranties of any kind, express or implied, including accuracy, completeness, or fitness for a particular purpose.
                </p>
                <p>
                  Automated processing may occasionally produce parsing artifacts, incomplete titles, or factual inaccuracies. The Public Press does not provide professional, legal, or editorial advice. Users must not rely on these automated summaries as authoritative records; always click &apos;READ FULL STORY DIRECTLY&apos; to inspect and verify reporting on the primary publisher&apos;s website.
                </p>
              </div>
            </div>
          </div>

          <div className="text-center font-mono text-[10px] text-gray-400 pt-2 space-y-1">
            <div>FACTS · EST. 2026</div>
            <div className="text-[9px] text-gray-500">
              Typography powered by Playfair Display, Inter, and JetBrains Mono under SIL OFL 1.1. Icons by Lucide under ISC License. Self-hosted with zero external tracking.
            </div>
          </div>
        </footer>

      </div>
      )}
    </div>
  );
}
