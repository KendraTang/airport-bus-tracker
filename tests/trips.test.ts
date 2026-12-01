import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assignScheduled, byServiceDate, findTrips, matchScheduled, serviceClock, serviceDateOf, tripStopTimes } from '../src/analysis/trips.ts';
import type { A2Record } from '../src/collector/first-trip.ts';
import { TIMETABLE } from '../src/config.ts';
import { readDayRecords } from '../src/export/records.ts';

// Real records: 11/18 had a full-day run, polled every 3 minutes after the first trip.
const DAY = '2026-11-18';
const records = readDayRecords('data', DAY);
const hhmm = (iso: string) => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(11, 16);

test('every trip of the day is listed once per direction, in start order', () => {
  const outbound = findTrips(records, DAY, 0);
  assert.equal(outbound.length, 15);
  assert.deepEqual(outbound[0], { plate: 'KKB-2179', tripStartTime: '2026-11-18T04:41:08+08:00' });
  const starts = outbound.map((t) => Date.parse(t.tripStartTime));
  assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
  assert.equal(findTrips(records, DAY, 1).length, 15);
});

test('a start time revised by a minute does not split the trip', () => {
  // KKA-9833 first reported its 21:00 trip as starting at 21:04, then at 21:05.
  const evening = findTrips(records, DAY, 0).filter((t) => t.plate === 'KKA-9833' && hhmm(t.tripStartTime) >= '21:00');
  assert.deepEqual(evening.map((t) => hhmm(t.tripStartTime)), ['21:04']);
});

test('trips after midnight belong to the previous service date, and trips before 03:00 do not', () => {
  const inbound = findTrips(records, DAY, 1);
  assert.equal(hhmm(inbound.at(-1)!.tripStartTime), '00:08');
  const leftover: A2Record = { PlateNumb: 'X', Direction: 1, StopSequence: 9, A2EventType: 1, GPSTime: `${DAY}T01:10:00+08:00`, TripStartTime: `${DAY}T00:10:00+08:00` };
  assert.equal(findTrips([leftover], DAY, 1).length, 0);
  assert.equal(serviceDateOf('2026-11-19T00:08:00+08:00'), DAY);
  assert.equal(serviceDateOf('2026-11-19T03:00:00+08:00'), '2026-11-19');
});

test('each trip matches the nearest scheduled departure within 20 minutes', () => {
  const scheduled = (dir: number) => assignScheduled(findTrips(records, DAY, dir), DAY, TIMETABLE[dir]!).map((m) => m.scheduled);
  assert.deepEqual(scheduled(0), [...TIMETABLE[0]!]);
  assert.equal(scheduled(1).at(-1), '24:15');
  assert.equal(matchScheduled(`${DAY}T05:05:00+08:00`, DAY, TIMETABLE[0]!), '05:20');
  assert.equal(matchScheduled(`${DAY}T15:00:00+08:00`, DAY, TIMETABLE[0]!), null);
});

test('when two trips match one departure, the farther one is left unmatched', () => {
  const trips = [
    { plate: 'A', tripStartTime: `${DAY}T04:52:00+08:00` },
    { plate: 'B', tripStartTime: `${DAY}T04:41:00+08:00` },
  ];
  assert.deepEqual(
    assignScheduled(trips, DAY, TIMETABLE[0]!).map((m) => [m.trip.plate, m.scheduled]),
    [
      ['A', null],
      ['B', '04:40'],
    ],
  );
});

test('records are grouped by the service date of their trip, not the folder they were saved in', () => {
  // The 10/30 folder starts with a test poll at 01:04 that still showed trips of 10/29.
  const days = byServiceDate(readDayRecords('data', '2026-10-30'));
  assert.deepEqual([...days.keys()], ['2026-10-29', '2026-10-30']);
});

test('a trip has its earliest arrival and departure at each stop, in seconds since the service date\'s midnight', () => {
  const first = findTrips(records, DAY, 0)[0]!;
  const stops = tripStopTimes(records, first, 0, DAY, 6);
  assert.equal(stops.length, 6);
  assert.equal(serviceClock(stops[0]!.departure!, true), '04:41:08');
  // The last trip to Taipei arrives after midnight, so its times go past 24:00.
  const last = findTrips(records, DAY, 1).at(-1)!;
  assert.equal(serviceClock(tripStopTimes(records, last, 1, DAY, 9)[8]!.arrival!), '25:15');
});
