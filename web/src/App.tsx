import { useEffect, useState, type PointerEvent, type ReactNode } from 'react';
import type { Overview, RawTrips, Stop, Summary } from '../../src/export/types.ts';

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

export function App() {
  const [page, setPage] = useState<Page>(pageFromHash);
  useEffect(() => {
    const onChange = () => setPage(pageFromHash());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  const summary = useJson<Summary>('summary.json');

  return (
    <main>
      <h1>1960 機場巴士班次紀錄</h1>
      <nav>
        <a href="#/" aria-current={page === 'overview' ? 'page' : undefined}>
          班次概況
        </a>
        <a href="#/raw" aria-current={page === 'raw' ? 'page' : undefined}>
          原始紀錄
        </a>
        {summary.state === 'ready' && summary.data.lastUpdatedAt && (
          <span className="updated">最後更新 {taipeiTime(summary.data.lastUpdatedAt)}</span>
        )}
      </nav>
      {page === 'overview' ? <OverviewPage /> : <RawPage />}
    </main>
  );
}

function Loading<T>({ load, children }: { load: Load<T>; children: (data: T) => ReactNode }) {
  if (load.state === 'loading') return <p className="note">載入中⋯</p>;
  if (load.state === 'error') return <p className="error">資料載入失敗（{load.message}）</p>;
  return <>{children(load.data)}</>;
}

const shortStopName = (name: string) => name.replace('桃園機場', '');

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

function fromPreviousText({ min, max }: NonNullable<OverviewStop['fromPrevious']>): string {
  return `距前站約 ${min === max ? min : `${min}～${max}`} 分鐘`;
}

function OverviewPage() {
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
                方向
                <select
                  value={direction?.direction ?? ''}
                  onChange={(e) => setQuery({ ...NO_QUERY, direction: e.target.value === '' ? null : Number(e.target.value) })}
                >
                  <option value="">全部</option>
                  {overview.directions.map((d) => (
                    <option key={d.direction} value={d.direction}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                班次
                <select
                  value={trip?.scheduled ?? ''}
                  disabled={!direction}
                  onChange={(e) => setQuery({ ...query, scheduled: e.target.value || null })}
                >
                  <option value="">全部</option>
                  {direction?.trips.map((t) => (
                    <option key={t.scheduled} value={t.scheduled}>
                      {t.scheduled}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                站名
                <select value={stop?.stopUID ?? ''} disabled={!direction} onChange={(e) => setQuery({ ...query, stopUID: e.target.value || null })}>
                  <option value="">全部</option>
                  {direction?.stops.map((s) => (
                    <option key={s.stopUID} value={s.stopUID}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              {(direction || trip || stop) && (
                <button type="button" onClick={() => setQuery(NO_QUERY)}>
                  清除
                </button>
              )}
            </div>
            {result !== undefined && (
              <p className="result">
                {trip!.scheduled} 班在{stop!.name}：
                {result ? (
                  <>
                    <strong>
                      <Range stop={result} boarding={stop!.boarding} />
                    </strong>
                    <small>（{result.count} 筆）</small>
                    {stop!.boarding === 'board' && result.fromPrevious && (
                      <small className="from-previous">
                        {fromPreviousText(result.fromPrevious)}（{result.fromPrevious.count} 筆）
                      </small>
                    )}
                  </>
                ) : (
                  '沒有紀錄'
                )}
              </p>
            )}
            {(direction ? [direction] : overview.directions).map((d) => (
              <OverviewTable key={d.direction} direction={d} scheduled={trip?.scheduled ?? null} stopIndex={stopIndex >= 0 ? stopIndex : null} />
            ))}
            <ul className="notes">
              <li>資料來自 TDX 公車動態的進出站事件（A2），由本專案自行收集，不含第三方 App 的抄錄紀錄。</li>
              <li>每格是這班車在這一站出現過的時間範圍：從歷來最早的到站，到歷來最晚的離站；下方是這一站的紀錄筆數，每天最多一筆。時間捨去秒數。</li>
              <li>上車站最好在範圍開頭以前到站，下車站最晚在範圍結尾抵達，所以另一端以淡色顯示。</li>
              <li>上車站的「距前站」是從前一站離站到這一站到站，歷來最短到最長的時間，以整分鐘往外取整：看到車子從前一站離站時，至少還有最短的那麼久。只計算兩個事件都有紀錄的日子，樣本通常比筆數少。</li>
              <li>起站的到站與發車事件都常漏記，所以起站另外納入 TDX 記錄的實際發車時間與表定時間；實際提早發車時，會顯示比表定更早的時間。</li>
              <li>某天漏記某一站時，以前後站推得範圍：車子到下一站之前一定先經過這一站，所以每站的最早時間不晚於後面各站，最晚時間不早於前面各站。</li>
              <li>
                TDX 每台車只保留最新的一筆事件，車輛通常在兩分鐘內離站，到站事件常在被查到之前就被離站事件取代。某天只記到其中一個時，以它代替另一個；以離站代替時，那天實際抵達得更早。
              </li>
              <li>沒有紀錄的格子以「—」表示，不做推算。</li>
              <li>
                班次以表定發車時間辨識：實際發車時間與表定相差 20 分鐘以內，就算那一班。
                {overview.unmatched > 0 && `另有 ${overview.unmatched} 班對不到表定班次，未列入。`}
              </li>
              <li>首班車幾乎每天都有紀錄；其他班次主要來自每 6 天一次的全天收集，筆數較少，最早與最晚時間也較不可靠。</li>
              <li>平日與假日合併計算。目前首班車在平日與週末沒有明顯差異；其他班次的週末全天資料只有一天，還無法比較。</li>
              <li>午夜後的時間以 24 時以上表示，例如 25:15 是隔天凌晨 01:15，仍算在前一天的班次。</li>
              <li>查詢條件存在這個瀏覽器裡，下次開啟時沿用。</li>
            </ul>
          </>
        );
      }}
    </Loading>
  );
}

// One direction of the overview, narrowed to one trip and one stop when the query names them.
function OverviewTable({ direction: d, scheduled, stopIndex }: { direction: OverviewDirection; scheduled: string | null; stopIndex: number | null }) {
  const cross = useCrosshair();
  const columns = d.stops.map((s, k) => ({ stop: s, k })).filter(({ k }) => stopIndex === null || k === stopIndex);
  return (
    <section>
      <h2>{d.name}</h2>
      <div className="table-scroll">
        <table className="trips" {...cross.table}>
          <thead>
            <tr>
              <th {...cross.th(0)}>表定</th>
              {columns.map(({ stop, k }) => (
                <th key={stop.stopUID} {...cross.th(k + 1)}>
                  {shortStopName(stop.name)}
                  <small className="boarding">{stop.boarding === 'board' ? '上車' : '下車'}</small>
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
                            {s.boarding === 'board' && stop.fromPrevious && <small className="count">{fromPreviousText(stop.fromPrevious)}</small>}
                            <small className="count">{stop.count} 筆</small>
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
  const load = useJson<RawTrips>('raw-trips.json');
  return (
    <Loading load={load}>
      {(raw) => (
        <>
          {raw.directions.map((d) => (
            <RawTable key={d.direction} direction={d} />
          ))}
          <ul className="notes">
            <li>每一列是一個班次：TDX 的進出站事件（A2），包含每天的首班車收集和每 6 天一次的全天收集。上排為到站時間，「離」為離站時間；同一事件在多次查詢中重複出現時，取最早的時間。</li>
            <li>到站事件常在被查到之前就被離站事件取代，所以許多站只有離站時間。首班車收集只追蹤首班車，其他班次在那段時間只會留下部分紀錄。</li>
            <li>「表定」是與實際發車時間相差 20 分鐘以內的表定班次；對不到時以「—」表示。</li>
            <li>來源為 App 的班次，是收集器上線前（10/23 至 10/29）從「台灣公車何時來」抄錄的往機場班次，不分到站與離站、只到分鐘，未計入班次概況。</li>
            <li>午夜後的時間以 24 時以上表示，並算在前一天。11/15 因收集用的電腦斷網，整天沒有紀錄。</li>
          </ul>
        </>
      )}
    </Loading>
  );
}

const RAW_COLUMNS = ['日期', '表定', '發車', '車牌', '來源'];

function RawTable({ direction: d }: { direction: RawTrips['directions'][number] }) {
  const cross = useCrosshair();
  return (
    <section>
      <h2>{d.name}</h2>
      <p className="note">共 {d.trips.length} 班，新的在前。</p>
      <div className="table-scroll">
        <table className="trips raw" {...cross.table}>
          <thead>
            <tr>
              {RAW_COLUMNS.map((name, col) => (
                <th key={name} {...cross.th(col)}>
                  {name}
                </th>
              ))}
              {d.stops.map((s, k) => (
                <th key={s.stopUID} {...cross.th(RAW_COLUMNS.length + k)}>
                  {shortStopName(s.name)}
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
                    <td key={RAW_COLUMNS[col]} {...cross.td(row, col)}>
                      {value}
                    </td>
                  ))}
                  {trip.stops.map((s, k) => (
                    <td key={d.stops[k]!.stopUID} {...cross.td(row, RAW_COLUMNS.length + k)}>
                      {trip.source === 'app' ? (
                        s.time ? <span>{s.time}</span> : <span className="missing">—</span>
                      ) : (
                        <>
                          {s.arrival && <span>{s.arrival}</span>}
                          {s.departure && <small className="departure">離 {s.departure}</small>}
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
