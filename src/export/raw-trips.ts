// The site's raw tables: every recorded trip with its arrival and departure at each stop, from the collector's A2
// records and the third-party app copy.

import type { A2Record } from '../collector/first-trip.ts';
import { assignScheduled, byServiceDate, findTrips, matchScheduled, serviceClock, tripStopTimes } from '../analysis/trips.ts';
import type { RawExternalLog } from './external.ts';
import type { TripDirection } from './overview.ts';
import type { RawTrips } from './types.ts';

type Row = RawTrips['directions'][number]['trips'][number];

export function buildRawTrips(records: A2Record[], external: RawExternalLog[], directions: TripDirection[]): RawTrips {
  const days = byServiceDate(records);
  return {
    directions: directions.map(({ direction, name, stops, timetable }) => {
      const rows: (Row & { startsAt: number })[] = [];
      for (const [date, dayRecords] of days) {
        for (const { trip, scheduled } of assignScheduled(findTrips(dayRecords, date, direction), date, timetable)) {
          const startsAt = Date.parse(trip.tripStartTime);
          rows.push({
            date,
            scheduled,
            tripStart: serviceClock(Math.round((startsAt - Date.parse(`${date}T00:00:00+08:00`)) / 1000), true),
            plate: trip.plate,
            source: 'tdx',
            stops: tripStopTimes(dayRecords, trip, direction, date, stops.length).map((t) => ({
              arrival: t.arrival === null ? null : serviceClock(t.arrival, true),
              departure: t.departure === null ? null : serviceClock(t.departure, true),
            })),
            startsAt,
          });
        }
      }

      // The app lists airport-bound trips only, with its own stop list in the same order.
      if (direction === 0) {
        for (const log of external) {
          for (const trip of log.trips) {
            const start = trip.times[log.stops[0]!.stopUID] ?? null;
            const startIso = start && `${trip.date}T${start}:00+08:00`;
            rows.push({
              date: trip.date,
              scheduled: startIso ? matchScheduled(startIso, trip.date, timetable) : null,
              tripStart: start,
              plate: trip.plate,
              source: 'app',
              stops: stops.map((s) => ({ arrival: null, departure: null, time: trip.times[s.stopUID] ?? null })),
              // Without a start time, the trip sorts by its first recorded time, or the start of its day.
              startsAt: Date.parse(`${trip.date}T${start ?? Object.values(trip.times).find(Boolean) ?? '00:00'}:00+08:00`),
            });
          }
        }
      }

      return {
        direction,
        name,
        stops,
        trips: rows.sort((a, b) => b.startsAt - a.startsAt).map(({ startsAt: _, ...row }) => row),
      };
    }),
  };
}
