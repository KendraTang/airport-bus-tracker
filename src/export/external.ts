// Trip records copied from a third-party app (data/external/app-driving-log/), for days before the collector started.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// One file as committed: times are HH:MM or null, keyed by StopUID.
export interface RawExternalLog {
  source: { app: string; package: string; version: string; view: string; retrievedAt: string; method: string };
  notes: string[];
  stops: { seq: number; stopUID: string; name: string }[];
  trips: {
    date: string;
    weekday: string;
    rank: number;
    plate: string;
    times: Record<string, string | null>;
    nextEvent?: { label: string; time: string };
  }[];
}

export function readExternalLogs(dataDir: string): RawExternalLog[] {
  const dir = join(dataDir, 'external', 'app-driving-log');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as RawExternalLog);
}
