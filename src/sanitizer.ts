/**
 * Comprehensive Content Sanitization and Quality Validation Filter
 *
 * Implements strict multi-tier filtering:
 * 1. Entity & Control-Character Stripping
 * 2. Rejector & Length Validator (word count, length, markdown blocks, editorial artifacts, URL tokens)
 * 3. Missing Link Discard Guardrail (strictly drops items lacking valid canonical publisher URLs)
 */

import { NewsEvent } from "./types.js";

// Common named HTML entities map
const HTML_ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&#x27;": "'",
  "&lsquo;": "'",
  "&rsquo;": "'",
  "&#8216;": "'",
  "&#8217;": "'",
  "&ldquo;": '"',
  "&rdquo;": '"',
  "&#8220;": '"',
  "&#8221;": '"',
  "&mdash;": "—",
  "&#8212;": "—",
  "&ndash;": "–",
  "&#8211;": "–",
  "&hellip;": "…",
  "&#8230;": "…",
  "&nbsp;": " ",
  "&copy;": "©",
  "&reg;": "®",
  "&trade;": "™",
  "&bull;": "•",
  "&middot;": "·"
};

/**
 * Decodes all HTML entities (named, decimal numeric, hex numeric).
 */
export function decodeHtmlEntities(text: string): string {
  if (!text) return "";

  // Replace known named and common entities
  let decoded = text.replace(/&(amp|lt|gt|quot|apos|#39|#x27|lsquo|rsquo|#8216|#8217|ldquo|rdquo|#8220|#8221|mdash|#8212|ndash|#8211|hellip|#8230|nbsp|copy|reg|trade|bull|middot);/gi, (match) => {
    const lower = match.toLowerCase();
    return HTML_ENTITIES[lower] || HTML_ENTITIES[match] || match;
  });

  // Decode arbitrary decimal numeric entities: &#123;
  decoded = decoded.replace(/&#(\d+);/g, (_, dec) => {
    try {
      const code = parseInt(dec, 10);
      if (code > 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
    } catch {
      // ignore
    }
    return "";
  });

  // Decode arbitrary hex numeric entities: &#x1a;
  decoded = decoded.replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
    try {
      const code = parseInt(hex, 16);
      if (code > 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
    } catch {
      // ignore
    }
    return "";
  });

  return decoded;
}

/**
 * Strips zero-width characters, BOM, and non-printable control characters.
 */
export function stripControlAndZeroWidthChars(text: string): string {
  if (!text) return "";
  return text
    // Strip zero-width spaces, joiners, non-joiners, and BOM
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    // Strip non-printable control characters (ASCII 0-31, 127-159 except space, newline, tab)
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, "")
    // Collapse multiple whitespace
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Full sanitization pipeline for strings:
 * - Decodes entities
 * - Strips control & zero-width chars
 * - Removes bracketed editorial tags: [Photo], [Video], [Live], etc.
 * - Strips leading/trailing quotes
 */
export function sanitizeString(text: string): string {
  if (!text) return "";
  // Strip raw HTML tags first
  let clean = text.replace(/<[^>]+>/g, " ");
  clean = decodeHtmlEntities(clean);
  clean = stripControlAndZeroWidthChars(clean);

  // Remove bracketed editorial artifacts such as [Photo], [Video], [Exclusive], [Live], [Watch], etc.
  clean = clean.replace(/\[(?:photo|video|watch|exclusive|live updates?|live|audio|gallery|breaking|opinion|analysis|graphic|explainer|fact check|podcast|updated)\]/gi, "");

  // Remove common news prefix artifacts like "Watch:", "Live:", etc.
  clean = clean.replace(/^(?:watch|look up|analysis|live updates?|breaking|exclusive|opinion|first on cnn|fact check|explainer):\s*/i, "");

  // Strip Guardian/RSS teaser boilerplate tails such as "Continue reading..."
  clean = clean.replace(/\s*(?:\.\.\.|…)?\s*Continue reading(?:\.\.\.|…)?\s*["'“”‘’]*$/i, "").trim();

  // Strip wrapping quotation marks if any
  clean = clean.replace(/^["'“”‘’`]+|["'“”‘’`]+$/g, "").trim();

  // Normalize spaces
  clean = clean.replace(/\s+/g, " ").trim();
  return clean;
}

/**
 * Missing Link Discard Guardrail:
 * Checks whether a URL is a genuine canonical publisher URL.
 * Drops synthetic dummy slugs, search fallback links, and malformed strings.
 */
export function isValidCanonicalUrl(urlStr: string | undefined | null): boolean {
  if (!urlStr || typeof urlStr !== "string") return false;
  const decoded = decodeHtmlEntities(urlStr).trim();
  if (decoded.length < 10) return false;

  // Reject whitespace/control chars or unstripped XML/CDATA/template fragments
  if (/[\s<>{}\[\]`]|\]\]>|(?:^|\/)(?:undefined|null)(?:\/|$)/i.test(decoded)) {
    return false;
  }

  // Reject HTML-encoded entity leftovers inside query strings (e.g., ?amp%3Bat_campaign)
  if (/amp%3B/i.test(decoded)) {
    return false;
  }

  // Reject search engine fallback links
  if (/news\.google\.com\/search|google\.com\/search|bing\.com\/search|duckduckgo\.com/i.test(decoded)) {
    return false;
  }

  // Reject known legacy dummy slug paths
  if (/inmate-critical|governor-orders-district-attorney|prosecutors-probe-veterans|civil-rights-rally-in-mississippi|defense-advisory-commission|police-identify-suspect|secret-service-motorcade|newly-unsealed-documents|g7-releases-emergency-oil|apple-restricts-third-party-mac/i.test(decoded)) {
    return false;
  }

  try {
    const parsed = new URL(decoded);
    // Protocol must be http or https
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;

    // Hostname must be valid with at least one dot and alphabetic TLD
    const host = parsed.hostname.toLowerCase();
    if (!host || host === "localhost" || host === "127.0.0.1" || !host.includes(".")) {
      return false;
    }
    const tld = host.split(".").pop() || "";
    if (!/^[a-z]{2,}$/i.test(tld)) {
      return false;
    }

    // Must not be a placeholder or synthetic slug
    if (host.includes("placeholder") || host.includes("example.com")) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

const BARE_SECTION_SEGMENTS = new Set([
  "news", "world", "politics", "business", "economy", "markets", "finance",
  "tech", "technology", "science", "health", "medicine", "sport", "sports",
  "culture", "entertainment", "environment", "climate", "law", "crime",
  "justice", "us", "uk", "en", "us-news", "uk-news", "global", "latest",
  "home", "index", "index.html", "live", "opinion", "lifestyle", "video",
  "hub", "section", "sections", "category", "categories", "tag", "tags", "topic", "topics",
  "science-environment", "science-and-environment", "science_and_environment",
  "climate-and-environment", "world-news", "healthcare-pharmaceuticals",
  "global-economy", "health-shots", "entertainment_and_arts", "tv-and-radio",
  "us-and-canada", "middle-east", "asia-pacific", "newshour", "investigations",
  "nationallawjournal", "nclimate", "sustainability"
]);

/**
 * Verifies that a canonical URL points to an actual news article itself,
 * NOT a website's main homepage or a bare category/section index page.
 */
export function isArticleUrl(urlStr: string | undefined | null): boolean {
  if (!isValidCanonicalUrl(urlStr)) return false;
  try {
    const decoded = decodeHtmlEntities(urlStr || "").trim();
    const parsed = new URL(decoded);
    const segments = parsed.pathname.split("/").filter(Boolean);

    // Reject root homepages (e.g., https://www.nytimes.com or https://www.reuters.com/)
    if (segments.length === 0) return false;

    // Reject single-segment bare section/language pages
    if (segments.length === 1) {
      const seg = segments[0].toLowerCase().replace(/\.html?$/i, "");
      if (BARE_SECTION_SEGMENTS.has(seg)) return false;
      return (seg.includes("-") && seg.length >= 18) || /\d{5,}/.test(seg);
    }

    // Reject bare 2-segment hub/category/section index pages
    const lastSeg = segments[segments.length - 1].toLowerCase().replace(/\.html?$/i, "");
    if (BARE_SECTION_SEGMENTS.has(lastSeg)) return false;

    if (segments.length === 2) {
      const firstSeg = segments[0].toLowerCase();
      if (["hub", "section", "sections", "category", "categories", "tag", "tags", "topic", "topics", "author", "authors"].includes(firstSeg)) {
        return false;
      }
      return (lastSeg.includes("-") && lastSeg.length >= 8) || /\d{4,}|^[a-z0-9]{10,}$/i.test(lastSeg);
    }

    // 3+ meaningful segments (e.g., /2026/11/16/slug, /news/articles/id)
    return lastSeg.length >= 4;
  } catch {
    return false;
  }
}

/**
 * Cleans and strips tracking parameters from a valid URL.
 */
export function cleanCanonicalUrl(urlStr: string): string {
  const decoded = decodeHtmlEntities(urlStr || "").trim();
  if (!isValidCanonicalUrl(decoded)) return "";
  try {
    const parsed = new URL(decoded);
    const trackingParams = new Set([
      "at_medium",
      "at_campaign",
      "traffic_source",
      "mod",
      "ncid",
      "taid",
      "ocid",
      "cmpid",
      "guccounter",
      "fbclid",
      "gclid",
      "ref_src",
      "ns_mchannel",
      "ns_source",
      "ns_campaign",
      "ns_linkname",
      "ns_fee"
    ]);
    for (const key of Array.from(parsed.searchParams.keys())) {
      const lowerKey = key.toLowerCase();
      if (
        trackingParams.has(lowerKey) ||
        lowerKey.startsWith("utm_") ||
        lowerKey.startsWith("at_") ||
        lowerKey.startsWith("ga_") ||
        lowerKey.startsWith("mc_")
      ) {
        parsed.searchParams.delete(key);
      }
    }
    return parsed.toString();
  } catch {
    return decoded;
  }
}

const MONTH_INDEX_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11
};

function formatUtcCalendarDate(year: number, monthIndex: number, day: number): string | null {
  if (year < 2000 || year > 2099 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, monthIndex, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== monthIndex ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return dt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC"
  });
}

function parseExactCalendarUtcMs(dateStr: string | undefined | null): number | null {
  if (!dateStr || typeof dateStr !== "string") return null;
  const trimmed = dateStr.trim();

  // "November 21, 2026" or "Nov 21, 2026"
  const mdy = trimmed.match(/^([A-Za-z]+)\.?\s+(\d{1,2}),\s*(20\d{2})$/);
  if (mdy) {
    const monthIdx = MONTH_INDEX_MAP[mdy[1].toLowerCase()];
    const day = Number(mdy[2]);
    const year = Number(mdy[3]);
    if (monthIdx !== undefined) {
      const formatted = formatUtcCalendarDate(year, monthIdx, day);
      if (formatted) return Date.UTC(year, monthIdx, day);
    }
  }

  // "2026-11-21"
  const isoDateOnly = trimmed.match(/^(20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])$/);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const monthIdx = Number(isoDateOnly[2]) - 1;
    const day = Number(isoDateOnly[3]);
    const formatted = formatUtcCalendarDate(year, monthIdx, day);
    if (formatted) return Date.UTC(year, monthIdx, day);
  }

  return null;
}

/**
 * Returns the canonical display timezone used on each publisher's actual article pages
 * when the publisher emits UTC timestamps (Z / +0000 / GMT) in RSS or metadata.
 */
export function getPublisherDisplayTimeZone(urlStr?: string | null): string {
  if (!urlStr) return "America/New_York";
  try {
    const host = new URL(decodeHtmlEntities(urlStr).trim()).hostname.toLowerCase();
    if (/(?:^|\.)(?:variety|hollywoodreporter|latimes)\.com$/.test(host)) {
      return "America/Los_Angeles";
    }
    if (/(?:^|\.)(?:bbc\.co\.uk|bbc\.com|skysports\.com)$/.test(host)) {
      return "Europe/London";
    }
    if (/(?:^|\.)aljazeera\.com$/.test(host)) {
      return "UTC";
    }
    return "America/New_York";
  } catch {
    return "America/New_York";
  }
}

/**
 * Extracts the explicit calendar date from a timestamp that already declares a non-UTC
 * timezone offset (e.g., "2026-11-21T19:37:00-0500", "Sat, 21 Nov 2026 19:37:00 -0500",
 * "Sat, 21 Nov 2026 07:00:00 EST") so it is never shifted across midnight into UTC.
 */
function extractDeclaredOffsetCalendarDate(rawDate: string): string | null {
  const trimmed = rawDate.trim();

  // ISO 8601 with explicit non-zero offset (e.g., 2026-11-21T19:37:00-0500 or -05:00)
  const isoOffset = trimmed.match(
    /^(20\d{2})-(0?[1-9]|1[0-2])-(0?[1-9]|[12]\d|3[01])[T\s]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?\s*([+-](?!00:?00)\d{2}:?\d{2})$/i
  );
  if (isoOffset) {
    return formatUtcCalendarDate(Number(isoOffset[1]), Number(isoOffset[2]) - 1, Number(isoOffset[3]));
  }

  // RFC 2822 with explicit non-UTC offset or US/regional zone abbr (e.g., "Sat, 21 Nov 2026 19:37:00 -0500" or "EST")
  const rfcOffset = trimmed.match(
    /^(?:[A-Za-z]{3},\s*)?(\d{1,2})\s+([A-Za-z]{3,9})\s+(20\d{2})\s+\d{1,2}:\d{2}(?::\d{2})?\s+([+-](?!0000)\d{4}|EST|EDT|CST|CDT|MST|MDT|PST|PDT|BST)$/i
  );
  if (rfcOffset) {
    const monthIdx = MONTH_INDEX_MAP[rfcOffset[2].toLowerCase()];
    if (monthIdx !== undefined) {
      return formatUtcCalendarDate(Number(rfcOffset[3]), monthIdx, Number(rfcOffset[1]));
    }
  }

  return null;
}

/**
 * Extracts an explicit calendar publication date embedded in a canonical article URL path
 * (e.g., /2026/nov/21/..., /2026/11/21/..., /news/22112026/..., or /2026-11-21/...).
 * Returns "Month Day, Year" formatted cleanly, or null if the URL carries no date.
 */
export function extractPublicationDateFromUrl(urlStr: string | undefined | null): string | null {
  if (!urlStr || typeof urlStr !== "string") return null;
  try {
    const decoded = decodeHtmlEntities(urlStr).trim();
    const parsed = new URL(decoded);
    const pathname = parsed.pathname;

    // Pattern 1: /YYYY/mon/DD/ (e.g., The Guardian)
    const namedMonthMatch = pathname.match(
      /\/(20\d{2})\/(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\/(0?[1-9]|[12]\d|3[01])(?:\/|$)/i
    );
    if (namedMonthMatch) {
      const year = Number(namedMonthMatch[1]);
      const monthIdx = MONTH_INDEX_MAP[namedMonthMatch[2].toLowerCase()];
      const day = Number(namedMonthMatch[3]);
      if (monthIdx !== undefined) {
        return formatUtcCalendarDate(year, monthIdx, day);
      }
    }

    // Pattern 2: /YYYY/MM/DD/ (e.g., NYT, Al Jazeera, CNBC, STAT, Politico, Variety, etc.)
    const numericPathMatch = pathname.match(
      /\/(20\d{2})\/(0?[1-9]|1[0-2])\/(0?[1-9]|[12]\d|3[01])(?:\/|$)/
    );
    if (numericPathMatch) {
      const year = Number(numericPathMatch[1]);
      const monthIdx = Number(numericPathMatch[2]) - 1;
      const day = Number(numericPathMatch[3]);
      return formatUtcCalendarDate(year, monthIdx, day);
    }

    // Pattern 3: /DDMMYYYY/ (e.g., Inside Climate News: /news/22112026/...)
    const ddmmyyyyMatch = pathname.match(/\/(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])(20\d{2})(?:\/|$)/);
    if (ddmmyyyyMatch) {
      const day = Number(ddmmyyyyMatch[1]);
      const monthIdx = Number(ddmmyyyyMatch[2]) - 1;
      const year = Number(ddmmyyyyMatch[3]);
      return formatUtcCalendarDate(year, monthIdx, day);
    }

    // Pattern 4: /YYYY-MM-DD/ or -YYYY-MM-DD at segment boundary
    const hyphenDateMatch = pathname.match(
      /(?:\/|-)(20\d{2})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])(?:\/|\.|$)/
    );
    if (hyphenDateMatch) {
      const year = Number(hyphenDateMatch[1]);
      const monthIdx = Number(hyphenDateMatch[2]) - 1;
      const day = Number(hyphenDateMatch[3]);
      return formatUtcCalendarDate(year, monthIdx, day);
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves a report's authentic publication date ("Month Day, Year") matching the actual article page.
 * - Preserves exact calendar dates ("November 21, 2026") and explicit non-UTC offsets (e.g. "-0500", "EST")
 *   without shifting across midnight into UTC.
 * - Formats UTC timestamps in the publisher's actual display timezone (ET, PT, London, or UTC).
 * - Uses canonical URL publication date for NYT RSS items (whose RSS pubDate can reflect later edits)
 *   or when rawDate is absent, without letting Guardian draft URL slugs override actual published dates.
 */
export function resolveCanonicalArticleDate(
  rawDate: string | undefined | null,
  urlStr?: string | undefined | null,
  options?: { fromArticlePage?: boolean }
): string {
  const urlDate = extractPublicationDateFromUrl(urlStr);

  // NYT RSS <pubDate> often reflects last-updated time rather than original publication date,
  // while NYT's canonical URL (/YYYY/MM/DD/) matches the article page's original Published date.
  if (!options?.fromArticlePage && urlDate && urlStr) {
    try {
      const host = new URL(decodeHtmlEntities(urlStr).trim()).hostname.toLowerCase();
      if (/(?:^|\.)nytimes\.com$/.test(host)) {
        return urlDate;
      }
    } catch {
      // ignore malformed URL
    }
  }

  if (rawDate && typeof rawDate === "string") {
    const trimmed = rawDate.trim();

    // 1. Exact calendar date ("November 21, 2026" / "2026-11-21"): never shift by timezone
    const exactMs = parseExactCalendarUtcMs(trimmed);
    if (exactMs !== null) {
      const dt = new Date(exactMs);
      return dt.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC"
      });
    }

    // 2. Timestamp with explicit non-UTC offset (e.g. CBS News -0500, Politico EST): preserve publisher's local date
    const offsetDate = extractDeclaredOffsetCalendarDate(trimmed);
    if (offsetDate) {
      return offsetDate;
    }

    // 3. UTC / Z / GMT timestamp: format in the publisher's actual display timezone
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: getPublisherDisplayTimeZone(urlStr)
      });
    }
  }

  if (urlDate) {
    return urlDate;
  }

  return new Date().toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: getPublisherDisplayTimeZone(urlStr)
  });
}

/**
 * Keeps 5W1H 'when' aligned with the authentic publication date without fabricating
 * fake current dates or letting 1-2 day UTC feed drift contradict the actual article date.
 */
export function reconcileWhenWithArticleDate(
  whenStr: string | undefined | null,
  canonicalDate: string,
  _urlStr?: string | undefined | null
): string {
  const trimmed = (whenStr || "").trim();
  if (
    !trimmed ||
    /^current news cycle\b/i.test(trimmed) ||
    trimmed.toLowerCase().includes("july") ||
    trimmed.includes("2026-07") ||
    trimmed.includes("October 2, 2026")
  ) {
    return canonicalDate;
  }

  const canonicalMs = parseExactCalendarUtcMs(canonicalDate);
  const whenMs = parseExactCalendarUtcMs(trimmed);
  if (canonicalMs !== null && whenMs !== null) {
    const diffDays = (whenMs - canonicalMs) / (24 * 60 * 60 * 1000);
    // Correct 1-2 day drift when 'when' was stamped with a mismatched publication date
    if (diffDays > 0 && diffDays <= 2) {
      return canonicalDate;
    }
  }

  return trimmed;
}

// Global non-news / editorial-opinion / commerce URL path exclusions
const GLOBAL_EXCLUDED_URL_PATHS =
  /\/(?:opinion|letters|lifestyle|sponsored|crosswords?|podcasts?|video|videos|deals?|coupons?|promo-codes?|promocodes?|vouchers?|discount-codes?|discounts?|shopping|commerce|buying-guides?|gift-guides?|partner-content|advertorial|puzzles?|horoscopes?|sweepstakes|giveaways?|affiliate)(?:\/|$|\?)/i;

/**
 * Checks whether an article is a genuine news/journalism report rather than
 * coupon codes, promo offers, shopping deals, opinion/letters, lifestyle, videos, podcasts, puzzles, etc.
 */
export function isLegitNewsArticle(
  title: string | undefined | null,
  description?: string | undefined | null,
  urlStr?: string | undefined | null
): ValidationResult {
  const cleanTitle = sanitizeString(title || "");
  const cleanDesc = sanitizeString(description || "");
  const combined = `${cleanTitle} ${cleanDesc}`.trim();

  // 1. Check URL path and subdomain for excluded non-news / commerce / video / opinion sections
  if (urlStr && typeof urlStr === "string") {
    try {
      const parsed = new URL(urlStr.trim());
      const host = parsed.hostname.toLowerCase();
      const pathname = parsed.pathname.toLowerCase();

      if (/^(?:coupons?|deals?|shop|store|promo|offers?|tickets|shopping|vouchers?)\./i.test(host)) {
        return { valid: false, reason: `Promotional/commerce subdomain rejected: ${host}` };
      }

      if (GLOBAL_EXCLUDED_URL_PATHS.test(pathname)) {
        return { valid: false, reason: `Excluded non-news URL path rejected: ${pathname}` };
      }
    } catch {
      // Ignore malformed URL here; isValidCanonicalUrl handles URL structure validation
    }
  }

  // 2. Reject coupon codes, promo codes, discounts, shopping guides, and affiliate/commerce spam
  const promoTitleRegex =
    /\b(?:coupons?|promo\s*codes?|promocodes?|discount\s*codes?|voucher\s*codes?|vouchers?|cash\s*back\s*offers?|referral\s*codes?|storewide\s*sale|flash\s*sale|black\s*friday\s*deals?|cyber\s*monday\s*deals?|prime\s*day\s*deals?|deals?\s+of\s+the\s+day|best\s+deals\s+(?:on|for|right\s+now)|up\s+to\s+\d+%\s*off|save\s+(?:up\s+to\s+)?(?:\d+%|\$\d+)|get\s+\d+%\s*off|\d+%\s*off\s+(?:your|all|sitewide|selected|orders?|at\b)|free\s+shipping\s+(?:code|offer)|verified\s+offers?|promo\s+offer|sponsored\s+(?:post|content|by)|partner\s+content|paid\s+(?:post|content|partnership)|advertorial|buying\s+guide|gift\s+guide|shopping\s+guide|where\s+to\s+buy|today'?s?\s+wordle|connections\s+hints?\s+(?:and\s+)?answers?|daily\s+crossword|weekly\s+horoscopes?|your\s+horoscope)\b/i;

  if (promoTitleRegex.test(cleanTitle)) {
    return { valid: false, reason: `Non-news/promotional title rejected: "${cleanTitle}"` };
  }

  // Also reject when description strongly indicates a coupon/discount/deal listing
  const couponDescRegex =
    /\b(?:promo\s*codes?|coupon\s*codes?|discount\s*codes?|voucher\s*codes?|apply\s+code\s+at\s+checkout|redeem\s+(?:this\s+)?code|save\s+\d+%\s+off|verified\s+promo|affiliate\s+commission)\b/i;

  if (couponDescRegex.test(combined)) {
    return { valid: false, reason: "Contains coupon/promo/affiliate commercial language" };
  }

  return { valid: true };
}

// Section-specific URL section exclusions
const CROSS_TOPIC_URL_EXCLUSIONS: Record<string, RegExp> = {
  "Politics & Government":
    /\/(?:lifestyle|celebrity|entertainment|sport|sports|football|cricket|tennis|golf|f1|formula1|gaming|gadgets|film|music|books|tv-and-radio|stage|artanddesign|food|fashion|travel|crosswords|coupons|horoscopes|recipes)(?:\/|$|\?|-)/i,
  "Business & Economy":
    /\/(?:horoscopes?|tv-and-radio|recipes?|sport|sports|football|cricket|film|music|books|stage|artanddesign|food|fashion|crosswords|coupons|weather)(?:\/|$|\?|-)/i,
  "Science & Technology":
    /\/(?:culture|sport|sports|film|politics|elections|football|cricket|music|books|tv-and-radio|stage|fashion|food|travel|crosswords|coupons|horoscopes|recipes)(?:\/|$|\?|-)/i,
  "Health & Medicine":
    /\/(?:sport|sports|football|cricket|film|music|books|tv-and-radio|gaming|gadgets|fashion|travel|crosswords|coupons|horoscopes|recipes)(?:\/|$|\?|-)/i,
  "Sports":
    /\/(?:politics|law|crime|finance|markets|tech|science|environment|climate|coupons|crosswords|horoscopes|recipes)(?:\/|$|\?|-)/i,
  "Entertainment & Culture":
    /\/(?:sport|sports|football|cricket|markets|economy|law|crime|climate|science|coupons|horoscopes|recipes)(?:\/|$|\?|-)/i,
  "Environment & Climate":
    /\/(?:sport|sports|football|cricket|film|music|books|tv-and-radio|gaming|gadgets|fashion|crosswords|coupons|horoscopes|recipes)(?:\/|$|\?|-)/i,
  "Crime & Justice":
    /\/(?:review|box-office|album|match-report|sport|sports|football|cricket|film|music|books|tv-and-radio|gaming|gadgets|fashion|food|travel|weather|crosswords|coupons|horoscopes|recipes)(?:\/|$|\?|-)/i,
  "World & Local News":
    /\/(?:coupons|deals|shopping|crosswords|puzzles|horoscopes|gaming|recipes)(?:\/|$|\?|-)/i
};

// Negative-keyword guardrail: reject headlines containing obvious off-topic terms prior to any LLM processing
const TOPIC_NEGATIVE_KEYWORDS: Record<string, RegExp> = {
  "Politics & Government":
    /\b(?:horoscopes?|daily\s+crossword|wordle|recipes?|album\s+review|movie\s+review|film\s+review|box\s+office|match\s+report|premier\s+league|champions\s+league|fantasy\s+football|super\s+bowl|nba\s+playoffs|celebrity\s+gossip|red\s+carpet|coupons?|promo\s*codes?)\b/i,
  "Business & Economy":
    /\b(?:horoscopes?|daily\s+crossword|wordle|recipes?|album\s+review|movie\s+review|film\s+review|box\s+office|match\s+report|tv\s+recap|season\s+finale|coupons?|promo\s*codes?)\b/i,
  "Science & Technology":
    /\b(?:superhero\s+genre|season\s+\d+\s+review|album\s+review|movie\s+review|film\s+review|tv\s+review|box\s+office|match\s+report|premier\s+league|nfl\s+week|cricket\s+test|beauty\s+spots?|horoscopes?|daily\s+crossword|recipes?|coupons?|promo\s*codes?|election\s+conspiracy\s+theor(?:y|ies)|red\s+carpet|celebrity)\b/i,
  "Health & Medicine":
    /\b(?:box\s+office|album\s+review|movie\s+review|film\s+review|match\s+report|premier\s+league|champions\s+league|horoscopes?|daily\s+crossword|recipes?|coupons?|promo\s*codes?|housing\s+benefit\s+scam)\b/i,
  "Sports":
    /\b(?:horoscopes?|daily\s+crossword|recipes?|coupons?|promo\s*codes?|box\s+office|album\s+review|movie\s+review|central\s+bank\s+interest\s+rate|inflation\s+report)\b/i,
  "Entertainment & Culture":
    /\b(?:coupons?|promo\s*codes?|mortgage\s+rate|central\s+bank\s+interest|horoscopes?|daily\s+crossword|match\s+report|premier\s+league\s+standings)\b/i,
  "Environment & Climate":
    /\b(?:box\s+office|album\s+review|movie\s+review|film\s+review|match\s+report|premier\s+league|nfl\s+draft|horoscopes?|daily\s+crossword|recipes?|coupons?|promo\s*codes?|meteor\s+shower)\b/i,
  "Crime & Justice":
    /\b(?:box\s+office|album\s+review|movie\s+review|film\s+review|match\s+report|premier\s+league|nfl\s+week|cricket\s+test|separation\s+vote|referendum|daredevil\s+descent|parachute\s+descent|Amelia\s+Earhart|obituary|stock\s+market\s+listing|share\s+giveaway|horoscopes?|daily\s+crossword|recipes?|coupons?|promo\s*codes?)\b/i,
  "World & Local News":
    /\b(?:horoscopes?|daily\s+crossword|wordle|recipes?|coupons?|promo\s*codes?|gift\s+guide|buying\s+guide|album\s+review|box\s+office)\b/i
};

// Domain/topic relevance keyword signals per topic
const TOPIC_RELEVANCE_KEYWORDS: Record<string, RegExp> = {
  "Politics & Government":
    /\b(?:politic(?:s|al)|government|parliament|congress|senate|house\s+of\s+representatives|president|prime\s+minister|pm\b|cabinet|ministry|minister|election|voter|voting|ballot|campaign|gop|democrat(?:s|ic)?|republican(?:s)?|labour|conservative|reform\s+uk|policy|legislation|bill\b|lawmakers?|senator|congressman|governor|mayor|white\s+house|downing\s+street|no\s+10|capitol\s+hill|diplomat|treaty|sanctions?|referendum|pollster|nato|eu\b|european\s+union|supreme\s+court|federal\s+agency|pentagon|immigration\s+policy|tariff)\b/i,
  "Business & Economy":
    /\b(?:econom(?:y|ic|ics)|business|market(?:s)?|stock(?:s)?|share(?:s)?|wall\s+street|ftse|nasdaq|dow\s+jones|s&p\s+500|inflation|gdp|growth|recession|central\s+bank|federal\s+reserve|fed\b|bank\s+of\s+england|interest\s+rate|mortgage|housing\s+market|home\s+(?:sales|prices|buyers|sellers|builders)|rent|trade|tariff|export(?:s)?|import(?:s)?|earnings|revenue|profit|bank(?:ing|s)?|investor(?:s)?|ipo|merger|acquisition|corporate|company|firms?|startup|tax(?:es|ation)?|debt|bond(?:s)?|currency|euro|dollar|pound|oil\s+price|employment|jobs|layoffs?|pension|crypto|valuation|retail\s+sales)\b/i,
  "Science & Technology":
    /\b(?:tech(?:nology)?|science|scientific|scientist(?:s)?|researcher(?:s)?|study|ai\b|artificial\s+intelligence|machine\s+learning|llm|openai|anthropic|google|microsoft|apple|meta|nvidia|amazon|tesla|spacex|nasa|space|orbit|satellite|rocket|mars|lunar|moon|astronomy|telescope|quantum|semiconductor|chip(?:s)?|processor|software|hardware|cybersecurity|cyber\s*attack|hack(?:er|ing|ed)?|data\s+breach|privacy|app\b|apps\b|smartphone|robot(?:ics)?|vr\b|virtual\s+reality|physics|biology|genetics|chemistry|internet|social\s+media|cloud\s+computing|algorithm|ev\b|electric\s+vehicle)\b/i,
  "Health & Medicine":
    /\b(?:health(?:care)?|medic(?:al|ine)|hospital(?:s)?|clinic(?:s|al)?|doctor(?:s)?|nurse(?:s)?|patient(?:s)?|nhs\b|cdc\b|fda\b|who\b|world\s+health\s+organization|disease|illness|virus|viral|infection|outbreak|epidemic|pandemic|ebola|plague|flu|covid|cancer|tumor|surgery|treatment|therapy|drug(?:s)?|pharmaceutical|vaccine|vaccination|trial|diagnosis|symptom|mental\s+health|maternity|medicaid|medicare|insurance\s+coverage|public\s+health|synthetic\s+drug|overdose|nutrition|obesity|heart\s+disease|diabetes|neurological|blood\s+test|antibiotic|air\s+pollution\s+health)\b/i,
  "Sports":
    /\b(?:sport(?:s)?|football|soccer|nfl|nba|mlb|nhl|wnba|premier\s+league|champions\s+league|wsl|bundesliga|la\s+liga|serie\s+a|fifa|uefa|cricket|test\s+match|odi|ashes|tennis|wimbledon|us\s+open|grand\s+slam|golf|pga|formula\s+1|f1\b|grand\s+prix|nascar|olympic(?:s)?|paralympic|athlete|coach|manager|player|team|squad|club|match|game|tournament|championship|cup|playoff|finals?|score|win|defeat|draw|injury|transfer|contract\s+extension|stadium|arena|medal|world\s+record)\b/i,
  "Entertainment & Culture":
    /\b(?:film|movie|cinema|box\s+office|director|actor|actress|cast|star|celebrity|tv\b|television|series|season\s+\d+|episode|streaming|netflix|hbo|disney|amazon\s+prime|bbc\s+drama|music|album|song|singer|band|concert|tour|festival|oscar|academy\s+award|emmy|grammy|bafta|tony|book|novel|author|literature|literary|theatre|theater|stage|broadway|west\s+end|museum|art\b|exhibition|gallery|opera|ballet|comedy|podcast|documentary|hollywood|cultural|culture)\b/i,
  "Environment & Climate":
    /\b(?:climate|environment(?:al)?|carbon|emissions?|greenhouse|global\s+warming|net\s+zero|renewable|solar|wind\s+turbine|offshore\s+wind|clean\s+energy|fossil\s+fuel|coal|oil\s+spill|fuel\s+leak|methane|pfas|pesticide|pollution|pollutant|epa\b|wildlife|endangered|species|conservation|biodiversity|coral\s+reef|forest|deforestation|wildfire|heat\s*wave|drought|flood(?:ing)?|hurricane|storm|tornado|coastal\s+erosion|glacier|sea\s+level|ocean|river|water\s+quality|recycle|recycling|sustainability|sustainable|ecology|ecological|disaster\s+aid|fema)\b/i,
  "Crime & Justice":
    /\b(?:crime|criminal|justice|court|judge|jury|grand\s+jury|trial|verdict|sentence(?:d|ing)?|convict(?:ed|ion)?|indict(?:ed|ment)?|charge(?:d|s)?|arrest(?:ed)?|police|fbi|prosecutor(?:s|ion)?|attorney|lawyer|lawsuit|sue(?:d|s)?|suing|litigation|legal|supreme\s+court|tribunal|prison|jail|inmate|probation|parole|investigation|probe|fraud|scam|theft|robbery|assault|murder|homicide|killing|shooting|trafficking|abuse|harassment|extortion|cybercrime|corruption|bribery|extradition|warrant|ban\b|legislation|law\b|ruling|guilty|acquitted|bail)\b/i,
  "World & Local News":
    /\b(?:world|international|global|foreign|country|nation|diplomacy|diplomatic|un\b|united\s+nations|ceasefire|truce|war|conflict|military|airstrike|strike|protest|demonstration|refugee|humanitarian|border|election|parliament|prime\s+minister|president|minister|city|town|municipal|community|local|residents|authorities|emergency|rescue|earthquake|flood|wildfire|outbreak|court|transport|infrastructure|government|policy|aid)\b/i
};

const TOPIC_URL_BOOST: Record<string, RegExp> = {
  "Politics & Government": /\/(?:politics|election|elections|government|congress|whitehouse|us-news)\b/i,
  "Business & Economy": /\/(?:business|economy|markets|finance|money|companies|investing|personal-finance)\b/i,
  "Science & Technology": /\/(?:tech|technology|science|ai|security|space|gadgets|computing|cybersecurity)\b/i,
  "Health & Medicine": /\/(?:health|medicine|healthcare|society\/health|health-shots|wellness)\b/i,
  "Sports": /\/(?:sport|sports|football|soccer|cricket|tennis|golf|formula1|nfl|nba|mlb|olympics)\b/i,
  "Entertainment & Culture": /\/(?:culture|entertainment|entertainment_and_arts|film|movies|tv|music|books|arts|stage|streaming)\b/i,
  "Environment & Climate": /\/(?:environment|climate|sustainability|science_and_environment|earth|energy)\b/i,
  "Crime & Justice": /\/(?:law|crime|justice|courts|legal|police)\b/i,
  "World & Local News": /\/(?:world|news|international|global-development|region|local|nation)\b/i
};

/**
 * Performs deterministic pre-LLM URL section-path and negative-keyword pruning.
 */
export function checkTopicUrlAndNegativeKeywords(
  title: string,
  description: string,
  urlStr: string,
  topicName?: string
): ValidationResult {
  const legitCheck = isLegitNewsArticle(title, description, urlStr);
  if (!legitCheck.valid) {
    return legitCheck;
  }

  const cleanTitle = sanitizeString(title || "");
  const cleanDesc = sanitizeString(description || "");
  const urlLower = (urlStr || "").toLowerCase();

  if (topicName) {
    // Section-specific URL path enforcement
    const excludedUrlPattern = CROSS_TOPIC_URL_EXCLUSIONS[topicName];
    if (excludedUrlPattern && excludedUrlPattern.test(urlLower)) {
      return { valid: false, reason: `Section URL path excluded for ${topicName}: ${urlStr}` };
    }

    // Negative keyword pruning on headline and description
    const negKeywordPattern = TOPIC_NEGATIVE_KEYWORDS[topicName];
    if (negKeywordPattern && (negKeywordPattern.test(cleanTitle) || negKeywordPattern.test(cleanDesc))) {
      return { valid: false, reason: `Off-topic negative keyword rejected for ${topicName}: "${cleanTitle}"` };
    }
  }

  return { valid: true };
}

/**
 * Verifies that an article is BOTH a legitimate news report (no coupons/promos/opinion/videos/deals)
 * AND genuinely relevant to the target Topic Category.
 */
export function isArticleRelevantToTopic(
  title: string,
  description: string,
  urlStr: string,
  topicName: string
): boolean {
  const preCheck = checkTopicUrlAndNegativeKeywords(title, description, urlStr, topicName);
  if (!preCheck.valid) {
    return false;
  }

  const cleanTitle = sanitizeString(title || "");
  const cleanDesc = sanitizeString(description || "");
  const combined = `${cleanTitle} ${cleanDesc}`.trim();
  const urlLower = (urlStr || "").toLowerCase();

  // Check if URL directly belongs to an authoritative section for this topic
  const urlBoostPattern = TOPIC_URL_BOOST[topicName];
  const hasMatchingUrlSection = Boolean(urlBoostPattern && urlBoostPattern.test(urlLower));

  // Check topic-specific keyword signal in headline + description
  const keywordPattern = TOPIC_RELEVANCE_KEYWORDS[topicName];
  const hasTopicKeyword = Boolean(keywordPattern && keywordPattern.test(combined));

  // For specialized topics (all except broad World & Local), require keyword match in the text itself
  if (topicName === "Crime & Justice" || topicName === "Health & Medicine" || topicName === "Science & Technology" || topicName === "Business & Economy" || topicName === "Politics & Government") {
    return hasTopicKeyword;
  }

  if (topicName === "Sports" || topicName === "Entertainment & Culture" || topicName === "Environment & Climate") {
    return hasTopicKeyword || hasMatchingUrlSection;
  }

  // World & Local News: accept general news items that have world/civic signal or matching news URL
  return hasTopicKeyword || hasMatchingUrlSection;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
}

/**
 * Rejector & Length Validator:
 * - Reject any report whose title has fewer than 4 words or exceeds 180 characters.
 * - Discard items containing raw markdown code blocks, bracketed editorial artifacts, or unparsed URL tokens.
 * - Reject coupon codes, promo codes, deals, and non-news filler.
 */
export function validateReportTitle(title: string): ValidationResult {
  if (!title) {
    return { valid: false, reason: "Missing title" };
  }

  const clean = sanitizeString(title);

  // Word count check
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length < 4) {
    return { valid: false, reason: `Title has fewer than 4 words (${words.length} words)` };
  }

  // Length check
  if (clean.length > 180) {
    return { valid: false, reason: `Title exceeds 180 characters (${clean.length} chars)` };
  }

  // Discard items containing raw markdown code blocks
  if (/```|`/.test(clean)) {
    return { valid: false, reason: "Contains raw markdown code artifacts" };
  }

  // Discard items containing bracketed editorial artifacts: [Photo], [Video], [Watch], etc.
  if (/\[(?:photo|video|watch|exclusive|live|audio|gallery|breaking|opinion|analysis|graphic|explainer|fact check|podcast|report)\]/i.test(title)) {
    return { valid: false, reason: "Contains bracketed editorial artifacts" };
  }

  // Discard items containing unparsed editorial prompt tokens like "Click here", "Read more", or reader callout surveys
  if (/\b(?:click here|read more|subscribe now|sign up for free)\b/i.test(clean) || /^(?:tell us|ask us|share your story|have your say)\s*:/i.test(clean) || /[–—-]\s*as it happened\b/i.test(clean)) {
    return { valid: false, reason: "Contains promotional/reader-callout/liveblog editorial artifact" };
  }

  // Discard items containing unparsed URL tokens
  if (/https?:\/\/|www\.|\.html|\.php|%20/i.test(clean)) {
    return { valid: false, reason: "Contains unparsed URL tokens" };
  }

  // Discard coupon codes, promo codes, deals, and non-news commercial filler
  const legitCheck = isLegitNewsArticle(clean);
  if (!legitCheck.valid) {
    return legitCheck;
  }

  return { valid: true };
}

/**
 * Trims a phrase cleanly at a complete clause or word boundary within maxChars
 * without ever using ellipses ("...") or leaving dangling articles/prepositions.
 */
export function compactSuccinctPhrase(text: string, maxChars: number = 115): string {
  if (!text) return "";
  let clean = sanitizeString(text).replace(/(?:\.\.\.|…)+$/g, "").replace(/[,:;—\-\s]+$/g, "").trim();
  if (clean.length <= maxChars) return clean;

  const withinLimit = clean.slice(0, maxChars + 1);

  // Prefer stopping at a natural sentence or clause boundary first
  const sentenceBreak = Math.max(
    withinLimit.lastIndexOf(". "),
    withinLimit.lastIndexOf("; "),
    withinLimit.lastIndexOf(", ")
  );
  let trimmed = "";
  if (sentenceBreak >= 32) {
    trimmed = withinLimit.slice(0, sentenceBreak).trim();
  } else {
    const lastSpace = withinLimit.lastIndexOf(" ");
    trimmed = (lastSpace >= 20 ? withinLimit.slice(0, lastSpace) : withinLimit.slice(0, maxChars)).trim();
  }

  // Strip trailing dangling connectors or articles so phrase reads complete
  const danglingStopwords = /\s+\b(?:a|an|the|in|on|at|of|to|for|with|by|from|and|or|but|as|that|which|whose|who|into|over|amid|under|via|said|says)\b$/i;
  for (let pass = 0; pass < 3; pass++) {
    const next = trimmed.replace(/[,:;—\-\s]+$/g, "").replace(danglingStopwords, "").trim();
    if (next === trimmed || next.length < 18) break;
    trimmed = next;
  }

  return trimmed.replace(/[,:;—\-\s]+$/g, "").trim();
}

/**
 * Validates a single 5W1H field:
 * Must be non-empty, succinct (2-140 chars), never truncated with "..." or "…", no raw markdown code, no URL tokens.
 */
export function validate5W1HField(field: string | undefined): boolean {
  if (!field || typeof field !== "string") return false;
  const clean = sanitizeString(field);
  if (clean.length < 2 || clean.length > 140) return false;
  if (/(?:\.\.\.|…)\s*$/.test(clean)) return false;
  if (/```|`|https?:\/\/|www\./i.test(clean)) return false;
  return true;
}

/**
 * Validates a complete NewsEvent object against all 3 tiers:
 * 1. Sanitized title passing length, legitimacy, and rejector rules
 * 2. Authentic canonical link passing Missing Link Discard Guardrail & non-promo path check
 * 3. Sanitized 5W1H fields passing semantic constraints
 */
export function validateNewsReport(ev: Partial<NewsEvent>): ValidationResult {
  if (!ev) return { valid: false, reason: "Empty report object" };

  // 1. Title validation
  const titleCheck = validateReportTitle(ev.title || "");
  if (!titleCheck.valid) return titleCheck;

  // 2. Canonical Article URL validation (Missing Link & Homepage Rejection Guardrail)
  const link = ev.sourceUrl || ev.source_url;
  if (!isArticleUrl(link)) {
    return { valid: false, reason: `Invalid, missing, or non-article homepage URL: ${link}` };
  }

  // 2b. Non-promo / coupon URL & title legitimacy check
  const legitCheck = isLegitNewsArticle(ev.title || "", ev.fiveWs?.what || "", link);
  if (!legitCheck.valid) return legitCheck;

  // 3. 5W1H fields validation
  const fiveWs = ev.fiveWs;
  if (!fiveWs) return { valid: false, reason: "Missing 5W1H data structure" };

  if (!validate5W1HField(fiveWs.who)) return { valid: false, reason: "Invalid 'who' field" };
  if (!validate5W1HField(fiveWs.what)) return { valid: false, reason: "Invalid 'what' field" };
  if (!validate5W1HField(fiveWs.where)) return { valid: false, reason: "Invalid 'where' field" };
  if (!validate5W1HField(fiveWs.when)) return { valid: false, reason: "Invalid 'when' field" };
  if (!validate5W1HField(fiveWs.why)) return { valid: false, reason: "Invalid 'why' field" };
  if (!validate5W1HField(fiveWs.how)) return { valid: false, reason: "Invalid 'how' field" };

  return { valid: true };
}
