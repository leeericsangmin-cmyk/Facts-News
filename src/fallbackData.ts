import { DashboardData, TopicData } from "./types.js";
import {
  sanitizeString,
  cleanCanonicalUrl,
  isArticleUrl,
  resolveCanonicalArticleDate,
  reconcileWhenWithArticleDate
} from "./sanitizer.js";

export function cleanHeadlineTitle(headline: string): string {
  if (!headline) return "Current Official Wire Report";
  let clean = sanitizeString(headline);
  let title = clean.split(/ - | \| | — /)[0].trim();
  
  // Remove news prefix tags
  title = title.replace(/^(?:watch|look up|analysis|live updates?|breaking news|breaking|exclusive|opinion|first on cnn|fact check|explainer):\s*/i, "");
  // Remove conversational question preambles
  title = title.replace(/^(?:when should (?:i|we|you) get|everything to know (?:about|for)|what to know (?:about|for)|what signings did|how did|why does|did (?:the|paul|a)|man finds out his|cause of death for|here is why)\s+/i, "");

  // Remove trailing publisher attributions like ", says BBC"
  title = title.replace(/,\s*(?:says|reports|according to)\s+[A-Za-z0-9\s]+$/i, "");

  let words = title.split(/\s+/).filter(Boolean);
  
  // If splitting on ' - ' made it fewer than 4 words, try using the unsplit clean string
  if (words.length < 4) {
    const unsplitWords = clean.split(/\s+/).filter(Boolean);
    if (unsplitWords.length >= 4) {
      title = clean;
      words = unsplitWords;
    }
  }

  // Guardrail: must be at least 4 words
  if (words.length < 4) {
    if (words.length === 3) {
      title = `Official Wire: ${words.join(" ")}`;
    } else if (words.length === 2) {
      title = `Wire Dispatch: ${words.join(" ")} Confirmed`;
    } else if (words.length === 1) {
      title = `Wire Dispatch Regarding ${words[0]}`;
    } else {
      title = "Current Official Wire Report";
    }
  } else {
    // If title exceeds 170 characters, trim at last full word under 170 chars
    if (title.length > 170) {
      const cut = title.slice(0, 165);
      const lastSpace = cut.lastIndexOf(" ");
      title = (lastSpace > 30 ? cut.slice(0, lastSpace) : cut).trim() + "…";
    }
  }

  const result = title.replace(/[,:;—\-\s]+$/, "");
  return result.slice(0, 180) || "Current Official Wire Report";
}

// Direct canonical publisher mapping table in accordance with fair use and direct publisher attribution
export const PUBLISHER_CANONICAL_DOMAINS: Record<string, string> = {
  "The New York Times": "https://www.nytimes.com",
  "The Washington Post": "https://www.washingtonpost.com",
  "Associated Press": "https://apnews.com",
  "The Guardian": "https://www.theguardian.com",
  "The Guardian Business": "https://www.theguardian.com/business",
  "The Guardian Tech": "https://www.theguardian.com/technology",
  "The Guardian Sport": "https://www.theguardian.com/sport",
  "The Guardian Culture": "https://www.theguardian.com/culture",
  "The Guardian Environment": "https://www.theguardian.com/environment",
  "The Guardian Courts": "https://www.theguardian.com/law",
  "The Guardian International": "https://www.theguardian.com/world",
  "Politico": "https://www.politico.com",
  "Politico Justice": "https://www.politico.com",
  "NBC News": "https://www.nbcnews.com",
  "NBC Sports": "https://www.nbcsports.com",
  "NBC Investigative Unit": "https://www.nbcnews.com/investigations",
  "The Hill": "https://thehill.com",
  "CNN": "https://www.cnn.com",
  "PBS NewsHour": "https://www.pbs.org/newshour",
  "PBS NewsHour Economy": "https://www.pbs.org/newshour/economy",
  "PBS NewsHour Health": "https://www.pbs.org/newshour/health",
  "PBS NewsHour Science": "https://www.pbs.org/newshour/science",
  "PBS NewsHour Law": "https://www.pbs.org/newshour/nation",
  "PBS NewsHour World": "https://www.pbs.org/newshour/world",
  "BBC News": "https://www.bbc.com/news",
  "BBC Business": "https://www.bbc.com/news/business",
  "BBC Technology": "https://www.bbc.com/news/technology",
  "BBC Health": "https://www.bbc.com/news/health",
  "BBC Sport": "https://www.bbc.com/sport",
  "BBC Culture": "https://www.bbc.com/culture",
  "BBC Science & Environment": "https://www.bbc.com/news/science-environment",
  "BBC Legal Affairs": "https://www.bbc.com/news",
  "BBC World News": "https://www.bbc.com/news/world",
  "Reuters": "https://www.reuters.com",
  "Reuters Sports": "https://www.reuters.com/sports",
  "Reuters Environment": "https://www.reuters.com/sustainability",
  "Reuters Health": "https://www.reuters.com/business/healthcare-pharmaceuticals",
  "Reuters Legal": "https://www.reuters.com/legal",
  "Reuters World": "https://www.reuters.com/world",
  "Los Angeles Times": "https://www.latimes.com",
  "CBS News": "https://www.cbsnews.com",
  "CBS Sports": "https://www.cbssports.com",
  "CBS News Justice": "https://www.cbsnews.com",
  "NPR News": "https://www.npr.org",
  "NPR Health": "https://www.npr.org/sections/health-shots",
  "NPR Music": "https://www.npr.org/music",
  "Bloomberg": "https://www.bloomberg.com",
  "Bloomberg News": "https://www.bloomberg.com",
  "Bloomberg Law": "https://www.bloomberglaw.com",
  "Financial Times": "https://www.ft.com",
  "Financial Times Global": "https://www.ft.com/global-economy",
  "The Wall Street Journal": "https://www.wsj.com",
  "CNBC": "https://www.cnbc.com",
  "Yahoo Finance": "https://finance.yahoo.com",
  "Yahoo Sports": "https://sports.yahoo.com",
  "MarketWatch": "https://www.marketwatch.com",
  "Forbes": "https://www.forbes.com",
  "Fortune": "https://fortune.com",
  "Nikkei Asia": "https://asia.nikkei.com",
  "Ars Technica": "https://arstechnica.com",
  "The Verge": "https://www.theverge.com",
  "Wired": "https://www.wired.com",
  "MIT Technology Review": "https://www.technologyreview.com",
  "IEEE Spectrum": "https://spectrum.ieee.org",
  "Nature": "https://www.nature.com",
  "Nature Medicine": "https://www.nature.com/nm",
  "Nature Climate Change": "https://www.nature.com/nclimate",
  "CNET": "https://www.cnet.com",
  "TechCrunch": "https://techcrunch.com",
  "Scientific American": "https://www.scientificamerican.com",
  "Engadget": "https://www.engadget.com",
  "ZDNet": "https://www.zdnet.com",
  "PCMag": "https://www.pcmag.com",
  "New Scientist": "https://www.newscientist.com",
  "World Health Organization": "https://www.who.int",
  "Centers for Disease Control": "https://www.cdc.gov",
  "The Lancet": "https://www.thelancet.com",
  "New England Journal of Medicine": "https://www.nejm.org",
  "STAT News": "https://www.statnews.com",
  "Associated Press Health": "https://apnews.com/hub/health",
  "Associated Press Sports": "https://apnews.com/hub/sports",
  "Associated Press Entertainment": "https://apnews.com/hub/entertainment",
  "Associated Press Environment": "https://apnews.com/hub/climate-and-environment",
  "Associated Press Justice": "https://apnews.com/hub/crime",
  "Associated Press International": "https://apnews.com/hub/world-news",
  "Kaiser Health News": "https://kffhealthnews.org",
  "Johns Hopkins Medicine": "https://www.hopkinsmedicine.org/news",
  "Medical News Today": "https://www.medicalnewstoday.com",
  "American Medical Association": "https://www.ama-assn.org",
  "British Medical Journal": "https://www.bmj.com",
  "ESPN": "https://www.espn.com",
  "The Athletic": "https://theathletic.com",
  "Sports Illustrated": "https://www.si.com",
  "Bleacher Report": "https://bleacherreport.com",
  "Fox Sports": "https://www.foxsports.com",
  "Sky Sports": "https://www.skysports.com",
  "USA Today Sports": "https://www.usatoday.com/sports",
  "Sporting News": "https://www.sportingnews.com",
  "Variety": "https://variety.com",
  "The Hollywood Reporter": "https://www.hollywoodreporter.com",
  "Rolling Stone": "https://www.rollingstone.com",
  "Deadline": "https://deadline.com",
  "Billboard": "https://www.billboard.com",
  "IndieWire": "https://www.indiewire.com",
  "Entertainment Weekly": "https://ew.com",
  "Pitchfork": "https://pitchfork.com",
  "Vanity Fair": "https://www.vanityfair.com",
  "The New Yorker": "https://www.newyorker.com",
  "National Geographic": "https://www.nationalgeographic.com",
  "Inside Climate News": "https://insideclimatenews.org",
  "Environmental News Network": "https://www.enn.com",
  "NASA Earth Observatory": "https://earthobservatory.nasa.gov",
  "Science Magazine": "https://www.science.org",
  "NOAA Climate Portal": "https://www.climate.gov",
  "Carbon Brief": "https://www.carbonbrief.org",
  "Mongabay": "https://news.mongabay.com",
  "Law360": "https://www.law360.com",
  "Department of Justice Dispatch": "https://www.justice.gov/news",
  "Court TV": "https://www.courttv.com",
  "The Marshall Project": "https://www.themarshallproject.org",
  "National Law Journal": "https://www.law.com/nationallawjournal",
  "Al Jazeera": "https://www.aljazeera.com",
  "Al Jazeera English": "https://www.aljazeera.com",
  "France 24": "https://www.france24.com/en",
  "Deutsche Welle": "https://www.dw.com/en",
  "The Japan Times": "https://www.japantimes.co.jp",
  "The Sydney Morning Herald": "https://www.smh.com.au",
  "Toronto Star": "https://www.thestar.com",
  "Euronews": "https://www.euronews.com",
  "International Crisis Group": "https://www.crisisgroup.org",
  "United Nations News": "https://news.un.org"
};

export function getDirectArticleUrl(title: string, rawSourceUrl?: string, publisher?: string): string {
  // Prefer validated article URLs that point directly to an article rather than a main portal
  if (rawSourceUrl && isArticleUrl(rawSourceUrl)) {
    return cleanCanonicalUrl(rawSourceUrl);
  }

  // Emergency fallback to verified publisher portal domain directly
  const pub = (publisher || "").trim();
  if (pub && PUBLISHER_CANONICAL_DOMAINS[pub]) {
    return PUBLISHER_CANONICAL_DOMAINS[pub];
  }

  for (const [name, domain] of Object.entries(PUBLISHER_CANONICAL_DOMAINS)) {
    if (pub && (pub.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(pub.toLowerCase()))) {
      return domain;
    }
  }

  return "https://www.theguardian.com";
}

export function getRelativeRefreshDate(baseDate: Date, index: number): string {
  const daysAgo = index < 3 ? 0 : index < 5 ? 1 : 2;
  const target = new Date(baseDate.getTime() - daysAgo * 24 * 60 * 60 * 1000);
  return target.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric"
  });
}

const rawFallbackNews: DashboardData = {
  lastUpdated: new Date().toISOString(),
  schedule: {
    frequency: "Manual Refresh Only",
    nextRefreshTime: "Manual Trigger Required"
  },
  metrics: {
    totalRequests: 0,
    estimatedTokens: 0,
    lastRequestStatus: "Success",
    rateLimitErrors: 0,
    retriesAttempted: 0
  },
  topics: {
    "Politics & Government": {
      "topicName": "Politics & Government",
      "buttonLabel": "Politics & Govt",
      "events": [
        {
          "id": "pol-1",
          "title": "Failed UK asylum seekers to lose five-day grace period and face immediate removal",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/uk-news/2026/nov/16/failed-uk-asylum-seekers-to-lose-five-day-grace-period-and-face-immediate-removal",
          "source_url": "https://www.theguardian.com/uk-news/2026/nov/16/failed-uk-asylum-seekers-to-lose-five-day-grace-period-and-face-immediate-removal",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Home Secretary Shabana Mahmood and the UK Home Office",
            "what": "Amended a parliamentary bill to authorize the immediate detention and removal of failed asylum seekers",
            "where": "United Kingdom",
            "when": "November 2026",
            "why": "To implement stricter immigration enforcement policies following rejected asylum claims",
            "how": "By amending an existing bill currently before the UK Parliament"
          }
        },
        {
          "id": "pol-2",
          "title": "Supreme Court Rejects Trump Bid to Revive University Research Cuts",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.nytimes.com/2026/11/16/us/politics/supreme-court-trump-university-of-california.html",
          "source_url": "https://www.nytimes.com/2026/11/16/us/politics/supreme-court-trump-university-of-california.html",
          "publisher": "The New York Times",
          "fiveWs": {
            "who": "Supreme Court of the United States",
            "what": "Blocked the Trump administration from cutting millions in grants to University of California researchers",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "The administration sought to cut funding due to alleged ties to diversity initiatives",
            "how": "By refusing to overturn a lower-court ruling"
          }
        },
        {
          "id": "pol-3",
          "title": "UK lost more than it gained from Brexit, Burnham to say ahead of EU summit",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/crp3e1n5kezpo",
          "source_url": "https://www.bbc.co.uk/news/articles/crp3e1n5kezpo",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Prime Minister Andy Burnham",
            "what": "Scheduled to deliver a speech regarding the failure of the current Brexit arrangement",
            "where": "United Kingdom and European Union",
            "when": "November 16, 2026",
            "why": "To prepare for an upcoming EU summit regarding a potential new trade deal",
            "how": "Via a scheduled public speech and diplomatic summit"
          }
        },
        {
          "id": "pol-4",
          "title": "Democrat Jonathan Kreiss-Tomkins flips Alaska’s gubernatorial seat",
          "date": "November 14, 2026",
          "sourceUrl": "https://www.politico.com/news/2026/11/14/jonathan-kreiss-tomkins-wins-alaska-governor-01166573",
          "source_url": "https://www.politico.com/news/2026/11/14/jonathan-kreiss-tomkins-wins-alaska-governor-01166573",
          "publisher": "Politico",
          "fiveWs": {
            "who": "Jonathan Kreiss-Tomkins",
            "what": "Won the gubernatorial election in Alaska",
            "where": "Alaska, United States",
            "when": "November 14, 2026",
            "why": "Statewide electoral results",
            "how": "Through a general election victory"
          }
        },
        {
          "id": "pol-5",
          "title": "Miliband says he won't resign if government approves Rosebank oil field",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/crvg2n8vwyqdo",
          "source_url": "https://www.bbc.co.uk/news/articles/crvg2n8vwyqdo",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Ed Miliband and Energy Secretary Miatta Fahnbulleh",
            "what": "Clarified position on resignation if the Rosebank oil field is approved",
            "where": "United Kingdom",
            "when": "November 2026",
            "why": "Energy policy decision-making regarding the UK's largest untapped oil field",
            "how": "Via statement of political intent"
          }
        },
        {
          "id": "pol-6",
          "title": "Brand statement from prison claiming his innocence ‘appalling’ and could breach rules, says No 10 – as it happened",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/politics/live/2026/nov/16/ed-miliband-russell-brand-andy-burnham-brexit-eu-milburn-review-young-people-employment-uk-politics-latest-news",
          "source_url": "https://www.theguardian.com/politics/live/2026/nov/16/ed-miliband-russell-brand-andy-burnham-brexit-eu-milburn-review-young-people-employment-uk-politics-latest-news",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "UK Prime Minister’s Office (No 10)",
            "what": "Condemned a statement from Russell Brand as potentially breaching prison rules",
            "where": "London, United Kingdom",
            "when": "November 16, 2026",
            "why": "Concerns over the legitimacy of public communications from an inmate",
            "how": "Via official government communication channel"
          }
        },
        {
          "id": "pol-7",
          "title": "Five EU countries announce migrant deportation centre in Rwanda",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cw987343352go",
          "source_url": "https://www.bbc.co.uk/news/articles/cw987343352go",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Germany, Denmark, Austria, Greece, and the Netherlands",
            "what": "Announced a joint project for a return hub for failed asylum seekers",
            "where": "Rwanda",
            "when": "November 2026",
            "why": "To manage and process asylum seeker deportations collectively",
            "how": "Through intergovernmental agreement and policy coordination"
          }
        }
      ]
    },
    "Science & Technology": {
      "topicName": "Science & Technology",
      "buttonLabel": "Science & Tech",
      "events": [
        {
          "id": "sci-1",
          "title": "Windows 0-day dropped by disgruntled researcher hands hackers System rights",
          "date": "November 13, 2026",
          "sourceUrl": "https://arstechnica.com/security/2026/11/windows-0-day-dropped-by-disgruntled-researcher-hands-hackers-system-rights/",
          "source_url": "https://arstechnica.com/security/2026/11/windows-0-day-dropped-by-disgruntled-researcher-hands-hackers-system-rights/",
          "publisher": "Ars Technica",
          "fiveWs": {
            "who": "An unnamed security researcher",
            "what": "Released a zero-day exploit targeting Windows",
            "where": "Global",
            "when": "November 2026",
            "why": "The researcher was disgruntled with the company",
            "how": "By creating a 'SignDrop' exploit that grants local users System rights"
          }
        },
        {
          "id": "sci-2",
          "title": "Vulcan rocket fails during launch, dealing major blow to SpaceX competitors",
          "date": "November 15, 2026",
          "sourceUrl": "https://arstechnica.com/space/2026/11/vulcan-rocket-fails-during-launch-dealing-major-blow-to-spacex-competitors/",
          "source_url": "https://arstechnica.com/space/2026/11/vulcan-rocket-fails-during-launch-dealing-major-blow-to-spacex-competitors/",
          "publisher": "Ars Technica",
          "fiveWs": {
            "who": "United Launch Alliance",
            "what": "Experienced a total mission failure during a rocket launch",
            "where": "United States",
            "when": "November 2026",
            "why": "Technical failure occurring during flight",
            "how": "Launch process malfunctioned, resulting in a loss of the mission"
          }
        },
        {
          "id": "sci-3",
          "title": "The Hubble Space Telescope Is Sinking. NASA Is Looking for Ways to Keep It Afloat",
          "date": "November 13, 2026",
          "sourceUrl": "https://www.wired.com/story/nasa-wants-to-keep-the-hubble-space-telescope-afloat/",
          "source_url": "https://www.wired.com/story/nasa-wants-to-keep-the-hubble-space-telescope-afloat/",
          "publisher": "Wired",
          "fiveWs": {
            "who": "NASA",
            "what": "Requested proposals for Hubble telescope maintenance",
            "where": "United States",
            "when": "November 2026",
            "why": "Anticipated atmospheric reentry by 2034 and existing hardware malfunctions",
            "how": "By soliciting technical proposals from commercial space industry partners"
          }
        },
        {
          "id": "sci-4",
          "title": "Beware the New AI-Fueled Ransomware Boom",
          "date": "November 14, 2026",
          "sourceUrl": "https://www.wired.com/story/beware-the-new-ai-fueled-ransomware-boom/",
          "source_url": "https://www.wired.com/story/beware-the-new-ai-fueled-ransomware-boom/",
          "publisher": "Wired",
          "fiveWs": {
            "who": "Cybersecurity analysts",
            "what": "Identified a trend in AI-assisted ransomware deployment",
            "where": "Global",
            "when": "November 2026",
            "why": "Attackers are utilizing artificial intelligence tools to increase efficiency",
            "how": "By automating components of the attack sequence"
          }
        },
        {
          "id": "sci-5",
          "title": "James Webb telescope finds ice older than the star it orbits",
          "date": "November 14, 2026",
          "sourceUrl": "https://arstechnica.com/science/2026/11/james-webb-telescope-finds-ice-older-than-the-star-it-orbits/",
          "source_url": "https://arstechnica.com/science/2026/11/james-webb-telescope-finds-ice-older-than-the-star-it-orbits/",
          "publisher": "Ars Technica",
          "fiveWs": {
            "who": "James Webb Space Telescope research team",
            "what": "Detected ancient ice samples in a star system",
            "where": "Deep space",
            "when": "November 2026",
            "why": "To study the formation of planetary building blocks",
            "how": "By utilizing infrared imaging capabilities to analyze radiation and collision history"
          }
        },
        {
          "id": "sci-6",
          "title": "GTA 6 hacker pleads guilty after release from secure hospital",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cq99exy89dngo",
          "source_url": "https://www.bbc.co.uk/news/articles/cq99exy89dngo",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Arion Kurtaj",
            "what": "Entered a guilty plea for high-profile cyberattacks",
            "where": "United Kingdom",
            "when": "November 2026",
            "why": "Legal proceedings stemming from historical hacking activities",
            "how": "Official court entry of a guilty plea"
          }
        },
        {
          "id": "sci-7",
          "title": "Microsoft 365 Crawls Back to Life After a 24-Hour Outage",
          "date": "November 13, 2026",
          "sourceUrl": "https://www.wired.com/story/microsoft-365-crawls-back-to-life-after-a-24-hour-outage/",
          "source_url": "https://www.wired.com/story/microsoft-365-crawls-back-to-life-after-a-24-hour-outage/",
          "publisher": "Wired",
          "fiveWs": {
            "who": "Microsoft",
            "what": "Restored services after a major global server failure",
            "where": "Global",
            "when": "November 2026",
            "why": "A faulty software update caused widespread system crashes",
            "how": "By rolling back or correcting the problematic software update"
          }
        }
      ]
    },
    "Business & Economy": {
      "topicName": "Business & Economy",
      "buttonLabel": "Business & Economy",
      "events": [
        {
          "id": "bus-1",
          "title": "Digital-only banks could be forced to fund high street banking",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/business/2026/nov/16/digital-only-banks-monzo-revolut-fund-high-street-banking-facilities",
          "source_url": "https://www.theguardian.com/business/2026/nov/16/digital-only-banks-monzo-revolut-fund-high-street-banking-facilities",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Treasury-backed review commissioners",
            "what": "Proposed funding requirements for digital banks",
            "where": "United Kingdom",
            "when": "Monday",
            "why": "To protect face-to-face financial services and address dwindling in-person banking options for nearly 3 million people",
            "how": "Via an access to banking review commissioned by the Treasury"
          }
        },
        {
          "id": "bus-2",
          "title": "Fed Chairman Highlights Economic Uncertainty of A.I. Boom",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.nytimes.com/2026/11/16/business/economy/warsh-ai-economy.html",
          "source_url": "https://www.nytimes.com/2026/11/16/business/economy/warsh-ai-economy.html",
          "publisher": "The New York Times",
          "fiveWs": {
            "who": "Federal Reserve Chairman Kevin M. Warsh",
            "what": "Assigned a task force to explore technology productivity gains",
            "where": "United States",
            "when": "Recent news cycle",
            "why": "To understand how new technologies could impact the labor market and economic uncertainty",
            "how": "By assigning a dedicated task force"
          }
        },
        {
          "id": "bus-3",
          "title": "Great Britain’s oldest renewables projects could rake in nearly £9bn next year",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/business/2026/nov/16/great-britain-renewable-energy-subsidies-wind-solar",
          "source_url": "https://www.theguardian.com/business/2026/nov/16/great-britain-renewable-energy-subsidies-wind-solar",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "ECU analysts",
            "what": "Revealed potential multi-billion-pound wind and solar windfalls",
            "where": "Great Britain",
            "when": "Next year",
            "why": "Due to soaring market prices under legacy renewables subsidy schemes",
            "how": "Using independent research and market price analysis"
          }
        },
        {
          "id": "bus-4",
          "title": "Elon Musk Dreams of Merging Tesla and SpaceX in Move Toward Tech Supremacy",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.nytimes.com/2026/11/16/business/elon-musk-tesla-spacex-conglomerate.html",
          "source_url": "https://www.nytimes.com/2026/11/16/business/elon-musk-tesla-spacex-conglomerate.html",
          "publisher": "The New York Times",
          "fiveWs": {
            "who": "Elon Musk",
            "what": "Proposed corporate merger between Tesla and SpaceX",
            "where": "United States",
            "when": "Recent news cycle",
            "why": "To pursue tech supremacy through sprawling corporate combinations",
            "how": "By driving strategic business discussions toward conglomerate formation"
          }
        },
        {
          "id": "bus-5",
          "title": "Faisal Islam: What's in the Brexit reset food deal and are there trade-offs?",
          "date": "November 15, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/c6wy4l8nl42wo",
          "source_url": "https://www.bbc.co.uk/news/articles/c6wy4l8nl42wo",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "EU minister Hamish Falconer",
            "what": "Outlined terms of a new Brexit food deal",
            "where": "United Kingdom and European Union",
            "when": "Recent news cycle",
            "why": "To establish new trade terms and policy influence",
            "how": "Through international trade negotiations and ministerial statements"
          }
        },
        {
          "id": "bus-6",
          "title": "Anthropic’s Wall Street whisperer: Meet CFO Krishna Rao",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.cnbc.com/2026/11/16/anthropic-cfo-krishna-rao-ipo.html",
          "source_url": "https://www.cnbc.com/2026/11/16/anthropic-cfo-krishna-rao-ipo.html",
          "publisher": "CNBC",
          "fiveWs": {
            "who": "Anthropic CFO Krishna Rao",
            "what": "Gained financial media attention amid initial public offering preparations",
            "where": "United States",
            "when": "Upcoming IPO period",
            "why": "Driven by corporate milestones and upcoming public stock market entry",
            "how": "Through executive positioning and financial market preparations"
          }
        },
        {
          "id": "bus-7",
          "title": "Rare-earth stocks sinks deeper into the red. Here’s the latest catalyst.",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.marketwatch.com/story/rare-earth-stocks-sinks-deeper-into-the-red-heres-the-latest-catalyst-3033c8d0",
          "source_url": "https://www.marketwatch.com/story/rare-earth-stocks-sinks-deeper-into-the-red-heres-the-latest-catalyst-3033c8d0",
          "publisher": "MarketWatch",
          "fiveWs": {
            "who": "Market analysts",
            "what": "Lowered sales estimates causing stock slide",
            "where": "United States",
            "when": "Recent news cycle",
            "why": "Reflecting weaker commercial projections for rare-earth companies",
            "how": "By adjusting financial forecasts downward by 10 percent"
          }
        }
      ]
    },
    "Entertainment & Culture": {
      "topicName": "Entertainment & Culture",
      "buttonLabel": "Entertainment",
      "events": [
        {
          "id": "ent-1",
          "title": "Glenn Close cries! John Malkovich weeps! But it’s Nathan Fielder everyone wants to talk to at the honorary Oscars",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/film/2026/nov/16/governers-awards-honorary-oscars",
          "source_url": "https://www.theguardian.com/film/2026/nov/16/governers-awards-honorary-oscars",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "The Academy of Motion Picture Arts and Sciences",
            "what": "Hosted the annual Governors Awards ceremony",
            "where": "Ray Dolby Ballroom, Hollywood",
            "when": "November 16, 2026",
            "why": "To present honorary Oscars and celebrate cinematic achievement",
            "how": "By organizing a formal industry gathering for 700 attendees"
          }
        },
        {
          "id": "ent-2",
          "title": "New James Bond announced ... and the name’s Pattinson, Robert Pattinson",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/film/2026/nov/16/new-james-bond-announced-and-the-names-pattinson-robert-pattinson",
          "source_url": "https://www.theguardian.com/film/2026/nov/16/new-james-bond-announced-and-the-names-pattinson-robert-pattinson",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Robert Pattinson",
            "what": "Confirmed as the seventh official James Bond actor",
            "where": "United Kingdom",
            "when": "November 16, 2026",
            "why": "Succession to Daniel Craig",
            "how": "Via official James Bond social media accounts"
          }
        },
        {
          "id": "ent-3",
          "title": "Raye, Rosalía and Dolly Parton recognised in Grammy nominations",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cq9vwkggpx73o",
          "source_url": "https://www.bbc.co.uk/news/articles/cq9vwkggpx73o",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Raye, Rosalía, and Dolly Parton",
            "what": "Received Grammy award nominations",
            "where": "United States",
            "when": "November 2026",
            "why": "Recognition for musical contributions",
            "how": "Through official Grammy selection process"
          }
        },
        {
          "id": "ent-4",
          "title": "Gwen Stefani Will Celebrate Orange County Roots by Performing at Grand Opening of OCVIBE's 5,000-Seat Concert Hall This Spring",
          "date": "November 16, 2026",
          "sourceUrl": "https://variety.com/2026/music/news/gwen-stefani-ocvibe-concert-hall-anaheim-grand-opening-1236949277/",
          "source_url": "https://variety.com/2026/music/news/gwen-stefani-ocvibe-concert-hall-anaheim-grand-opening-1236949277/",
          "publisher": "Variety",
          "fiveWs": {
            "who": "Gwen Stefani",
            "what": "Scheduled a concert performance for a grand opening",
            "where": "Anaheim, California",
            "when": "Spring 2027",
            "why": "To celebrate Orange County roots at new venue",
            "how": "By booking the inaugural performance at the 5,000-seat hall"
          }
        },
        {
          "id": "ent-5",
          "title": "Netflix Orders Harlan Coben Limited Series 'The Innocent' From 'I Will Find You' Team",
          "date": "November 16, 2026",
          "sourceUrl": "https://variety.com/2026/tv/news/netflix-harlan-coben-the-innocent-i-will-find-you-1236949157/",
          "source_url": "https://variety.com/2026/tv/news/netflix-harlan-coben-the-innocent-i-will-find-you-1236949157/",
          "publisher": "Variety",
          "fiveWs": {
            "who": "Netflix",
            "what": "Ordered a new limited series based on a novel",
            "where": "Texas, United States",
            "when": "November 2026",
            "why": "Strategic book-to-screen adaptation initiative",
            "how": "Announced during Texas Book Festival"
          }
        },
        {
          "id": "ent-6",
          "title": "Russell Brand: Open Secret review – a real tribute to the journalists and victims who brought him to justice",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/tv-and-radio/2026/nov/16/russell-brand-open-secret-review-a-real-tribute-to-the-journalists-and-victims-who-brought-him-to-justice",
          "source_url": "https://www.theguardian.com/tv-and-radio/2026/nov/16/russell-brand-open-secret-review-a-real-tribute-to-the-journalists-and-victims-who-brought-him-to-justice",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Russell Brand",
            "what": "Subject of a new documentary review",
            "where": "United Kingdom",
            "when": "November 16, 2026",
            "why": "Documenting investigative journalism into his behavior",
            "how": "Through the release of a feature-length film"
          }
        },
        {
          "id": "ent-7",
          "title": "Killer tunes: how Grand Theft Auto conquered the music world",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/games/2026/nov/16/auto-tunes-music-grand-theft-auto-conquered-zeitgeist-gta",
          "source_url": "https://www.theguardian.com/games/2026/nov/16/auto-tunes-music-grand-theft-auto-conquered-zeitgeist-gta",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Flying Lotus, Wavves, Nite Jewel",
            "what": "Analyzed the influence of game soundtracks",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "Exploring cultural significance of the series",
            "how": "Through expert reflection and journalism"
          }
        }
      ]
    },
    "Sports": {
      "topicName": "Sports",
      "buttonLabel": "Sports Wire",
      "events": [
        {
          "id": "spo-1",
          "title": "Switzerland v Scotland, Germany v Netherlands, and more: Nations League – live",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/football/live/2026/nov/16/switzerland-v-scotland-germany-v-netherlands-and-more-nations-league-live",
          "source_url": "https://www.theguardian.com/football/live/2026/nov/16/switzerland-v-scotland-germany-v-netherlands-and-more-nations-league-live",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Switzerland, Scotland, Germany, and the Netherlands national teams",
            "what": "Contest various Nations League football matches",
            "where": "Europe",
            "when": "November 16, 2026",
            "why": "Scheduled Nations League tournament competition",
            "how": "Via professional association football match play"
          }
        },
        {
          "id": "spo-2",
          "title": "How Frank can restore reputation and save Crystal Palace",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/sport/football/articles/cmge3y2qjlyro",
          "source_url": "https://www.bbc.co.uk/sport/football/articles/cmge3y2qjlyro",
          "publisher": "BBC Sport",
          "fiveWs": {
            "who": "Thomas Frank and Crystal Palace",
            "what": "Appointed as the new manager of the professional football club",
            "where": "Selhurst Park, London, England",
            "when": "November 2026",
            "why": "To rebuild the team's standing and improve performance",
            "how": "Through a formal management hiring process"
          }
        },
        {
          "id": "spo-3",
          "title": "Why Jeff Lebby fired 2 Mississippi State assistant coaches a game after saying he wouldn't",
          "date": "November 16, 2026",
          "sourceUrl": "https://sports.yahoo.com/articles/why-jeff-lebby-fired-2-201710263.html",
          "source_url": "https://sports.yahoo.com/articles/why-jeff-lebby-fired-2-201710263.html",
          "publisher": "The Clarion Ledger",
          "fiveWs": {
            "who": "Jeff Lebby and Mississippi State football staff",
            "what": "Terminated two assistant coach positions",
            "where": "Mississippi, United States",
            "when": "November 2026",
            "why": "Following a 41-9 defeat to Auburn",
            "how": "Through administrative personnel changes"
          }
        },
        {
          "id": "spo-4",
          "title": "Thomas Frank confirmed as Crystal Palace manager after Pierre Sage’s sacking",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/football/2026/nov/16/thomas-frank-confirmed-crystal-palace-manager-pierre-sage",
          "source_url": "https://www.theguardian.com/football/2026/nov/16/thomas-frank-confirmed-crystal-palace-manager-pierre-sage",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Thomas Frank and Crystal Palace",
            "what": "Signed a two-and-a-half-year managerial contract",
            "where": "London, England",
            "when": "November 16, 2026",
            "why": "To succeed Pierre Sage following his sacking",
            "how": "By signing a two-and-a-half-year employment deal"
          }
        },
        {
          "id": "spo-5",
          "title": "Robertson eclipses Dalglish to become Scotland's most capped man",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/sport/football/articles/cjp3v5r9enp1o",
          "source_url": "https://www.bbc.co.uk/sport/football/articles/cjp3v5r9enp1o",
          "publisher": "BBC Sport",
          "fiveWs": {
            "who": "Andy Robertson",
            "what": "Set the national record for most caps for the Scotland men's team",
            "where": "Switzerland",
            "when": "November 16, 2026",
            "why": "Making his 103rd international appearance",
            "how": "By participating in a Nations League match against Switzerland"
          }
        },
        {
          "id": "spo-6",
          "title": "Three Bucs defenders emerging as difference-makers this season",
          "date": "November 16, 2026",
          "sourceUrl": "https://sports.yahoo.com/articles/three-bucs-defenders-emerging-difference-201524986.html",
          "source_url": "https://sports.yahoo.com/articles/three-bucs-defenders-emerging-difference-201524986.html",
          "publisher": "Buccaneers Wire",
          "fiveWs": {
            "who": "Tampa Bay Buccaneers defenders",
            "what": "Reported on the emergence of three specific defensive players",
            "where": "Tampa, Florida",
            "when": "November 2026",
            "why": "To highlight performance improvements",
            "how": "Through journalistic evaluation of current season statistics"
          }
        },
        {
          "id": "spo-7",
          "title": "We want to win it’: Tuchel says Nations League can set up England for Euro 2028 glory",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/football/2026/nov/16/england-winning-nations-league-euro-2028-thomas-tuchel",
          "source_url": "https://www.theguardian.com/football/2026/nov/16/england-winning-nations-league-euro-2028-thomas-tuchel",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Thomas Tuchel and the England national football team",
            "what": "Identified the Nations League as preparation for Euro 2028",
            "where": "Metropolitano Stadium, Madrid, Spain",
            "when": "November 16, 2026",
            "why": "To gain momentum and seeding for future championships",
            "how": "By winning a match against Spain"
          }
        }
      ]
    },
    "Health & Medicine": {
      "topicName": "Health & Medicine",
      "buttonLabel": "Health & Medicine",
      "events": [
        {
          "id": "hea-1",
          "title": "American Global Health Aid Isn’t Dead. It’s Changing.",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.nytimes.com/2026/11/16/world/american-global-health-aid-isnt-dead-its-changing.html",
          "source_url": "https://www.nytimes.com/2026/11/16/world/american-global-health-aid-isnt-dead-its-changing.html",
          "publisher": "The New York Times",
          "fiveWs": {
            "who": "The Trump administration",
            "what": "Restructured international public health aid programs",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "To implement an America First policy",
            "how": "By modifying existing global health aid program structures"
          }
        },
        {
          "id": "hea-2",
          "title": "STAT+: In a win for MAHA, FDA creates new regulatory category for the supplement NAC",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.statnews.com/2026/11/16/fda-proposes-new-category-supplement-nac/",
          "source_url": "https://www.statnews.com/2026/11/16/fda-proposes-new-category-supplement-nac/",
          "publisher": "STAT News",
          "fiveWs": {
            "who": "U.S. Food and Drug Administration",
            "what": "Established a new regulatory category for the supplement N-acetylcysteine",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "To address the legal gray area surrounding its sale",
            "how": "Via formal regulatory proposal"
          }
        },
        {
          "id": "hea-3",
          "title": "These Governors-Elect Campaigned on Expanding Medicaid. It Won't Be Easy.",
          "date": "November 16, 2026",
          "sourceUrl": "https://kffhealthnews.org/medicaid/democrats-medicaid-expansion-governors-lance-bottoms-hinojosa-crowley-georgia-texas-wisconsin/",
          "source_url": "https://kffhealthnews.org/medicaid/democrats-medicaid-expansion-governors-lance-bottoms-hinojosa-crowley-georgia-texas-wisconsin/",
          "publisher": "Kaiser Health News",
          "fiveWs": {
            "who": "Governors-elect",
            "what": "Promised the expansion of state Medicaid programs",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "To broaden access to government health insurance for low-income populations",
            "how": "By winning elections on a platform of policy reform"
          }
        },
        {
          "id": "hea-4",
          "title": "Cancer 'sponge' tests could be offered to more people with bad indigestion",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cm5y13q0gx97o",
          "source_url": "https://www.bbc.co.uk/news/articles/cm5y13q0gx97o",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Medical authorities",
            "what": "Expanded availability of sponge-on-a-string cancer diagnostic tests",
            "where": "United Kingdom",
            "when": "November 16, 2026",
            "why": "To provide an alternative to endoscopy in primary care settings",
            "how": "By utilizing a minimally invasive diagnostic screening device"
          }
        },
        {
          "id": "hea-5",
          "title": "Ministers to end Palantir’s contract with NHS in England in 2029",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/society/2026/nov/16/ministers-to-end-palantir-contract-nhs-england-2029",
          "source_url": "https://www.theguardian.com/society/2026/nov/16/ministers-to-end-palantir-contract-nhs-england-2029",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Department of Health and Social Care",
            "what": "Scheduled the termination of the Palantir contract for 2029",
            "where": "England",
            "when": "November 16, 2026",
            "why": "To transition toward British-based healthcare technology providers",
            "how": "By extending the existing contract for two additional years"
          }
        },
        {
          "id": "hea-6",
          "title": "This Cancer Kills Children in a Year. Research Has Been Stalled for a Year.",
          "date": "November 15, 2026",
          "sourceUrl": "https://www.nytimes.com/2026/11/15/well/brain-cancer-children-dipg.html",
          "source_url": "https://www.nytimes.com/2026/11/15/well/brain-cancer-children-dipg.html",
          "publisher": "The New York Times",
          "fiveWs": {
            "who": "Pediatric Brain Tumor Consortium",
            "what": "Ceased medical research operations on childhood brain cancer",
            "where": "United States",
            "when": "November 15, 2026",
            "why": "Government administrative decision to end funding/support",
            "how": "By closing the research entity"
          }
        },
        {
          "id": "hea-7",
          "title": "STAT+: Expert warns of battleground over global access to newer GLP-1 drugs for obesity",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.statnews.com/pharmalot/2026/11/16/semaglutide-obesity-glp1-access-medicines-low-income-countries/",
          "source_url": "https://www.statnews.com/pharmalot/2026/11/16/semaglutide-obesity-glp1-access-medicines-low-income-countries/",
          "publisher": "STAT News",
          "fiveWs": {
            "who": "Health policy analysts",
            "what": "Highlighted potential conflict over global drug access for obesity",
            "where": "Global",
            "when": "November 16, 2026",
            "why": "Rising demand for weight-loss medications like semaglutide",
            "how": "By analyzing pharmaceutical distribution and equity issues"
          }
        }
      ]
    },
    "Environment & Climate": {
      "topicName": "Environment & Climate",
      "buttonLabel": "Climate & Earth",
      "events": [
        {
          "id": "env-1",
          "title": "Surge of US datacenters adds equivalent of Denmark’s annual emissions, study finds",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/us-news/2026/nov/16/datacenter-emissions-study",
          "source_url": "https://www.theguardian.com/us-news/2026/nov/16/datacenter-emissions-study",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "US hyperscaler datacenters",
            "what": "Emitted approximately 25.7 million metric tons of carbon dioxide",
            "where": "United States",
            "when": "November 2026",
            "why": "To meet vast energy needs driven by the growth of artificial intelligence",
            "how": "By drawing upon power sources to support large-scale datacenter operations"
          }
        },
        {
          "id": "env-2",
          "title": "Wildfire Lawsuits Against Utilities Fuel a Debate Over Who Should Pay",
          "date": "November 16, 2026",
          "sourceUrl": "https://insideclimatenews.org/news/16112026/wildfire-legal-actions-against-utilities/",
          "source_url": "https://insideclimatenews.org/news/16112026/wildfire-legal-actions-against-utilities/",
          "publisher": "Inside Climate News",
          "fiveWs": {
            "who": "Utility companies and wildfire litigators",
            "what": "Initiated legal disputes over financial liability for wildfire damages",
            "where": "Boulder, Colorado",
            "when": "December 2025",
            "why": "Extreme weather conditions and drought increased fire risk",
            "how": "By filing lawsuits against power providers"
          }
        },
        {
          "id": "env-3",
          "title": "Winemakers are learning that conservation can be good for business",
          "date": "November 14, 2026",
          "sourceUrl": "https://arstechnica.com/science/2026/11/winemakers-are-learning-that-conservation-can-be-good-for-business/",
          "source_url": "https://arstechnica.com/science/2026/11/winemakers-are-learning-that-conservation-can-be-good-for-business/",
          "publisher": "Ars Technica",
          "fiveWs": {
            "who": "Vineyard operators",
            "what": "Adopted conservation practices like using healthier soils and fewer chemicals",
            "where": "General wine regions",
            "when": "November 2026",
            "why": "To improve ecosystem health and business sustainability",
            "how": "By transitioning to native plant cultivation and reducing chemical inputs"
          }
        },
        {
          "id": "env-4",
          "title": "Summer heatwave put bin crews lives at risk",
          "date": "November 13, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cj1dv5q21wdxo",
          "source_url": "https://www.bbc.co.uk/news/articles/cj1dv5q21wdxo",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "UK waste collection crews",
            "what": "Faced severe occupational health risks during extreme weather",
            "where": "United Kingdom",
            "when": "Summer 2026",
            "why": "Record-breaking temperatures caused by climate change",
            "how": "By working in extreme heat conditions"
          }
        },
        {
          "id": "env-5",
          "title": "How Wildfire Litigation Became Big Business in America",
          "date": "November 15, 2026",
          "sourceUrl": "https://insideclimatenews.org/news/15112026/wildfire-litigation-booming-business/",
          "source_url": "https://insideclimatenews.org/news/15112026/wildfire-litigation-booming-business/",
          "publisher": "Inside Climate News",
          "fiveWs": {
            "who": "Wildfire litigation firms",
            "what": "Increased legal actions against entities linked to wildfire ignitions",
            "where": "Northern California, USA",
            "when": "November 2018",
            "why": "Environmental conditions primed areas for destruction",
            "how": "By pursuing damages through the court system"
          }
        },
        {
          "id": "env-6",
          "title": "Working in Cape Cod’s waters, he saw an unusual clam. It was the start of an invasion",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/environment/2026/nov/16/cape-cod-invasive-manila-clams",
          "source_url": "https://www.theguardian.com/environment/2026/nov/16/cape-cod-invasive-manila-clams",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Harvester Ernie Eldredge and scientists",
            "what": "Identified a non-native, potentially harmful clam species",
            "where": "Chatham, Massachusetts",
            "when": "November 2026",
            "why": "Environmental shifts in tidal ecosystems",
            "how": "Through manual harvesting and subsequent identification"
          }
        },
        {
          "id": "env-7",
          "title": "Flood victim, 95, lived in Wetherspoons until she died after her home was destroyed",
          "date": "November 12, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cqe8r8ngjepjo",
          "source_url": "https://www.bbc.co.uk/news/articles/cqe8r8ngjepjo",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Jean Powell",
            "what": "Experienced long-term displacement following flood damage",
            "where": "United Kingdom",
            "when": "Recent news cycle",
            "why": "River Monnow burst its banks",
            "how": "By residing in a Wetherspoons hotel after home was destroyed"
          }
        }
      ]
    },
    "World & Local News": {
      "topicName": "World & Local News",
      "buttonLabel": "World & Local",
      "events": [
        {
          "id": "wor-1",
          "title": "Five EU countries announce migrant deportation centre in Rwanda",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cw987343352go",
          "source_url": "https://www.bbc.co.uk/news/articles/cw987343352go",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Germany, Denmark, Austria, Greece and the Netherlands",
            "what": "Announced a joint return hub for failed asylum seekers",
            "where": "Rwanda",
            "when": "November 2026",
            "why": "To implement the EU's newly agreed returns law for individuals who have exhausted appeal avenues",
            "how": "By establishing an offshore center in Rwanda for the removal of non-legal residents"
          }
        },
        {
          "id": "wor-2",
          "title": "Five EU states announce plans for immigration ‘return hubs’ in Rwanda",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/world/2026/nov/16/eu-states-immigration-return-hubs-rwanda",
          "source_url": "https://www.theguardian.com/world/2026/nov/16/eu-states-immigration-return-hubs-rwanda",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Germany, Austria, Netherlands, Denmark and Greece",
            "what": "Announced plans to establish an offshore centre for rejected asylum seekers",
            "where": "Rwanda",
            "when": "November 16, 2026",
            "why": "To utilize the EU's newly agreed returns law for those without legal rights to stay in Europe",
            "how": "Creating a pilot scheme for deportations to a third country"
          }
        },
        {
          "id": "wor-3",
          "title": "Nationwide ground stop could cost US airlines hundreds of millions",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.aljazeera.com/news/2026/11/16/nationwide-ground-stop-could-cost-us-airlines-hundreds-of-millions",
          "source_url": "https://www.aljazeera.com/news/2026/11/16/nationwide-ground-stop-could-cost-us-airlines-hundreds-of-millions",
          "publisher": "Al Jazeera",
          "fiveWs": {
            "who": "US Transportation Secretary Duffy and US airlines",
            "what": "Requested $50 billion from Congress for FAA system modernization",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "To address financial and operational impacts of nationwide ground stops",
            "how": "Via official funding request to Congress"
          }
        },
        {
          "id": "wor-4",
          "title": "Yemeni forces retreat to defend port city from Houthis",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cqvg2xgyvnjpo",
          "source_url": "https://www.bbc.co.uk/news/articles/cqvg2xgyvnjpo",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Saudi-backed forces",
            "what": "Retreated from Bab al-Mandab Strait to protect Aden",
            "where": "Aden, Yemen",
            "when": "November 16, 2026",
            "why": "To defend the interim capital from Houthi advances",
            "how": "By moving troops and repositioning defensive lines"
          }
        },
        {
          "id": "wor-5",
          "title": "US basketball player arrested with 75lb of marijuana at Nigerian airport, say authorities",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/sport/2026/nov/16/us-basketball-player-arrested-with-75lb-of-marijuana-at-nigerian-airport-say-authorities",
          "source_url": "https://www.theguardian.com/sport/2026/nov/16/us-basketball-player-arrested-with-75lb-of-marijuana-at-nigerian-airport-say-authorities",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Greene Da’monte Khiree and Nigeria’s National Drug Law Enforcement Agency",
            "what": "Arrested an American for allegedly attempting to smuggle 75lb of marijuana",
            "where": "Lagos, Nigeria",
            "when": "November 11, 2026",
            "why": "Drug trafficking offenses",
            "how": "By intercepting the suspect at the airport upon arrival from Thailand via UAE"
          }
        },
        {
          "id": "wor-6",
          "title": "Israeli opposition accuses Netanyahu of attempted ‘coup",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.aljazeera.com/news/2026/11/16/israeli-opposition-accuses-netanyahu-of-attempted-coup",
          "source_url": "https://www.aljazeera.com/news/2026/11/16/israeli-opposition-accuses-netanyahu-of-attempted-coup",
          "publisher": "Al Jazeera",
          "fiveWs": {
            "who": "Israeli opposition parties and Prime Minister Benjamin Netanyahu",
            "what": "Called for an investigation into reports regarding the Prime Minister's office",
            "where": "Israel",
            "when": "November 16, 2026",
            "why": "Allegations that the PM's office attempted to frame Arab parties",
            "how": "Through formal accusations and calls for a public inquiry"
          }
        },
        {
          "id": "wor-7",
          "title": "Relocation of Cape Town baboons to sanctuary ignites heated protests",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/world/2026/nov/16/cape-town-baboons-relocation-protests",
          "source_url": "https://www.theguardian.com/world/2026/nov/16/cape-town-baboons-relocation-protests",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Cape Town local authorities and demonstrators",
            "what": "Relocated a troop of baboons, triggering protests",
            "where": "Cape Town, South Africa",
            "when": "November 13-14, 2026",
            "why": "To mitigate human-wildlife conflict",
            "how": "By capturing the baboons and transferring them to a sanctuary"
          }
        }
      ]
    },
    "Crime & Justice": {
      "topicName": "Crime & Justice",
      "buttonLabel": "Justice & Law",
      "events": [
        {
          "id": "cri-1",
          "title": "Ministry of Justice investigating Russell Brand message from prison claiming he is not guilty",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/news/2026/nov/16/ministry-of-justice-investigating-russell-brand-message",
          "source_url": "https://www.theguardian.com/news/2026/nov/16/ministry-of-justice-investigating-russell-brand-message",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Ministry of Justice",
            "what": "Launched an investigation into Russell Brand",
            "where": "United Kingdom",
            "when": "November 16, 2026",
            "why": "Alleged breach of prison rules regarding public statements of innocence",
            "how": "Initiating a formal probe following the publication of a video message on YouTube"
          }
        },
        {
          "id": "cri-2",
          "title": "Cornell announces full review of Greek life after scrutiny over sexual assault case",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.theguardian.com/us-news/2026/nov/16/cornell-review-greek-life-sexual-assault-case",
          "source_url": "https://www.theguardian.com/us-news/2026/nov/16/cornell-review-greek-life-sexual-assault-case",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "Cornell University",
            "what": "Announced a full review of fraternity and sorority systems",
            "where": "Ithaca, New York",
            "when": "November 16, 2026",
            "why": "Scrutiny stemming from a prior gang-rape incident at a fraternity house",
            "how": "Official announcement from university president Michael Kotlikoff"
          }
        },
        {
          "id": "cri-3",
          "title": "High court rejects challenge to Maryland gun ban in sensitive places",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.cbsnews.com/news/supreme-court-maryland-gun-laws-sensitive-places/",
          "source_url": "https://www.cbsnews.com/news/supreme-court-maryland-gun-laws-sensitive-places/",
          "publisher": "CBS News",
          "fiveWs": {
            "who": "Supreme Court",
            "what": "Rejected a legal challenge to gun control laws",
            "where": "Maryland, United States",
            "when": "Recent news cycle",
            "why": "To maintain a lower court decision upholding the ban",
            "how": "By declining to hear the appeal"
          }
        },
        {
          "id": "cri-4",
          "title": "Supreme Court Rejects Trump Bid to Revive University Research Cuts",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.nytimes.com/2026/11/16/us/politics/supreme-court-trump-university-of-california.html",
          "source_url": "https://www.nytimes.com/2026/11/16/us/politics/supreme-court-trump-university-of-california.html",
          "publisher": "The New York Times",
          "fiveWs": {
            "who": "Supreme Court",
            "what": "Rejected an administration attempt to cut university grants",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "Conflict over diversity initiatives and federal funding",
            "how": "Leaving in place a lower-court ruling against the administration"
          }
        },
        {
          "id": "cri-5",
          "title": "Lindsay Clancy to face retrial next year for deaths of her three children",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.bbc.co.uk/news/articles/cw5y1v8de35go",
          "source_url": "https://www.bbc.co.uk/news/articles/cw5y1v8de35go",
          "publisher": "BBC News",
          "fiveWs": {
            "who": "Lindsay Clancy",
            "what": "Scheduled for a retrial on murder charges",
            "where": "Massachusetts, United States",
            "when": "Next year",
            "why": "Previous jury failed to reach a verdict",
            "how": "Judicial scheduling order"
          }
        },
        {
          "id": "cri-6",
          "title": "ICE agents pepper spray pregnant US citizen in California, video shows",
          "date": "November 17, 2026",
          "sourceUrl": "https://www.theguardian.com/us-news/2026/nov/16/ice-agents-pepper-spray-pregnant-california-citizen",
          "source_url": "https://www.theguardian.com/us-news/2026/nov/16/ice-agents-pepper-spray-pregnant-california-citizen",
          "publisher": "The Guardian",
          "fiveWs": {
            "who": "ICE agents",
            "what": "Pepper-sprayed and arrested a pregnant US citizen",
            "where": "Modesto, California",
            "when": "November 15, 2026",
            "why": "A confrontation during a protest outside a county jail",
            "how": "By deploying pepper spray and physically taking the individual to the ground"
          }
        },
        {
          "id": "cri-7",
          "title": "Hawley, Durbin introduce Roblox safety bill ahead of hearing",
          "date": "November 16, 2026",
          "sourceUrl": "https://www.cbsnews.com/news/roblox-bill-josh-hawley-dick-durbin/",
          "source_url": "https://www.cbsnews.com/news/roblox-bill-josh-hawley-dick-durbin/",
          "publisher": "CBS News",
          "fiveWs": {
            "who": "Senators Josh Hawley and Dick Durbin",
            "what": "Introduced a safety bill to allow court access for harmed individuals",
            "where": "United States",
            "when": "November 16, 2026",
            "why": "To bypass mandatory private arbitration terms in tech contracts",
            "how": "Legislative proposal"
          }
        }
      ]
    }
  }
};

export function getFallbackNews(targetDate: Date = new Date()): DashboardData {
  const syncedTopics: Record<string, TopicData> = {};
  for (const [key, topic] of Object.entries(rawFallbackNews.topics)) {
    syncedTopics[key] = {
      ...topic,
      events: topic.events.slice(0, 5).map((ev) => {
        const canonicalUrl = getDirectArticleUrl(ev.title, ev.sourceUrl, ev.publisher);
        const authenticDate = resolveCanonicalArticleDate(ev.date, canonicalUrl);
        return {
          ...ev,
          date: authenticDate,
          sourceUrl: canonicalUrl,
          source_url: canonicalUrl,
          publisher: ev.publisher || "Verified Wire Service",
          fiveWs: {
            ...ev.fiveWs,
            when: reconcileWhenWithArticleDate(ev.fiveWs.when, authenticDate, canonicalUrl)
          }
        };
      })
    };
  }
  return {
    ...rawFallbackNews,
    lastUpdated: targetDate.toISOString(),
    topics: syncedTopics,
    isFallback: true
  };
}

export const fallbackNews: DashboardData = getFallbackNews();
