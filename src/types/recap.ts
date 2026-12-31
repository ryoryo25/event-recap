export type RecapStyle = 'wrapped' | 'replay' | 'youtube';

export type RecapViewMode = 'story' | 'dashboard' | 'events';

export interface EventernoteEvent {
  id: string;
  title: string;
  url: string;
  date: string; // YYYY-MM-DD
  year: number;
  month: number; // 1-12
  day: number; // 1-31
  weekday: string; // 月, 火, 水, 木, 金, 土, 日
  venue: string;
  venueUrl?: string;
  openTime?: string;
  startTime?: string;
  endTime?: string;
  durationMinutes: number | null;
  artists: string[];
  participantCount: number;
  imageUrl?: string;
}

export interface EventernoteUserProfile {
  userId: string;
  displayName: string;
  avatarUrl?: string;
  totalAllTimeEvents: number;
  favoriteArtists: string[];
  availableYears: number[];
}

export interface RankedItem {
  name: string;
  count: number;
  percentage: number;
  isFavorite?: boolean;
}

export interface MonthlyMetric {
  month: number;
  label: string;
  count: number;
}

export interface WeekdayMetric {
  weekday: string;
  count: number;
  isWeekend: boolean;
}

export interface PersonaProfile {
  id: string;
  title: string;
  englishTag: string;
  summary: string;
  reasons: string[];
}

export interface RecapAnalytics {
  year: number;
  totalEvents: number;
  shareOfAllTimePct: number;
  estimatedTotalHours: number;
  measuredHoursEventCount: number;
  averageIntervalDays: number | null;
  activeMonthsCount: number;
  longestMonthStreak: number;
  monthlyCounts: MonthlyMetric[];
  peakMonth: MonthlyMetric | null;
  topArtists: RankedItem[];
  topArtistsByCount?: RankedItem[];
  hasFavoriteArtistPriority?: boolean;
  uniqueArtistsCount: number;
  topVenues: RankedItem[];
  uniqueVenuesCount: number;
  weekdayDistribution: WeekdayMetric[];
  weekendEventsCount: number;
  weekdayEventsCount: number;
  weekendRatioPct: number;
  peakWeekday: WeekdayMetric | null;
  daytimeEventsCount: number;
  nighttimeEventsCount: number;
  multiEventDaysCount: number;
  busiestDay: {
    date: string;
    weekday: string;
    count: number;
    titles: string[];
  } | null;
  firstEvent: EventernoteEvent | null;
  lastEvent: EventernoteEvent | null;
  biggestEvent: EventernoteEvent | null;
  mostIntimateEvent: EventernoteEvent | null;
  persona: PersonaProfile;
}

export interface RecapResponse {
  profile: EventernoteUserProfile;
  year: number;
  events: EventernoteEvent[];
  analytics: RecapAnalytics;
  isDemo?: boolean;
  fetchedAt: string;
}
