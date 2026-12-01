import { useEffect, useState, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import type { Overview, RawTrips, Stop, Summary } from '../../src/export/types.ts';
import { LANG_PATH, LANG_TAG, LangContext, TEXT, useLang, useText, type Lang } from './text.ts';

type Load<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T };
type Page = 'overview' | 'raw';

// Y/M/D HH:MM in Taipei time. Built by hand rather than with Intl, whose output differs between Node and browsers and
// would not match the prerendered page.
function taipeiTime(iso: string): string {
  const t = new Date(Date.parse(iso) + 8 * 3600_000).toISOString();
  return `${t.slice(0, 4)}/${Number(t.slice(5, 7))}/${Number(t.slice(8, 10))} ${t.slice(11, 16)}`;
}

// Data written into the page when it was prerendered (see src/cli/prerender.ts), so the first render needs no fetch
// and matches the HTML.
const preloaded = new Map<string, unknown>();

export function preload(name: string, data: unknown): void {
  preloaded.set(name, data);
}

function useJson<T>(name: string): Load<T> {
  const [load, setLoad] = useState<Load<T>>(() =>
    preloaded.has(name) ? { state: 'ready', data: preloaded.get(name) as T } : { state: 'loading' },
  );
  useEffect(() => {
    if (preloaded.has(name)) return;
    fetch(`${import.meta.env.BASE_URL}data/${name}`)
      .then((res) => {
        if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
        return res.json() as Promise<T>;
      })
      .then((data) => setLoad({ state: 'ready', data }))
      .catch((err: Error) => setLoad({ state: 'error', message: err.message }));
  }, [name]);
  return load;
}

// Prerendering has no location and always renders the overview.
export const pageFromHash = (): Page => (typeof location !== 'undefined' && location.hash === '#/raw' ? 'raw' : 'overview');

export function App({ lang }: { lang: Lang }) {
  return (
    <LangContext value={lang}>
      <Site />
    </LangContext>
  );
}

function Site() {
  const t = useText();
  const [page, setPage] = useState<Page>(pageFromHash);
  useEffect(() => {
    const onChange = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const summary = useJson<Summary>('summary.json');

  return (
    <main>
      <LanguageHint />
      <h1>{t.title}</h1>
      <nav>
        <a href="#/" aria-current={page === 'overview' ? 'page' : undefined}>
          {t.overviewTab}
        </a>
        <a href="#/raw" aria-current={page === 'raw' ? 'page' : undefined}>
          {t.rawTab}
        </a>
        {summary.state === 'ready' && summary.data.lastUpdatedAt && (
          <span className="updated">{t.updated(taipeiTime(summary.data.lastUpdatedAt))}</span>
        )}
        <LanguageLink />
      </nav>
      {page === 'overview' ? <OverviewPage /> : <RawPage />}
    </main>
  );
}

// The language the reader picked, by following a link to a page or by dismissing the hint on one.
const LANG_CHOICE_KEY = 'language-choice';

function loadLangChoice(): Lang | null {
  try {
    const choice = localStorage.getItem(LANG_CHOICE_KEY);
    return choice === 'zh' || choice === 'en' ? choice : null;
  } catch {
    return null;
  }
}

function saveLangChoice(lang: Lang): void {
  try {
    localStorage.setItem(LANG_CHOICE_KEY, lang);
  } catch {
    // Without storage the hint may show again.
  }
}

const otherLang = (lang: Lang): Lang => (lang === 'zh' ? 'en' : 'zh');
const langHref = (lang: Lang) => `${import.meta.env.BASE_URL}${LANG_PATH[lang]}`;

// Goes to the same view (overview or raw records) on the other language's page.
function switchLang(e: MouseEvent, lang: Lang) {
  e.preventDefault();
  saveLangChoice(lang);
  location.href = langHref(lang) + location.hash;
}

function LanguageLink() {
  const other = otherLang(useLang());
  return (
    <a className="language" href={langHref(other)} hrefLang={LANG_TAG[other]} lang={LANG_TAG[other]} onClick={(e) => switchLang(e, other)}>
      {TEXT[other].languageName}
    </a>
  );
}

// Offers the other language to readers whose browser prefers it, until they pick one. Pages are never redirected, so
// search engines see both. Decided after the first render, which has to match the prerendered page.
function LanguageHint() {
  const lang = useLang();
  const other = otherLang(lang);
  const [show, setShow] = useState(false);
  useEffect(() => {
    const prefersZh = navigator.languages.some((l) => l.toLowerCase().startsWith('zh'));
    setShow(loadLangChoice() === null && (other === 'zh') === prefersZh);
  }, [other]);
  if (!show) return null;
  const hint = TEXT[other].hint;
  return (
    <p className="language-hint" lang={LANG_TAG[other]}>
      {hint.text}{' '}
      <a href={langHref(other)} hrefLang={LANG_TAG[other]} onClick={(e) => switchLang(e, other)}>
        {hint.action}
      </a>
      <button
        type="button"
        aria-label={hint.dismiss}
        onClick={() => {
          saveLangChoice(lang);
          setShow(false);
        }}
      >
        ×
      </button>
    </p>
  );
}

function Loading<T>({ load, children }: { load: Load<T>; children: (data: T) => ReactNode }) {
  const t = useText();
  if (load.state === 'loading') return <p className="note">{t.loading}</p>;
  if (load.state === 'error') return <p className="error">{t.loadFailed(load.message)}</p>;
  return <>{children(load.data)}</>;
}

// Row and column of the cell under the mouse, or of the cell last tapped (or clicked) to pin it. Hovering wins while
// the mouse is over the table; touch screens have no hover, so a tap pins the cell and a second tap releases it.
function useCrosshair() {
  const [hover, setHover] = useState<{ row: string; col: number } | null>(null);
  const [pinned, setPinned] = useState<{ row: string; col: number } | null>(null);
  const active = hover ?? pinned;
  return {
    table: { onPointerLeave: () => setHover(null) },
    th: (col: number) => ({ className: active?.col === col ? 'in-col' : undefined }),
    td: (row: string, col: number) => ({
      className:
        [active?.row === row && 'in-row', active?.col === col && 'in-col', active?.row === row && active.col === col && 'active']
          .filter(Boolean)
          .join(' ') || undefined,
      onPointerEnter: (e: PointerEvent) => {
        if (e.pointerType === 'mouse') setHover({ row, col });
      },
      onClick: () => setPinned((p) => (p?.row === row && p.col === col ? null : { row, col })),
    }),
  };
}

// The overview query: every field optional; trip and stop only within the chosen direction.
type Query = { direction: number | null; scheduled: string | null; stopUID: string | null };
const NO_QUERY: Query = { direction: null, scheduled: null, stopUID: null };
const QUERY_KEY = 'overview-query';

function loadQuery(): Query {
  try {
    const q = JSON.parse(localStorage.getItem(QUERY_KEY) ?? 'null') as Partial<Query> | null;
    return {
      direction: typeof q?.direction === 'number' ? q.direction : null,
      scheduled: typeof q?.scheduled === 'string' ? q.scheduled : null,
      stopUID: typeof q?.stopUID === 'string' ? q.stopUID : null,
    };
  } catch {
    return NO_QUERY;
  }
}

function saveQuery(q: Query): void {
  try {
    localStorage.setItem(QUERY_KEY, JSON.stringify(q));
  } catch {
    // Without storage the query just is not remembered.
  }
}

type OverviewDirection = Overview['directions'][number];
type OverviewStop = NonNullable<OverviewDirection['trips'][number]['stops'][number]>;

// A stop's time range, with the end that matters there stressed: the earliest time where riders board (be there by
// then), the latest where they alight (arriving no later than that).
function Range({ stop, boarding }: { stop: OverviewStop; boarding: Stop['boarding'] }) {
  if (stop.earliest === stop.latest) return <span>{stop.earliest}</span>;
  return boarding === 'board' ? (
    <span>
      {stop.earliest}
      <span className="faint">–{stop.latest}</span>
    </span>
  ) : (
    <span>
      <span className="faint">{stop.earliest}–</span>
      {stop.latest}
    </span>
  );
}

function OverviewPage() {
  const t = useText();
  const load = useJson<Overview>('overview.json');
  // The saved query is read after the first render, which has to match the prerendered page.
  const [query, setQueryState] = useState<Query>(NO_QUERY);
  useEffect(() => setQueryState(loadQuery()), []);
  const setQuery = (q: Query) => {
    setQueryState(q);
    saveQuery(q);
  };
  return (
    <Loading load={load}>
      {(overview) => {
        // A saved query may name what the data no longer has; those parts are ignored.
        const direction = overview.directions.find((d) => d.direction === query.direction) ?? null;
        const trip = direction?.trips.find((t) => t.scheduled === query.scheduled) ?? null;
        const stopIndex = direction ? direction.stops.findIndex((s) => s.stopUID === query.stopUID) : -1;
        const stop = stopIndex >= 0 ? direction!.stops[stopIndex]! : null;
        const result = trip && stop ? trip.stops[stopIndex] : undefined;
        return (
          <>
            <div className="query">
              <label>
                {t.direction}
                <select
                  value={direction?.direction ?? ''}
                  onChange={(e) => setQuery({ ...NO_QUERY, direction: e.target.value === '' ? null : Number(e.target.value) })}
                >
                  <option value="">{t.all}</option>
                  {overview.directions.map((d) => (
                    <option key={d.direction} value={d.direction}>
                      {t.directionName(d.direction)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.trip}
                <select
                  value={trip?.scheduled ?? ''}
                  disabled={!direction}
                  onChange={(e) => setQuery({ ...query, scheduled: e.target.value || null })}
                >
                  <option value="">{t.all}</option>
                  {direction?.trips.map((t) => (
                    <option key={t.scheduled} value={t.scheduled}>
                      {t.scheduled}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t.stop}
                <select value={stop?.stopUID ?? ''} disabled={!direction} onChange={(e) => setQuery({ ...query, stopUID: e.target.value || null })}>
                  <option value="">{t.all}</option>
                  {direction?.stops.map((s) => (
                    <option key={s.stopUID} value={s.stopUID}>
                      {t.stopName(s)}
                    </option>
                  ))}
                </select>
              </label>
              {(direction || trip || stop) && (
                <button type="button" onClick={() => setQuery(NO_QUERY)}>
                  {t.clear}
                </button>
              )}
            </div>
            {result !== undefined && (
              <p className="result">
                {t.resultLead(trip!.scheduled, t.stopName(stop!))}
                {result ? (
                  <>
                    <strong>
                      <Range stop={result} boarding={stop!.boarding} />
                    </strong>
                    <small>{t.paren(t.records(result.count))}</small>
                    {stop!.boarding === 'board' && result.fromPrevious && (
                      <small className="from-previous">
                        {t.fromPrevious(result.fromPrevious.min, result.fromPrevious.max)}
                        {t.paren(t.records(result.fromPrevious.count))}
                      </small>
                    )}
                  </>
                ) : (
                  t.noRecords
                )}
              </p>
            )}
            {(direction ? [direction] : overview.directions).map((d) => (
              <OverviewTable key={d.direction} direction={d} scheduled={trip?.scheduled ?? null} stopIndex={stopIndex >= 0 ? stopIndex : null} />
            ))}
            <ul className="notes">
              {t.overviewNotes(overview.unmatched).map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </>
        );
      }}
    </Loading>
  );
}

// One direction of the overview, narrowed to one trip and one stop when the query names them.
function OverviewTable({ direction: d, scheduled, stopIndex }: { direction: OverviewDirection; scheduled: string | null; stopIndex: number | null }) {
  const t = useText();
  const cross = useCrosshair();
  const columns = d.stops.map((s, k) => ({ stop: s, k })).filter(({ k }) => stopIndex === null || k === stopIndex);
  return (
    <section>
      <h2>{t.directionName(d.direction)}</h2>
      <div className="table-scroll">
        <table className="trips" {...cross.table}>
          <thead>
            <tr>
              <th {...cross.th(0)}>{t.scheduled}</th>
              {columns.map(({ stop, k }) => (
                <th key={stop.stopUID} {...cross.th(k + 1)}>
                  {t.shortStopName(stop)}
                  <small className="boarding">{t.boarding[stop.boarding]}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.trips
              .filter((t) => scheduled === null || t.scheduled === scheduled)
              .map((trip) => (
                <tr key={trip.scheduled}>
                  <td {...cross.td(trip.scheduled, 0)}>{trip.scheduled}</td>
                  {columns.map(({ stop: s, k }) => {
                    const stop = trip.stops[k];
                    return (
                      <td key={s.stopUID} {...cross.td(trip.scheduled, k + 1)}>
                        {stop ? (
                          <>
                            <Range stop={stop} boarding={s.boarding} />
                            {s.boarding === 'board' && stop.fromPrevious && (
                              <small className="count">{t.fromPreviousShort(stop.fromPrevious.min, stop.fromPrevious.max)}</small>
                            )}
                            <small className="count">{t.records(stop.count)}</small>
                          </>
                        ) : (
                          <span className="missing">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RawPage() {
  const t = useText();
  const load = useJson<RawTrips>('raw-trips.json');
  return (
    <Loading load={load}>
      {(raw) => (
        <>
          {raw.directions.map((d) => (
            <RawTable key={d.direction} direction={d} />
          ))}
          <ul className="notes">
            {t.rawNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </>
      )}
    </Loading>
  );
}

function RawTable({ direction: d }: { direction: RawTrips['directions'][number] }) {
  const t = useText();
  const cross = useCrosshair();
  return (
    <section>
      <h2>{t.directionName(d.direction)}</h2>
      <p className="note">{t.tripsNewestFirst(d.trips.length)}</p>
      <div className="table-scroll">
        <table className="trips raw" {...cross.table}>
          <thead>
            <tr>
              {t.rawColumns.map((name, col) => (
                <th key={name} {...cross.th(col)}>
                  {name}
                </th>
              ))}
              {d.stops.map((s, k) => (
                <th key={s.stopUID} {...cross.th(t.rawColumns.length + k)}>
                  {t.shortStopName(s)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {d.trips.map((trip) => {
              const row = `${trip.source}/${trip.date}/${trip.plate}/${trip.tripStart}`;
              const fields = [shortDate(trip.date), trip.scheduled ?? '—', trip.tripStart ?? '—', trip.plate, trip.source === 'tdx' ? 'TDX' : 'App'];
              return (
                <tr key={row}>
                  {fields.map((value, col) => (
                    <td key={t.rawColumns[col]} {...cross.td(row, col)}>
                      {value}
                    </td>
                  ))}
                  {trip.stops.map((s, k) => (
                    <td key={d.stops[k]!.stopUID} {...cross.td(row, t.rawColumns.length + k)}>
                      {trip.source === 'app' ? (
                        s.time ? <span>{s.time}</span> : <span className="missing">—</span>
                      ) : (
                        <>
                          {s.arrival && <span>{s.arrival}</span>}
                          {s.departure && <small className="departure">
                              {t.departure} {s.departure}
                            </small>}
                          {!s.arrival && !s.departure && <span className="missing">—</span>}
                        </>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)}/${Number(d)}`;
}
