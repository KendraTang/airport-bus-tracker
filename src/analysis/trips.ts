// Trips in the A2 records: which records belong to the same trip, and which scheduled departure each trip is.

import { isSameTrip, type A2Record, type TargetTrip } from '../collector/first-trip.ts';
import { taipeiParts } from '../time.ts';

const DAY_MS = 86_400_000;
// A service date runs from 03:00 to 03:00 the next morning, so the trips after midnight stay with their day.
const SERVICE_DAY_START_HOURS = 3;
// A trip that starts this close to a scheduled departure is that departure. Scheduled departures in each direction are
// at least 40 minutes apart, so no trip can match two of them.
const SCHEDULE_TOLERANCE_MS = 20 * 60_000;

export function serviceDayStart(serviceDate: string): number {
  return Date.parse(`${serviceDate}T0${SERVICE_DAY_START_HOURS}:00:00+08:00`);
}

export function serviceDateOf(iso: string): string {
  return taipeiParts(new Date(Date.parse(iso) - SERVICE_DAY_START_HOURS * 3600_000)).date;
}

// The trips of one direction that started on the service date, in start order. Records whose start time is within the
// same-trip tolerance of an earlier record are the same trip, so a start time revised by a minute does not split it.
export function findTrips(records: A2Record[], serviceDate: string, direction: number): TargetTrip[] {
  const from = serviceDayStart(serviceDate);
  const trips: TargetTrip[] = [];
  for (const r of records) {
    if (r.Direction !== direction || !r.TripStartTime) continue;
    const start = Date.parse(r.TripStartTime);
    if (start < from || start >= from + DAY_MS || trips.some((t) => isSameTrip(r, t))) continue;
    trips.push({ plate: r.PlateNumb, tripStartTime: r.TripStartTime });
  }
  return trips.sort((a, b) => Date.parse(a.tripStartTime) - Date.parse(b.tripStartTime));
}

// HH:MM may be past 24:00 for a time after midnight.
function scheduledAt(serviceDate: string, hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const at = Date.parse(`${serviceDate}T00:00:00+08:00`) + (h * 60 + m) * 60_000;
  return at < serviceDayStart(serviceDate) ? at + DAY_MS : at;
}

// The scheduled departure (HH:MM) nearest to the trip's start, or null if none is within the tolerance.
export function matchScheduled(tripStartTime: string, serviceDate: string, timetable: readonly string[]): string | null {
  const start = Date.parse(tripStartTime);
  let best: { hhmm: string; diff: number } | null = null;
  for (const hhmm of timetable) {
    const diff = Math.abs(scheduledAt(serviceDate, hhmm) - start);
    if (diff <= SCHEDULE_TOLERANCE_MS && (!best || diff < best.diff)) best = { hhmm, diff };
  }
  return best?.hhmm ?? null;
}

// Records grouped by the service date of their trip, oldest first. Use the trip start, since a run can record the
// previous service date's trips. A2 can also attach an old trip start to a new stop event, so check its GPS time.
export function byServiceDate(records: A2Record[]): Map<string, A2Record[]> {
  const days = new Map<string, A2Record[]>();
  for (const r of records) {
    if (!r.TripStartTime) continue;
    const date = serviceDateOf(r.TripStartTime);
    const from = serviceDayStart(date);
    const gps = Date.parse(r.GPSTime);
    if (!(gps >= from && gps < from + DAY_MS)) continue;
    if (!days.has(date)) days.set(date, []);
    days.get(date)!.push(r);
  }
  return new Map([...days].sort(([a], [b]) => a.localeCompare(b)));
}

// One stop of a trip: when it arrived and departed, in seconds since the service date's midnight; null if not recorded.
export type StopTimes = { arrival: number | null; departure: number | null };

// The trip's arrival and departure at each stop (sequence 1 to stopCount). The same event shows up in many polls; the
// earliest time is kept in case TDX ever revises it.
export function tripStopTimes(records: A2Record[], trip: TargetTrip, direction: number, serviceDate: string, stopCount: number): StopTimes[] {
  const midnight = Date.parse(`${serviceDate}T00:00:00+08:00`);
  const stops: StopTimes[] = Array.from({ length: stopCount }, () => ({ arrival: null, departure: null }));
  for (const r of records) {
    if (r.Direction !== direction || r.StopSequence < 1 || r.StopSequence > stopCount || !isSameTrip(r, trip)) continue;
    const key = r.A2EventType === 1 ? 'arrival' : r.A2EventType === 0 ? 'departure' : null;
    if (!key) continue;
    const t = Math.round((Date.parse(r.GPSTime) - midnight) / 1000);
    const stop = stops[r.StopSequence - 1]!;
    if (stop[key] === null || t < stop[key]!) stop[key] = t;
  }
  return stops;
}

// Seconds since a service date's midnight to HH:MM (or HH:MM:SS), dropping the rest the way a clock shows it. Trips
// after midnight still belong to the previous service date, so their times go past 24:00, as in the timetable.
export function serviceClock(seconds: number, withSeconds = false): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const hhmm = `${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}`;
  return withSeconds ? `${hhmm}:${pad(seconds % 60)}` : hhmm;
}

// Each trip of a day and direction with its scheduled departure. When two trips match the same departure, the one that
// started closer to it keeps it and the other is left unmatched.
export function assignScheduled(trips: TargetTrip[], serviceDate: string, timetable: readonly string[]): { trip: TargetTrip; scheduled: string | null }[] {
  const matched = trips.map((trip) => ({ trip, scheduled: matchScheduled(trip.tripStartTime, serviceDate, timetable) }));
  const offset = (m: (typeof matched)[number]) => Math.abs(Date.parse(m.trip.tripStartTime) - scheduledAt(serviceDate, m.scheduled!));
  return matched.map((m) =>
    m.scheduled && matched.some((o) => o !== m && o.scheduled === m.scheduled && offset(o) < offset(m)) ? { trip: m.trip, scheduled: null } : m,
  );
}
