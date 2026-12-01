import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { A2Record } from '../src/collector/first-trip.ts';
import { readDayRecords } from '../src/export/first-trips.ts';
import { buildFullDayLog, findTrips } from '../src/export/full-day-trips.ts';

// Real records: 11/18 had a full-day run, polled every 3 minutes after the first trip.
const DAY = '2026-11-18';
const records = readDayRecords('data', DAY);
const hhmm = (iso: string) => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(11, 16);

const stops = (count: number) => Array.from({ length: count }, (_, k) => ({ seq: k + 1, stopUID: `S${k + 1}`, name: `S${k + 1}` }));
const DIRECTIONS = [
  { direction: 0, name: '往機場', stops: stops(6) },
  { direction: 1, name: '往市府轉運站', stops: stops(9) },
];

test('every trip of the day is listed once per direction, in start order', () => {
  const outbound = findTrips(records, DAY, 0);
  assert.equal(outbound.length, 15);
  assert.deepEqual(outbound[0], { plate: 'KKB-2179', tripStartTime: '2026-11-18T04:41:08+08:00' });
  assert.deepEqual(
    outbound.map((t) => Date.parse(t.tripStartTime)),
    outbound.map((t) => Date.parse(t.tripStartTime)).sort((a, b) => a - b),
  );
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
});

test('the site table has both directions per day, newest first, with times in Asia/Taipei', () => {
  const log = buildFullDayLog(
    [
      { date: '2026-11-12', records: readDayRecords('data', '2026-11-12'), pollMinutes: 3 },
      { date: DAY, records, pollMinutes: 3 },
    ],
    DIRECTIONS,
  );
  assert.deepEqual(
    log.days.map((d) => [d.date, d.weekday, d.pollMinutes]),
    [
      [DAY, '三', 3],
      ['2026-11-12', '四', 3],
    ],
  );
  const trips = log.days[0]!.trips;
  const first = trips[0]!;
  assert.equal(first.tripStart, '04:41');
  assert.deepEqual(first.stopTimes[0], { arrival: null, departure: { state: 'observed', time: '04:41' } });
  assert.equal(first.stopTimes.length, 6);
  // The last trip arrives at 市府轉運站 after midnight; the time wraps to 01:MM instead of 25:MM.
  const last = trips.at(-1)!;
  assert.deepEqual([last.direction, last.plate, last.tripStart], [1, 'FAB-330', '00:08']);
  assert.equal(last.stopTimes.length, 9);
  assert.deepEqual(last.stopTimes[8], { arrival: { state: 'observed', time: '01:15' }, departure: null });
});
