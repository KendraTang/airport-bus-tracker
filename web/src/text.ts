// Every piece of interface text, in each language the site is served in. Each language has its own page (see
// src/cli/prerender.ts), so search engines index both.

import { createContext, useContext } from 'react';
import type { Stop } from '../../src/export/types.ts';

export type Lang = 'zh' | 'en';

// Where each language's page is, under the site's base path.
export const LANG_PATH: Record<Lang, string> = { zh: '', en: 'en/' };

// For the lang and hreflang attributes; matches each page's <html lang>.
export const LANG_TAG: Record<Lang, string> = { zh: 'zh-Hant-TW', en: 'en' };

export function langOfPage(htmlLang: string): Lang {
  return htmlLang.startsWith('en') ? 'en' : 'zh';
}

export interface Text {
  title: string;
  // The overview has a tab for each direction; the raw records are linked from below it.
  directionTab: (direction: number) => string;
  rawTab: string;
  rawLink: string;
  updated: (time: string) => string;
  // A link to this language's page, shown on the other page and named in this language.
  languageName: string;
  theme: { toDark: string; toLight: string };
  // Shown on the other language's page to readers whose browser prefers this language.
  hint: { text: string; action: string; dismiss: string };
  loading: string;
  loadFailed: (message: string) => string;
  directionName: (direction: number) => string;
  stopName: (stop: Stop) => string;
  shortStopName: (stop: Stop) => string;
  // Names of the switches for what the overview cells show besides the time range.
  details: { fromPrevious: string; records: string };
  records: (count: number) => string;
  fromPrevious: (min: number, max: number) => string;
  boarding: Record<Stop['boarding'], string>;
  scheduled: string;
  // The fare and how to pay, from the operator's route page, shown below the overview.
  fare: { text: string; source: string };
  overviewNotes: string[];
  tripsNewestFirst: (count: number) => string;
  rawColumns: string[];
  departure: string;
  rawNotes: string[];
}

const zh: Text = {
  title: '1960 機場巴士班次紀錄',
  directionTab: (direction) => (direction === 0 ? '往桃園機場' : '往市府轉運站'),
  rawTab: '原始紀錄',
  rawLink: '查看原始紀錄：每一班車在每一站的到站與離站時間',
  updated: (time) => `最後更新 ${time}`,
  languageName: '中文',
  theme: { toDark: '切換為深色模式', toLight: '切換為淺色模式' },
  hint: { text: '這個網站有中文版。', action: '切換到中文', dismiss: '關閉' },
  loading: '載入中⋯',
  loadFailed: (message) => `資料載入失敗（${message}）`,
  directionName: (direction) => (direction === 0 ? '往桃園機場' : '往市府轉運站'),
  stopName: (stop) => stop.name,
  shortStopName: (stop) => stop.name.replace('桃園機場', ''),
  details: { fromPrevious: '距前站時間', records: '資料筆數' },
  records: (count) => `${count} 筆`,
  fromPrevious: (min, max) => `距前站約 ${min === max ? min : `${min}～${max}`} 分鐘`,
  boarding: { board: '上車', alight: '下車' },
  scheduled: '表定',
  fare: {
    text: '票價（與桃園機場之間，全票／半票）：市府轉運站 200／100 元、君悅 190／95 元、遠東與福華 175／85 元。可刷電子票證；付現請自備零錢，恕不找零。',
    source: '大有巴士官網（2026/12/9 查詢）',
  },
  overviewNotes: [
    '資料由本專案從交通部 TDX 公車動態自行收集，不是官方資料，僅供參考。',
    '每格是這班車歷來在這一站的最早抵達時間與最晚離站時間。',
    '「距前站時間」是車子從前一站開出到抵達這一站，歷來最短到最長花的時間：在公車動態 App 上看到車子離開前一站時，至少還有最短的那麼久。',
    '首班車幾乎每天都有紀錄；其他班次約每 6 天記錄一次，紀錄較少、範圍也較不準，可以打開「資料筆數」看看。平日與假日合併計算。',
    '超過 24 時的時間是隔天凌晨，例如 25:15 是 01:15。',
  ],
  tripsNewestFirst: (count) => `共 ${count} 班，新的在前。`,
  rawColumns: ['日期', '表定', '發車', '車牌', '來源'],
  departure: '離',
  rawNotes: [
    '每一列是一個班次：TDX 的進出站事件（A2），包含每天的首班車收集和每 6 天一次的全天收集。上排為到站時間，「離」為離站時間；同一事件在多次查詢中重複出現時，取最早的時間。',
    '到站事件常在被查到之前就被離站事件取代，所以許多站只有離站時間。首班車收集只追蹤首班車，其他班次在那段時間只會留下部分紀錄。',
    '「表定」是與實際發車時間相差 20 分鐘以內的表定班次；對不到時以「—」表示。',
    '來源為 App 的班次，是收集器上線前（10/23 至 10/29）從「台灣公車何時來」抄錄的往機場班次，不分到站與離站、只到分鐘，未計入班次概況。',
    '午夜後的時間以 24 時以上表示，並算在前一天。11/15 因收集用的電腦斷網，整天沒有紀錄。',
  ],
};

const en: Text = {
  title: 'Airport Bus 1960 Trip Records',
  directionTab: (direction) => (direction === 0 ? 'To Taoyuan Airport' : 'To Taipei City Hall'),
  rawTab: 'Raw records',
  rawLink: 'See the raw records: each trip’s arrival and departure at every stop',
  updated: (time) => `Updated ${time} (Taipei time)`,
  languageName: 'English',
  theme: { toDark: 'Switch to dark mode', toLight: 'Switch to light mode' },
  hint: { text: 'This site is also available in English.', action: 'View in English', dismiss: 'Close' },
  loading: 'Loading…',
  loadFailed: (message) => `Could not load the data (${message})`,
  directionName: (direction) => (direction === 0 ? 'To Taoyuan Airport' : 'To Taipei City Hall Bus Station'),
  stopName: (stop) => stop.nameEn,
  shortStopName: (stop) => stop.nameEn.replace('Taiwan Taoyuan International Airport ', ''),
  details: { fromPrevious: 'Time from previous stop', records: 'Record counts' },
  records: (count) => (count === 1 ? '1 record' : `${count} records`),
  fromPrevious: (min, max) => `${min === max ? min : `${min}–${max}`} min from prev. stop`,
  boarding: { board: 'Pick-up', alight: 'Drop-off' },
  scheduled: 'Scheduled',
  fare: {
    text: 'Fares to or from Taoyuan Airport (full / half): City Hall NT$200 / 100, Grand Hyatt NT$190 / 95, Far Eastern Plaza Hotel and Howard Plaza NT$175 / 85. Electronic tickets such as EasyCard are accepted; cash riders need exact change.',
    source: 'Airbus (大有巴士), checked Dec 9, 2026',
  },
  overviewNotes: [
    'Collected by this project from Taiwan’s TDX real-time bus data. Not official data; for reference only.',
    'Each cell shows the earliest arrival and the latest departure of this trip at the stop on record.',
    '“Time from previous stop” is the shortest to the longest time on record from leaving the previous stop to reaching this one: once a real-time bus app shows the bus leaving the previous stop, you have at least the shortest time.',
    'The first trip is recorded almost every day; other trips about every 6 days, so they have fewer records and less certain ranges. Turn on “Record counts” to see how many. Weekdays and weekends are counted together.',
    'Times past 24:00 are early the next morning: 25:15 is 01:15.',
  ],
  tripsNewestFirst: (count) => `${count} trips, newest first.`,
  rawColumns: ['Date', 'Scheduled', 'Started', 'Plate', 'Source'],
  departure: 'dep.',
  rawNotes: [
    'Each row is a trip, from the TDX arrival and departure events (A2) of both the daily first-trip collection and the full-day collection every 6 days. The upper time is the arrival, “dep.” the departure. An event seen in several polls keeps its earliest time.',
    'Arrivals are often replaced by departures before they are polled, so many stops only have a departure. The first-trip collection follows only the first trip, so other trips running at that time have partial records.',
    '“Scheduled” is the scheduled departure within 20 minutes of the start time, or “—” when there is none.',
    'Trips from “App” were copied from the third-party app 台灣公車何時來 before the collector started (Oct 23 to 29). They go to the airport only, do not tell arrivals from departures, are to the minute, and are not counted in the overview.',
    'Times after midnight go past 24:00 and count with the previous day. There are no records for Nov 15, when the collecting computer lost its network connection.',
  ],
};

export const TEXT: Record<Lang, Text> = { zh, en };

export const LangContext = createContext<Lang>('zh');

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useText(): Text {
  return TEXT[useLang()];
}
