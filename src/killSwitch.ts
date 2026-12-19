/**
 * Strict Fail-Closed Unpublish Kill Switch & Automated Self-Destruct Protocol
 *
 * Implements:
 * 1. Live Fail-Closed Startup Verification (No Irreversible localStorage Lock):
 *    - Always verifies live against the server on startup, retry, and reopen rather than
 *      relying on an irreversible localStorage tombstone.
 *    - Automatically clears any leftover 'app_permanently_decommissioned' key once a valid
 *      live handshake succeeds so previously locked mobile browsers recover cleanly.
 * 2. Live Nonce Handshake (GET /api/health?nonce=<random>&_t=<ts>, cache: "no-store",
 *    credentials: "include", redirect: "follow"):
 *    - Allows normal hosting cookie-check redirects on mobile to complete.
 *    - Allows access ONLY when the final response is HTTP 200 OK application/json with:
 *      app === "facts-public-press", status === "active", active === true, discontinued === false,
 *      and an exact match for the echoed nonce.
 * 3. Safe Unpublish Confirmation & Cleanup:
 *    - Explicit server retirement (HTTP 410 Gone or JSON active: false / discontinued: true)
 *      immediately purges all Service Workers, Cache Storage, localStorage, sessionStorage,
 *      IndexedDB, and cookies, and displays the "Notice of Retirement" screen.
 *    - 401/403/404, non-JSON/HTML, or invalid payloads automatically wait ~1500ms and retry
 *      once before concluding the app is unpublished, ruling out mobile auth/cookie or cold-start
 *      hiccups while still blocking unpublished web & PWA clients promptly with zero cached access.
 * 4. Fail-Closed Offline/Transient Gate:
 *    - Offline or transient network/timeout/5xx failures hold the UI on a static
 *      "Connection Required to Verify Service" gate rather than unlocking cached or fallback news.
 * 5. Continuous Verification:
 *    - Runs immediately on mount, visibilitychange (visible), focus, pageshow, online,
 *      and every 60 seconds while the app is open and visible.
 */

export const APP_HANDSHAKE_ID = "facts-public-press";
export const DECOMMISSIONED_STORAGE_KEY = "app_permanently_decommissioned";
export const RETIREMENT_NOTICE_TEXT =
  "NOTICE OF RETIREMENT: The Public Press service has concluded operations. Local cached editions and background workers have been purged. Thank you for reading.";

const CONFIRMATION_RETRY_DELAY_MS = 1500;

export type KillSwitchState = "checking" | "active" | "offline" | "discontinued";

export interface HandshakeResponse {
  app?: string;
  status?: string;
  active?: boolean;
  discontinued?: boolean;
  kill?: boolean;
  nonce?: string;
  message?: string;
  timestamp?: string;
}

export type DiscontinueCallback = (reason: string) => void;
export type StateChangeCallback = (state: KillSwitchState) => void;

// In-memory state for the current session only (never permanently locks future reloads)
let isTombstoneActive = false;
let lastDecommissionReason = "Service Unpublished / Retired";
let isChecking = false;
let cleanupExecuted = false;
let navigationBlockCleanup: (() => void) | null = null;
let registeredDiscontinueCallback: DiscontinueCallback | null = null;
let registeredStateCallback: StateChangeCallback | null = null;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Generates a fresh per-request random nonce so no static file or stale cache can pass verification.
 */
function generateNonce(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    // fallback below
  }
  return `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Checks whether an HTTP response may indicate the app has been unpublished or retired
 * (401/403/404/410, redirect response, or non-JSON/HTML page instead of JSON).
 */
export function isUnpublishResponse(res: Response): boolean {
  if (res.type === "opaqueredirect") return true;
  if (res.status >= 300 && res.status < 400) return true;
  if (res.status === 401 || res.status === 403 || res.status === 404 || res.status === 410) {
    return true;
  }
  if (res.ok) {
    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    if (contentType.includes("text/html") || !contentType.includes("application/json")) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether the application is currently in the retired state for this session.
 * Does NOT read localStorage so reloads/reopens always verify live against the server.
 */
export function isAppDiscontinued(): boolean {
  if (isTombstoneActive) return true;
  if (typeof window !== "undefined" && (window as any).__APP_DISCONTINUED__) {
    isTombstoneActive = true;
    return true;
  }
  return false;
}

export function getDecommissionReason(): string {
  return lastDecommissionReason;
}

/**
 * Purges all persistent client storage, service workers, caches, databases, and cookies.
 * Does NOT write an irreversible localStorage lock so subsequent reloads always verify live.
 */
export async function executeCleanupSequence(): Promise<void> {
  if (cleanupExecuted) return;
  cleanupExecuted = true;
  console.warn("[KillSwitch] Executing decommission cleanup protocol...");

  // 1. Unregister all active Service Workers
  try {
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(
        registrations.map(async (registration) => {
          try {
            await registration.unregister();
          } catch (swErr) {
            console.warn("[KillSwitch] Failed to unregister service worker:", swErr);
          }
        })
      );
    }
  } catch (err) {
    console.error("[KillSwitch] Error unregistering Service Workers:", err);
  }

  // 2. Clear all Cache Storage
  try {
    if (typeof window !== "undefined" && "caches" in window) {
      await caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k))));
    }
  } catch (err) {
    console.error("[KillSwitch] Error clearing CacheStorage:", err);
  }

  // 3. Clear localStorage and sessionStorage
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
  } catch (err) {
    console.error("[KillSwitch] Error clearing localStorage:", err);
  }

  try {
    if (typeof window !== "undefined" && window.sessionStorage) {
      window.sessionStorage.clear();
    }
  } catch (err) {
    console.error("[KillSwitch] Error clearing sessionStorage:", err);
  }

  // 4. Clear IndexedDB databases
  try {
    if (typeof window !== "undefined" && window.indexedDB) {
      if (typeof indexedDB.databases === "function") {
        try {
          const databases = await indexedDB.databases();
          for (const db of databases) {
            if (db.name) {
              indexedDB.deleteDatabase(db.name);
            }
          }
        } catch (dbErr) {
          console.warn("[KillSwitch] indexedDB.databases() traversal notice:", dbErr);
        }
      }

      const knownDbs = [
        "facts-db",
        "keyval-store",
        "workbox-expiration",
        "workbox-precaching",
        "workbox-background-sync",
        "app-storage",
        "press_db"
      ];
      for (const name of knownDbs) {
        try {
          indexedDB.deleteDatabase(name);
        } catch {
          // ignore
        }
      }
    }
  } catch (err) {
    console.error("[KillSwitch] Error clearing IndexedDB:", err);
  }

  // 5. Clear accessible cookies
  try {
    if (typeof document !== "undefined" && document.cookie) {
      const cookies = document.cookie.split(";");
      for (const cookie of cookies) {
        const eqPos = cookie.indexOf("=");
        const name = eqPos > -1 ? cookie.slice(0, eqPos).trim() : cookie.trim();
        document.cookie = `${name}=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/`;
      }
    }
  } catch {
    // ignore
  }

  console.warn("[KillSwitch] Self-destruct cleanup sequence completed.");
}

/**
 * Traps in-session history navigation while on the Notice of Retirement screen.
 */
function blockAllNavigation(): void {
  if (typeof window === "undefined" || navigationBlockCleanup) return;

  const blockHandler = (e: Event) => {
    e.stopImmediatePropagation();
    try {
      window.history.pushState(null, "", window.location.href);
    } catch {}
  };

  window.addEventListener("popstate", blockHandler, true);
  window.addEventListener("hashchange", blockHandler, true);

  try {
    window.history.pushState(null, "", window.location.href);
  } catch {}

  navigationBlockCleanup = () => {
    window.removeEventListener("popstate", blockHandler, true);
    window.removeEventListener("hashchange", blockHandler, true);
    navigationBlockCleanup = null;
  };
}

/**
 * Clears any in-session retired lock and removes any leftover legacy localStorage tombstone
 * once the live server handshake confirms the service is active.
 */
function clearRetiredStateOnActive(): void {
  isTombstoneActive = false;
  cleanupExecuted = false;
  if (navigationBlockCleanup) {
    navigationBlockCleanup();
  }
  if (typeof window !== "undefined") {
    try {
      delete (window as any).__APP_DISCONTINUED__;
    } catch {
      (window as any).__APP_DISCONTINUED__ = false;
    }
    try {
      window.localStorage?.removeItem(DECOMMISSIONED_STORAGE_KEY);
    } catch {
      // ignore storage access issues
    }
  }
}

/**
 * Triggers the self-destruct cleanup procedure: purges storage/SW/caches/cookies,
 * blocks in-session back-navigation, and switches UI to the static Notice of Retirement.
 */
export async function triggerSelfDestruct(
  reasonOrCallback?: string | DiscontinueCallback,
  optionalReason?: string
): Promise<void> {
  const cb = typeof reasonOrCallback === "function" ? reasonOrCallback : registeredDiscontinueCallback;
  const reason =
    typeof reasonOrCallback === "string"
      ? reasonOrCallback
      : optionalReason || "Service Unpublished / Retired";

  lastDecommissionReason = reason;

  if (isTombstoneActive) {
    if (registeredStateCallback) registeredStateCallback("discontinued");
    if (cb) cb(lastDecommissionReason);
    return;
  }

  isTombstoneActive = true;
  if (typeof window !== "undefined") {
    (window as any).__APP_DISCONTINUED__ = true;
  }

  await executeCleanupSequence();
  blockAllNavigation();

  if (registeredStateCallback) {
    registeredStateCallback("discontinued");
  }
  if (cb) {
    cb(lastDecommissionReason);
  }
}

type SingleAttemptResult =
  | { kind: "active" }
  | { kind: "explicit_retired"; detail: string }
  | { kind: "suspect_unpublished"; detail: string }
  | { kind: "offline"; detail: string };

interface HandshakeOutcome {
  state: "active" | "offline" | "unpublished";
  detail?: string;
}

/**
 * Performs a single live nonce challenge-response request against GET /api/health.
 * Uses cache: "no-store", credentials: "include", and redirect: "follow" so normal
 * hosting cookie-check redirects on mobile can complete cleanly.
 */
async function runSingleHandshakeAttempt(): Promise<SingleAttemptResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { kind: "offline", detail: "Device is offline" };
  }

  const nonce = generateNonce();

  try {
    const res = await fetch(`/api/health?nonce=${encodeURIComponent(nonce)}&_t=${Date.now()}`, {
      method: "GET",
      cache: "no-store",
      credentials: "include",
      redirect: "follow",
      headers: {
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache"
      },
      signal: AbortSignal.timeout(8000)
    });

    // Explicit server retirement signal (HTTP 410 Gone)
    if (res.status === 410) {
      return { kind: "explicit_retired", detail: "HTTP 410 Gone" };
    }

    // Transient server/gateway errors keep the app locked behind the offline/retry gate
    if (res.status >= 500 || res.status === 429 || res.status === 408) {
      return { kind: "offline", detail: `Transient HTTP ${res.status}` };
    }

    // Potential unpublish / login-wall / wake-up responses (verified with confirmation retry)
    if (res.status === 401 || res.status === 403 || res.status === 404) {
      return { kind: "suspect_unpublished", detail: `HTTP ${res.status}` };
    }

    if (res.status === 200) {
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (!contentType.includes("application/json")) {
        return {
          kind: "suspect_unpublished",
          detail: `Non-JSON content-type: ${contentType || "unknown"}`
        };
      }

      let data: HandshakeResponse;
      try {
        data = (await res.json()) as HandshakeResponse;
      } catch {
        return { kind: "suspect_unpublished", detail: "Malformed handshake JSON" };
      }

      // Explicit retirement payload returned by our own server
      if (
        data &&
        data.app === APP_HANDSHAKE_ID &&
        (data.active === false || data.discontinued === true || data.kill === true || data.status === "discontinued")
      ) {
        return { kind: "explicit_retired", detail: "Server explicitly signaled retirement" };
      }

      const isValidHandshake =
        data &&
        data.app === APP_HANDSHAKE_ID &&
        data.status === "active" &&
        data.active === true &&
        data.discontinued === false &&
        data.kill !== true &&
        typeof data.nonce === "string" &&
        data.nonce === nonce;

      if (isValidHandshake) {
        return { kind: "active" };
      }

      return { kind: "suspect_unpublished", detail: "Invalid handshake payload or nonce mismatch" };
    }

    return { kind: "offline", detail: `Unexpected HTTP ${res.status}` };
  } catch {
    return { kind: "offline", detail: "Network unreachable or timed out" };
  }
}

/**
 * Performs the live nonce handshake with single confirmation retry (~1500ms) for
 * suspect unpublish indicators (401/403/404, non-JSON/HTML, or invalid payload).
 */
async function performLiveHandshake(): Promise<HandshakeOutcome> {
  const firstAttempt = await runSingleHandshakeAttempt();

  if (firstAttempt.kind === "active") {
    return { state: "active" };
  }

  if (firstAttempt.kind === "explicit_retired") {
    return { state: "unpublished", detail: firstAttempt.detail };
  }

  if (firstAttempt.kind === "offline") {
    return { state: "offline", detail: firstAttempt.detail };
  }

  // Suspect unpublish (401/403/404, HTML, or invalid payload): wait ~1500ms and confirm once
  console.warn(
    `[KillSwitch] Initial handshake inconclusive (${firstAttempt.detail}). Retrying in ${CONFIRMATION_RETRY_DELAY_MS}ms to confirm...`
  );
  await delay(CONFIRMATION_RETRY_DELAY_MS);

  const confirmAttempt = await runSingleHandshakeAttempt();

  if (confirmAttempt.kind === "active") {
    return { state: "active" };
  }

  if (confirmAttempt.kind === "offline") {
    return { state: "offline", detail: confirmAttempt.detail };
  }

  return {
    state: "unpublished",
    detail: `Confirmed after retry (${confirmAttempt.detail})`
  };
}

/**
 * Evaluates live server publication status before allowing access to the app.
 * Always verifies live against the server (never short-circuits via localStorage).
 * Returns the resulting KillSwitchState: "active", "offline", or "discontinued".
 */
export async function evaluateKillSwitch(
  onDiscontinued?: DiscontinueCallback,
  onStateChange?: StateChangeCallback
): Promise<KillSwitchState> {
  if (onDiscontinued) {
    registeredDiscontinueCallback = onDiscontinued;
  }
  if (onStateChange) {
    registeredStateCallback = onStateChange;
  }

  if (isChecking) {
    return isAppDiscontinued() ? "discontinued" : "checking";
  }
  isChecking = true;

  try {
    const outcome = await performLiveHandshake();

    if (outcome.state === "unpublished") {
      console.warn(`[KillSwitch] Unpublish/retirement confirmed (${outcome.detail}). Executing cleanup.`);
      await triggerSelfDestruct(registeredDiscontinueCallback || undefined, "Service Unpublished / Retired");
      return "discontinued";
    }

    if (outcome.state === "active") {
      clearRetiredStateOnActive();
      if (registeredStateCallback) registeredStateCallback("active");
      return "active";
    }

    // Offline or transient network error: fail closed (never unlock app or show fallback news)
    if (isAppDiscontinued()) {
      if (registeredStateCallback) registeredStateCallback("discontinued");
      return "discontinued";
    }
    if (registeredStateCallback) registeredStateCallback("offline");
    return "offline";
  } finally {
    isChecking = false;
  }
}

/**
 * Initializes the Fail-Closed Startup Handshake and Continuous Lifecycle Verification.
 * Runs immediately on mount, on visibilitychange (visible), focus, pageshow, online,
 * and every 60 seconds while the app is open and visible.
 */
export function initKillSwitch(
  onDiscontinued: DiscontinueCallback,
  onStateChange?: StateChangeCallback
): () => void {
  registeredDiscontinueCallback = onDiscontinued;
  if (onStateChange) {
    registeredStateCallback = onStateChange;
  }

  // Always run live handshake immediately on mount before releasing main UI
  evaluateKillSwitch(onDiscontinued, onStateChange);

  const handleVisibilityChange = () => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      evaluateKillSwitch(onDiscontinued, onStateChange);
    }
  };

  const handleWindowFocus = () => {
    evaluateKillSwitch(onDiscontinued, onStateChange);
  };

  const handlePageShow = () => {
    evaluateKillSwitch(onDiscontinued, onStateChange);
  };

  const handleOnline = () => {
    evaluateKillSwitch(onDiscontinued, onStateChange);
  };

  const handleOffline = () => {
    if (!isAppDiscontinued() && registeredStateCallback) {
      registeredStateCallback("offline");
    }
  };

  if (typeof window !== "undefined") {
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("pageshow", handlePageShow as EventListener);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
  }

  // Periodic live verification every 60 seconds while open and visible
  const intervalId = setInterval(() => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      evaluateKillSwitch(onDiscontinued, onStateChange);
    }
  }, 60 * 1000);

  return () => {
    if (typeof window !== "undefined") {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("pageshow", handlePageShow as EventListener);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    }
    clearInterval(intervalId);
  };
}
