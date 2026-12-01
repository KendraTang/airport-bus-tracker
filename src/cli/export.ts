// Export the JSON the site reads, derived from the raw data in the repo.
//
//   npm run export

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PATHS, ROUTE, TIMETABLE } from '../config.ts';
import { readExternalLogs } from '../export/external.ts';
import { buildOverview, type TripDirection } from '../export/overview.ts';
import { buildRawTrips } from '../export/raw-trips.ts';
import { listDates, readDayRecords } from '../export/records.ts';
import { readRuns, summarize } from '../export/summary.ts';
import type { Stop } from '../export/types.ts';

const summary = summarize(readRuns(PATHS.dataDir));
mkdirSync(PATHS.siteDataDir, { recursive: true });
writeFileSync(join(PATHS.siteDataDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
console.log(`exported summary: last updated ${summary.lastUpdatedAt ?? 'never'}`);

const stopList = (stops: readonly Stop[]) => stops.map(({ seq, stopUID, name, nameEn, boarding }) => ({ seq, stopUID, name, nameEn, boarding }));
const directions: TripDirection[] = [
  { direction: ROUTE.direction, name: '往機場', stops: stopList(ROUTE.stops), timetable: TIMETABLE[ROUTE.direction]! },
  { direction: 1, name: '往市府轉運站', stops: stopList(ROUTE.returnStops), timetable: TIMETABLE[1]! },
];
const records = listDates(PATHS.dataDir).flatMap((date) => readDayRecords(PATHS.dataDir, date));

const overview = buildOverview(records, directions);
writeFileSync(join(PATHS.siteDataDir, 'overview.json'), JSON.stringify(overview) + '\n');
console.log(`exported overview: ${overview.unmatched} unmatched trips`);

const raw = buildRawTrips(records, readExternalLogs(PATHS.dataDir), directions);
writeFileSync(join(PATHS.siteDataDir, 'raw-trips.json'), JSON.stringify(raw) + '\n');
console.log(`exported raw trips: ${raw.directions.map((d) => `${d.name} ${d.trips.length}`).join(', ')}`);
