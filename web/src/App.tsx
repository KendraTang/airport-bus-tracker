import { useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import type { Overview, RawTrips, Stop, Summary } from '../../src/export/types.ts';
import { LANG_PATH, LANG_TAG, LangContext, TEXT, useLang, useText, type Lang } from './text.ts';

type Load<T> = { state: 'loading' } | { state: 'error'; message: string } | { state: 'ready'; data: T };
// The overview of one direction, or the raw records.
type Page = 0 | 1 | 'raw';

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

const PAGE_HASH: Record<Page, string> = { 0: '#/', 1: '#/to-city', raw: '#/raw' };

// Prerendering has no location and always renders the overview towards the airport.
export const pageFromHash = (): Page => {
  const hash = typeof location === 'undefined' ? '' : location.hash;
  return hash === PAGE_HASH[1] ? 1 : hash === PAGE_HASH.raw ? 'raw' : 0;
};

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
    <>
      <header className="tools">
        <ThemeToggle />
        <LanguageLink />
      </header>
      <main>
        <LanguageHint />
        <h1>{t.title}</h1>
        {summary.state === 'ready' && summary.data.lastUpdatedAt && (
          <p className="updated">{t.updated(taipeiTime(summary.data.lastUpdatedAt))}</p>
        )}
        <nav>
          {([0, 1] as const).map((direction) => (
            <a key={direction} href={PAGE_HASH[direction]} aria-current={page === direction ? 'page' : undefined}>
              {t.directionTab(direction)}
            </a>
          ))}
        </nav>
        {page === 'raw' ? <RawPage /> : <OverviewPage direction={page} />}
      </main>
    </>
  );
}

type Theme = 'light' | 'dark';
// Set only once the reader picks a theme; until then the page follows the system. index.html applies it before the
// page is drawn, so it never flashes the other theme.
const THEME_KEY = 'theme';

function shownTheme(): Theme {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === 'light' || chosen === 'dark') return chosen;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function ThemeToggle() {
  const t = useText();
  // Unknown until after the first render, which has to match the prerendered page.
  const [theme, setTheme] = useState<Theme | null>(null);
  useEffect(() => {
    setTheme(shownTheme());
    const media = matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setTheme(shownTheme());
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const next: Theme = theme === 'dark' ? 'light' : 'dark';
  return (
    <button
      type="button"
      className="theme"
      aria-label={next === 'dark' ? t.theme.toDark : t.theme.toLight}
      title={next === 'dark' ? t.theme.toDark : t.theme.toLight}
      hidden={theme === null}
      onClick={() => {
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem(THEME_KEY, next);
        } catch {
          // Without storage the choice lasts until the page is left.
        }
        setTheme(next);
      }}
    >
      {/* The theme it switches to: a moon for dark, a sun for light. */}
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {next === 'dark' ? (
          <path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        )}
      </svg>
    </button>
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

// Goes to the same view (a direction or the raw records) on the other language's page.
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
      <span>
        {hint.text}{' '}
        <a href={langHref(other)} hrefLang={LANG_TAG[other]} onClick={(e) => switchLang(e, other)}>
          {hint.action}
        </a>
      </span>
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

// What the overview cells show besides the time range. Both off by default, to keep the table easy to scan.
type Details = { fromPrevious: boolean; records: boolean };
const NO_DETAILS: Details = { fromPrevious: false, records: false };
const DETAILS_KEY = 'overview-details';

function loadDetails(): Details {
  try {
    const saved = JSON.parse(localStorage.getItem(DETAILS_KEY) ?? 'null') as Partial<Details> | null;
    return { fromPrevious: saved?.fromPrevious === true, records: saved?.records === true };
  } catch {
    return NO_DETAILS;
  }
}

function saveDetails(details: Details): void {
  try {
    localStorage.setItem(DETAILS_KEY, JSON.stringify(details));
  } catch {
    // Without storage the choice is just not remembered.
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

// The operator's page for route 1960, where the fares come from.
const FARE_URL = 'https://www.airbus.com.tw/?section=59';

// Both directions are rendered, the other one hidden, so the prerendered page holds every trip for search engines.
function OverviewPage({ direction }: { direction: number }) {
  const t = useText();
  const load = useJson<Overview>('overview.json');
  // The saved choice is read after the first render, which has to match the prerendered page.
  const [details, setDetailsState] = useState<Details>(NO_DETAILS);
  useEffect(() => setDetailsState(loadDetails()), []);
  const toggle = (key: keyof Details) => {
    const next = { ...details, [key]: !details[key] };
    setDetailsState(next);
    saveDetails(next);
  };
  return (
    <Loading load={load}>
      {(overview) => (
        <>
          <div className="details">
            {(['fromPrevious', 'records'] as const).map((key) => (
              <button key={key} type="button" aria-pressed={details[key]} onClick={() => toggle(key)}>
                {t.details[key]}
              </button>
            ))}
          </div>
          {overview.directions.map((d) => (
            <section key={d.direction} hidden={d.direction !== direction}>
              <OverviewTable direction={d} details={details} />
            </section>
          ))}
          <p className="fare">
            {t.fare.text} <a href={FARE_URL}>{t.fare.source}</a>
          </p>
          <ul className="notes">
            {t.overviewNotes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          <p className="raw-link">
            <a href={PAGE_HASH.raw}>{t.rawLink}</a>
          </p>
        </>
      )}
    </Loading>
  );
}

// A table that scrolls sideways in a box of its own, with its header row kept at the top of the window while the
// table is in view. The box stops the header itself from sticking to the window: a sticky element sticks within its
// nearest scroll box. So the header shown on top is a copy, laid over the real one before the box and kept to the
// table's column widths and sideways scroll; the real one stays to size the columns.
function ScrollTable({
  className,
  head,
  children,
  ...tableProps
}: { className: string; head: ReactNode; children: ReactNode } & Omit<ComponentProps<'table'>, 'className' | 'children'>) {
  const copyBox = useRef<HTMLDivElement>(null);
  const tableBox = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const copyDiv = copyBox.current!;
    const box = tableBox.current!;
    const table = box.querySelector('table')!;
    const copy = copyDiv.querySelector('table')!;
    const cells = [...table.tHead!.rows[0]!.cells];
    const fit = () => {
      const copyCells = [...copy.tHead!.rows[0]!.cells];
      cells.forEach((cell, i) => {
        const width = `${cell.getBoundingClientRect().width}px`;
        Object.assign(copyCells[i]!.style, { width, minWidth: width, maxWidth: width });
      });
      copy.style.width = `${table.getBoundingClientRect().width}px`;
      copyDiv.style.marginBottom = `-${table.tHead!.getBoundingClientRect().height}px`;
      copyDiv.dataset.fitted = '';
      copyDiv.scrollLeft = box.scrollLeft;
    };
    fit();
    // Column widths change with the window, the details shown, and a hidden direction being shown.
    const observer = new ResizeObserver(fit);
    for (const cell of [table, ...cells]) observer.observe(cell);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="scroll-table">
      <div className="header-copy" ref={copyBox} aria-hidden="true">
        <table className={className}>{head}</table>
      </div>
      <div className="table-scroll" ref={tableBox} onScroll={() => (copyBox.current!.scrollLeft = tableBox.current!.scrollLeft)}>
        <table className={className} {...tableProps}>
          {head}
          {children}
        </table>
      </div>
    </div>
  );
}

function OverviewTable({ direction: d, details }: { direction: OverviewDirection; details: Details }) {
  const t = useText();
  const cross = useCrosshair();
  return (
    <ScrollTable
      className="trips overview"
      {...cross.table}
      head={
        <thead>
          <tr>
            <th {...cross.th(0)}>{t.scheduled}</th>
            {d.stops.map((stop, k) => (
              <th key={stop.stopUID} {...cross.th(k + 1)}>
                {t.shortStopName(stop)}
                <small className="boarding">{t.boarding[stop.boarding]}</small>
              </th>
            ))}
          </tr>
        </thead>
      }
    >
      <tbody>
        {d.trips.map((trip) => (
          <tr key={trip.scheduled}>
            <td {...cross.td(trip.scheduled, 0)}>{trip.scheduled}</td>
            {d.stops.map((s, k) => {
              const stop = trip.stops[k];
              return (
                <td key={s.stopUID} {...cross.td(trip.scheduled, k + 1)}>
                  {stop ? (
                    <>
                      <Range stop={stop} boarding={s.boarding} />
                      {details.fromPrevious && s.boarding === 'board' && stop.fromPrevious && (
                        <small className="count">{t.fromPrevious(stop.fromPrevious.min, stop.fromPrevious.max)}</small>
                      )}
                      {details.records && <small className="count">{t.records(stop.count)}</small>}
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
    </ScrollTable>
  );
}

function RawPage() {
  const t = useText();
  const load = useJson<RawTrips>('raw-trips.json');
  return (
    <Loading load={load}>
      {(raw) => (
        <>
          <h2>{t.rawTab}</h2>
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
      <h3>{t.directionName(d.direction)}</h3>
      <p className="note">{t.tripsNewestFirst(d.trips.length)}</p>
      <ScrollTable
        className="trips raw"
        {...cross.table}
        head={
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
        }
      >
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
      </ScrollTable>
    </section>
  );
}

function shortDate(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)}/${Number(d)}`;
}
