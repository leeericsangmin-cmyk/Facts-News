export interface FiveWsAndOneH {
  who: string;  // Less than 5 words
  what: string; // Less than 5 words
  where: string;// Less than 5 words
  when: string; // Less than 5 words
  why: string;  // Less than 5 words
  how: string;  // Less than 5 words
}

export interface NewsEvent {
  id: string;
  title: string;
  fiveWs: FiveWsAndOneH;
  sourceUrl: string;
  source_url?: string;
  date: string;
  publisher?: string;
}

export interface TopicData {
  topicName: string;
  buttonLabel: string; // Max 3 words, e.g., "Politics & Govt", "Science & Tech", "World & Local"
  events: NewsEvent[];
}

export interface ApiMetrics {
  totalRequests: number;
  estimatedTokens: number;
  lastRequestStatus: string;
  rateLimitErrors: number;
  retriesAttempted: number;
}

export interface DashboardData {
  lastUpdated: string;
  topics: Record<string, TopicData>;
  metrics?: ApiMetrics;
  schedule?: {
    frequency: string;
    nextRefreshTime?: string;
  };
  isFallback?: boolean;
  compiling?: boolean;
  aiDegraded?: boolean;
  aiGeneratedCount?: number;
  isPreviousGoodAi?: boolean;
}

