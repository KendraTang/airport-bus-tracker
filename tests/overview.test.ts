import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TIMETABLE } from '../src/config.ts';
import { buildOverview } from '../src/export/overview.ts';
import { readDayRecords } from '../src/export/records.ts';

// Real records: 10/31 and 11/18 had full-day runs; 11/17 collected the morning only.
const records = ['2026-10-31', '2026-11-17', '2026-11-18'].flatMap((date) => readDayRecords('data', date));
const stops = (count: number) => Array.from({ length: count }, (_, k) => ({ seq: k + 1, stopUID: `S${k + 1}`, name: `S${k + 1}`, nameEn: `S${k + 1}`, boarding: 'board' as const }));
const overview = buildOverview(records, [
  { direction: 0, name: '往機場', stops: stops(6), timetable: TIMETABLE[0]! },
  { direction: 1, name: '往市府轉運站', stops: stops(9), timetable: TIMETABLE[1]! },
]);
const outbound = overview.directions[0]!;
const inbound = overview.directions[1]!;

test('every scheduled departure gets a row, in timetable order', () => {
  assert.deepEqual(outbound.trips.map((t) => t.scheduled), [...TIMETABLE[0]!]);
  assert.deepEqual(inbound.trips.map((t) => t.scheduled), [...TIMETABLE[1]!]);
});

test('the first and last stops have a time range like every other stop', () => {
  const first = outbound.trips[0]!.stops;
  assert.ok(first[0]!.earliest <= first[0]!.latest);
  assert.ok(first.at(-1)!.earliest <= first.at(-1)!.latest);
});

test('each stop counts every day with a record there, once', () => {
  // The 04:40 trip left 市府轉運站 at 04:42 (10/31), 04:42 (11/17) and 04:41 (11/18); the schedule says 04:40.
  const first = outbound.trips[0]!.stops;
  assert.deepEqual(first[0], { earliest: '04:40', latest: '04:42', count: 3, fromPrevious: null });
  // Morning-only and full-day dates both recorded the first trip at every stop in between.
  assert.equal(first[2]!.count, 3);
  // Other trips were only collected on the full-day dates.
  assert.equal(outbound.trips.find((t) => t.scheduled === '16:00')!.stops[1]!.count, 2);
});

test('at the first stop, the earliest time is no later than the scheduled departure', () => {
  for (const trip of [...outbound.trips, ...inbound.trips]) {
    if (trip.stops[0]) assert.ok(trip.stops[0].earliest <= trip.scheduled, trip.scheduled);
  }
  // A trip that left before its scheduled time keeps the earlier, recorded time: on 10/31 the 24:15 trip left T2 at 00:03.
  assert.equal(inbound.trips.at(-1)!.stops[0]!.earliest, '24:03');
});

test('along the route, the earliest and latest times never go back', () => {
  for (const trip of [...outbound.trips, ...inbound.trips]) {
    const known = trip.stops.filter((s) => s !== null);
    for (let k = 1; k < known.length; k++) {
      assert.ok(known[k - 1]!.earliest <= known[k]!.earliest, `${trip.scheduled} earliest`);
      assert.ok(known[k - 1]!.latest <= known[k]!.latest, `${trip.scheduled} latest`);
    }
  }
});

test('the trip start counts at the first stop even when both of its events were missed', () => {
  // 10/31: the 17:40 trip to Taipei left T2 at 17:32, with no event recorded at T2; it reached T1 at 17:33.
  const t = inbound.trips.find((t) => t.scheduled === '17:40')!;
  assert.equal(t.stops[0]!.earliest, '17:32');
  assert.equal(t.stops[1]!.earliest, '17:33');
});

test('a day without the arrival event counts its departure as the arrival', () => {
  // 11/17: the first trip's arrival at T2 was replaced by its departure (05:35:54) before any poll saw it.
  const only1117 = buildOverview(readDayRecords('data', '2026-11-17'), [{ direction: 0, name: '', stops: stops(6), timetable: TIMETABLE[0]! }]);
  assert.deepEqual(only1117.directions[0]!.trips[0]!.stops[4], { earliest: '05:35', latest: '05:35', count: 1, fromPrevious: null });
});

test('a departure with a stale trip start does not affect the stop range', () => {
  // On 11/12, KKA-1695 reported an afternoon T2 departure with a 21:03 trip start from 11/09.
  const records = readDayRecords('data', '2026-11-12');
  const overview = buildOverview(records, [{ direction: 0, name: '', stops: stops(6), timetable: TIMETABLE[0]! }]);
  const evening = overview.directions[0]!.trips.find((trip) => trip.scheduled === '21:00')!;
  assert.deepEqual(evening.stops[4], { earliest: '22:08', latest: '22:08', count: 1, fromPrevious: null });
});

test('the time from the previous stop spans the days with both events recorded, in whole minutes rounded outwards', () => {
  const first = outbound.trips[0]!.stops;
  assert.equal(first[0]!.fromPrevious, null);
  // 福華飯店 to T2 on the one day T2's arrival was recorded: between 36 and 37 minutes.
  assert.deepEqual(first[4]!.fromPrevious, { min: 36, max: 37, count: 1 });
  for (const trip of [...outbound.trips, ...inbound.trips]) {
    for (const stop of trip.stops) {
      if (!stop?.fromPrevious) continue;
      assert.ok(stop.fromPrevious.count <= stop.count, trip.scheduled);
      assert.ok(stop.fromPrevious.min <= stop.fromPrevious.max, trip.scheduled);
    }
  }
});

test('times after midnight go past 24:00', () => {
  const last = inbound.trips.at(-1)!;
  assert.equal(last.scheduled, '24:15');
  // 11/18: FAB-330 arrived at 市府轉運站 at 01:15.
  assert.equal(last.stops[8]!.earliest, '25:15');
});
