// Shapes of the JSON files exported for the site. Shared with the web app, so no Node imports here.

export interface Summary {
  // Service dates with at least one daily (non-test) run, newest first.
  collectedDates: string[];
  // Service dates with a full-day run (every trip in both directions), newest first.
  fullDayDates: string[];
  // Number of test runs (--once), which are not counted as collected days.
  testRuns: number;
  // Latest endedAt across all runs, or null when nothing has run yet.
  lastUpdatedAt: string | null;
}

export interface Stop {
  seq: number;
  stopUID: string;
  name: string;
  nameEn: string;
  // Every 1960 stop is boarding only or alighting only.
  boarding: 'board' | 'alight';
}

// Every scheduled trip with the earliest arrival and latest departure recorded at each stop, over all collected days.
// Described in docs/SITE_DATA.md.
export interface Overview {
  directions: {
    direction: number;
    name: string;
    stops: Stop[];
    trips: {
      // Scheduled departure from the first stop, HH:MM (past 24:00 after midnight); identifies the trip.
      scheduled: string;
      // One entry per stop, in stop order; null when nothing was recorded there. The trip has been at the stop between
      // `earliest` (the earliest arrival) and `latest` (the latest departure) over the days, HH:MM past 24:00 after
      // midnight. On a day without the arrival (or departure) event, the other event of that day stands in for it.
      // `count` is the number of days with any record at the stop. `fromPrevious` is the shortest and longest times from
      // leaving the previous stop to arriving here, in whole minutes (`min` rounded down, `max` up), over the `count`
      // days with both events; null at the first stop or without such a day.
      stops: ({ earliest: string; latest: string; count: number; fromPrevious: { min: number; max: number; count: number } | null } | null)[];
    }[];
  }[];
  // Trips that matched no scheduled departure.
  unmatched: number;
}

// Every recorded trip with its times at each stop, newest first. Described in docs/SITE_DATA.md.
export interface RawTrips {
  directions: {
    direction: number;
    name: string;
    stops: Stop[];
    trips: {
      // Service date; trips after midnight belong to the previous one.
      date: string;
      // The matched scheduled departure, HH:MM; null when the trip matched none.
      scheduled: string | null;
      // Actual start of the trip, HH:MM:SS (HH:MM for app records).
      tripStart: string | null;
      plate: string;
      source: 'tdx' | 'app';
      // One entry per stop, in stop order. Times are HH:MM:SS past 24:00 after midnight, or null when not recorded.
      // App records do not tell arrivals from departures, so they only have `time`, to the minute.
      stops: { arrival: string | null; departure: string | null; time?: string | null }[];
    }[];
  }[];
}
