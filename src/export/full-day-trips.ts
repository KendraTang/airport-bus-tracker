// The full-day table for the site: every trip in both directions on the days with a full-day run,
// rebuilt from the raw A2 records in the repo the same way as the first-trip table.

import { eventMedians, resolveFirstTrip, tripEvents, type TripEvents } from '../analysis/first-trip-record.ts';
import { isSameTrip, type A2Record, type TargetTrip } from '../collector/first-trip.ts';
import { taipeiParts } from '../time.ts';
import { formatStopTime, weekday } from './first-trips.ts';
import type { FullDayLog } from './types.ts';

export interface FullDayInput {
  date: string;
  // Every A2 record collected for the date, from all sources.
  records: A2Record[];
  pollMinutes: number | null;
}

// A service date runs from 03:00 to 03:00 the next morning, so the trips after midnight stay with their day.
const SERVICE_DAY_START_HOURS = 3;

// The trips of one direction that started on the service date, in start order. Records whose start time is within the
// same-trip tolerance of an earlier record are the same trip, so a start time revised by a minute does not split it.
export function findTrips(records: A2Record[], serviceDate: string, direction: number): TargetTrip[] {
  const from = Date.parse(`${serviceDate}T0${SERVICE_DAY_START_HOURS}:00:00+08:00`);
  const until = from + 86_400_000;
  const trips: TargetTrip[] = [];
  for (const r of records) {
    if (r.Direction !== direction || !r.TripStartTime) continue;
    const start = Date.parse(r.TripStartTime);
    if (start < from || start >= until || trips.some((t) => isSameTrip(r, t))) continue;
    trips.push({ plate: r.PlateNumb, tripStartTime: r.TripStartTime });
  }
  return trips.sort((a, b) => Date.parse(a.tripStartTime) - Date.parse(b.tripStartTime));
}

export function buildFullDayLog(days: FullDayInput[], directions: FullDayLog['directions']): FullDayLog {
  const found = days.map((day) => ({
    day,
    trips: directions.flatMap(({ direction, stops }) =>
      findTrips(day.records, day.date, direction).map((target) => ({
        direction,
        events: tripEvents(day.records, target, day.date, { direction, earliestTripStart: '' }, stops.length),
      })),
    ),
  }));
  // Typical times between stops per direction, over every trip of every full-day date.
  const medians = new Map(
    directions.map(({ direction }) => [
      direction,
      eventMedians(found.flatMap((f) => f.trips.filter((t) => t.direction === direction).map((t) => t.events))),
    ]),
  );

  return {
    directions,
    days: found
      .map(({ day, trips }) => ({
        date: day.date,
        weekday: weekday(day.date),
        pollMinutes: day.pollMinutes,
        trips: trips.map(({ direction, events }) => trip(direction, events, medians.get(direction)!)),
      }))
      .sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// A full-day run normally ends once the last trip arrives, so no trip is marked as cut off by the end of collection.
function trip(direction: number, events: TripEvents, medians: (number | null)[]): FullDayLog['days'][number]['trips'][number] {
  return {
    direction,
    plate: events.target.plate,
    tripStart: taipeiParts(new Date(events.target.tripStartTime)).hhmm,
    stopTimes: resolveFirstTrip(events, medians, false).map((s) => ({
      arrival: s.arrival && formatStopTime(s.arrival, ''),
      departure: s.departure && formatStopTime(s.departure, ''),
    })),
  };
}
