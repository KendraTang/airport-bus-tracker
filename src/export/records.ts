// Reading the A2 records committed under data/raw/{source}/{date}/a2.jsonl.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { A2Record } from '../collector/first-trip.ts';

// Every date folder under any source, oldest first.
export function listDates(dataDir: string): string[] {
  const rawDir = join(dataDir, 'raw');
  if (!existsSync(rawDir)) return [];
  const dates = new Set(subdirs(rawDir).flatMap((source) => subdirs(join(rawDir, source))));
  return [...dates].sort();
}

// All A2 records saved for a date, across sources, in the order they were fetched. Each poll repeats the records that
// are still current, so the same event shows up many times.
export function readDayRecords(dataDir: string, date: string): A2Record[] {
  const rawDir = join(dataDir, 'raw');
  if (!existsSync(rawDir)) return [];
  const polls: { fetchedAt: string; body: A2Record[] }[] = [];
  for (const source of subdirs(rawDir)) {
    const file = join(rawDir, source, date, 'a2.jsonl');
    if (!existsSync(file)) continue;
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      const poll = JSON.parse(line) as { fetchedAt: string; status: number; body?: unknown };
      if (poll.status === 200 && Array.isArray(poll.body)) polls.push({ fetchedAt: poll.fetchedAt, body: poll.body as A2Record[] });
    }
  }
  return polls.sort((a, b) => Date.parse(a.fetchedAt) - Date.parse(b.fetchedAt)).flatMap((p) => p.body);
}

function subdirs(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
}
