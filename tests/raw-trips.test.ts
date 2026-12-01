import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TIMETABLE } from '../src/config.ts';
import { readExternalLogs } from '../src/export/external.ts';
import { buildRawTrips } from '../src/export/raw-trips.ts';
import { readDayRecords } from '../src/export/records.ts';

const stops = (count: number) => Array.from({ length: count }, (_, k) => ({ seq: k + 1, stopUID: `S${k + 1}`, name: `S${k + 1}`, nameEn: `S${k + 1}`, boarding: 'board' as const }));
const DIRECTIONS = [
  { direction: 0, name: '往機場', stops: stops(6), timetable: TIMETABLE[0]! },
  { direction: 1, name: '往市府轉運站', stops: stops(9), timetable: TIMETABLE[1]! },
];
const records = ['2026-11-17', '2026-11-18'].flatMap((date) => readDayRecords('data', date));

test('one row per trip, newest first, with its arrival and departure at each stop', () => {
  const [outbound, inbound] = buildRawTrips(records, [], DIRECTIONS).directions;
  assert.equal(outbound!.trips.filter((t) => t.date === '2026-11-18').length, 15);
  const starts = outbound!.trips.map((t) => `${t.date} ${t.tripStart}`);
  assert.deepEqual(starts, [...starts].sort().reverse());
  const first = outbound!.trips.find((t) => t.date === '2026-11-18' && t.scheduled === '04:40')!;
  assert.deepEqual([first.plate, first.tripStart, first.source], ['KKB-2179', '04:41:08', 'tdx']);
  assert.deepEqual(first.stops[0], { arrival: null, departure: '04:41:08' });
  assert.equal(first.stops.length, 6);
  // The newest inbound trip is the last one of 11/18, after midnight.
  assert.deepEqual([inbound!.trips[0]!.scheduled, inbound!.trips[0]!.stops[8]!.arrival?.slice(0, 5)], ['24:15', '25:15']);
});

test('app trips are airport-bound rows with times that do not tell arrivals from departures', () => {
  const external = readExternalLogs('data');
  const [outbound, inbound] = buildRawTrips([], external, DIRECTIONS).directions;
  assert.equal(outbound!.trips.length, external.flatMap((log) => log.trips).length);
  assert.equal(inbound!.trips.length, 0);
  // 10/29: KKB-2179 left 市府轉運站 at 04:41, matching the 04:40 departure.
  const oct29 = outbound!.trips.find((t) => t.date === '2026-10-29' && t.tripStart === '04:41')!;
  assert.deepEqual([oct29.plate, oct29.scheduled, oct29.source], ['KKB-2179', '04:40', 'app']);
  assert.ok(oct29.stops.every((s) => s.arrival === null && s.departure === null));
});
