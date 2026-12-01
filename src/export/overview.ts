// The site's overview: every scheduled trip, with when it has been at each stop, from its earliest arrival to its
// latest departure over all the days.

import type { A2Record } from '../collector/first-trip.ts';
import { assignScheduled, byServiceDate, findTrips, serviceClock, tripStopTimes } from '../analysis/trips.ts';
import type { Overview, Stop } from './types.ts';

export interface TripDirection {
  direction: number;
  name: string;
  stops: Stop[];
  // Scheduled departures, HH:MM.
  timetable: readonly string[];
}

// When a trip was at a stop on one day, in seconds since the service date's midnight, and how long it took from leaving
// the previous stop, when both events were recorded.
type StopDay = { earliest: number; latest: number; fromPrevious: number | null };

// HH:MM, past 24:00 after midnight, to seconds since the service date's midnight.
function scheduledSeconds(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return (h * 60 + m) * 60;
}

// Missing records are the rule rather than the exception, so every bound errs towards a wider range:
// - A2 keeps only each vehicle's latest event, and a vehicle usually leaves a stop within two minutes, so an arrival is
//   often replaced by the departure before a poll sees it. On a day with only one of the two, it stands for both.
// - Every record carries the trip's start (TripStartTime), so the first stop has a time on every day, even when both of
//   its events were missed. The scheduled departure also bounds the earliest time there.
// - A trip is at a stop before it reaches the next one, so no stop's earliest time is later than a later stop's, and no
//   stop's latest time is earlier than an earlier stop's. This covers the days a stop's records were missed.
export function buildOverview(records: A2Record[], directions: TripDirection[]): Overview {
  const days = byServiceDate(records);
  let unmatched = 0;
  return {
    directions: directions.map(({ direction, name, stops, timetable }) => {
      // Per scheduled departure, per stop: one entry per day with any record there.
      const observed = new Map<string, StopDay[][]>(timetable.map((s) => [s, stops.map(() => [])]));
      for (const [date, dayRecords] of days) {
        const midnight = Date.parse(`${date}T00:00:00+08:00`);
        for (const { trip, scheduled } of assignScheduled(findTrips(dayRecords, date, direction), date, timetable)) {
          if (!scheduled) {
            unmatched++;
            continue;
          }
          const start = Math.round((Date.parse(trip.tripStartTime) - midnight) / 1000);
          const stopTimes = tripStopTimes(dayRecords, trip, direction, date, stops.length);
          stopTimes.forEach((t, k) => {
            const times = [t.arrival, t.departure, k === 0 ? start : null].filter((s): s is number => s !== null);
            // Only a recorded arrival counts: the departure standing in for it would add the dwell time.
            const left = stopTimes[k - 1]?.departure ?? null;
            const fromPrevious = left !== null && t.arrival !== null ? t.arrival - left : null;
            if (times.length) observed.get(scheduled)![k]!.push({ earliest: Math.min(...times), latest: Math.max(...times), fromPrevious });
          });
        }
      }
      return {
        direction,
        name,
        stops,
        trips: timetable.map((scheduled) => {
          const stopDays = observed.get(scheduled)!;
          const earliest = stopDays.map((ds, k) => (ds.length ? Math.min(...ds.map((d) => d.earliest), k === 0 ? scheduledSeconds(scheduled) : Infinity) : null));
          const latest = stopDays.map((ds) => (ds.length ? Math.max(...ds.map((d) => d.latest)) : null));
          for (let k = stops.length - 2; k >= 0; k--) earliest[k] = boundBy(earliest[k] ?? null, earliest.slice(k + 1), Math.min);
          for (let k = 1; k < stops.length; k++) latest[k] = boundBy(latest[k] ?? null, latest.slice(0, k), Math.max);
          return {
            scheduled,
            stops: stopDays.map((ds, k) =>
              ds.length
                ? { earliest: serviceClock(earliest[k]!), latest: serviceClock(latest[k]!), count: ds.length, fromPrevious: travelRange(ds) }
                : null,
            ),
          };
        }),
      };
    }),
    unmatched,
  };
}

// The shortest and longest trips from the previous stop, in whole minutes rounded outwards, so a rider counting on the
// shortest is never late.
function travelRange(days: StopDay[]): { min: number; max: number; count: number } | null {
  const seconds = days.map((d) => d.fromPrevious).filter((s): s is number => s !== null);
  if (!seconds.length) return null;
  return { min: Math.floor(Math.min(...seconds) / 60), max: Math.ceil(Math.max(...seconds) / 60), count: seconds.length };
}

// `value` tightened by the recorded values of other stops; a stop without records stays without.
function boundBy(value: number | null, others: (number | null)[], pick: (...values: number[]) => number): number | null {
  if (value === null) return null;
  return pick(value, ...others.filter((v): v is number => v !== null));
}
