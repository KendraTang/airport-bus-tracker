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
  overviewTab: string;
  rawTab: string;
  updated: (time: string) => string;
  // A link to this language's page, shown on the other page and named in this language.
  languageName: string;
  // Shown on the other language's page to readers whose browser prefers this language.
  hint: { text: string; action: string; dismiss: string };
  loading: string;
  loadFailed: (message: string) => string;
  directionName: (direction: number) => string;
  stopName: (stop: Stop) => string;
  shortStopName: (stop: Stop) => string;
  direction: string;
  trip: string;
  stop: string;
  all: string;
  clear: string;
  resultLead: (scheduled: string, stopName: string) => string;
  noRecords: string;
  records: (count: number) => string;
  paren: (text: string) => string;
  fromPrevious: (min: number, max: number) => string;
  // The same, short enough for a table cell.
  fromPreviousShort: (min: number, max: number) => string;
  boarding: Record<Stop['boarding'], string>;
  scheduled: string;
  overviewNotes: (unmatched: number) => string[];
  tripsNewestFirst: (count: number) => string;
  rawColumns: string[];
  departure: string;
  rawNotes: string[];
}

const zh: Text = {
  title: '1960 機場巴士班次紀錄',
  overviewTab: '班次概況',
  rawTab: '原始紀錄',
  updated: (time) => `最後更新 ${time}`,
  languageName: '中文',
  hint: { text: '這個網站有中文版。', action: '切換到中文', dismiss: '關閉' },
  loading: '載入中⋯',
  loadFailed: (message) => `資料載入失敗（${message}）`,
  directionName: (direction) => (direction === 0 ? '往機場' : '往市府轉運站'),
  stopName: (stop) => stop.name,
  shortStopName: (stop) => stop.name.replace('桃園機場', ''),
  direction: '方向',
  trip: '班次',
  stop: '站名',
  all: '全部',
  clear: '清除',
  resultLead: (scheduled, stopName) => `${scheduled} 班在${stopName}：`,
  noRecords: '沒有紀錄',
  records: (count) => `${count} 筆`,
  paren: (text) => `（${text}）`,
  fromPrevious: (min, max) => `距前站約 ${min === max ? min : `${min}～${max}`} 分鐘`,
  fromPreviousShort: (min, max) => `距前站約 ${min === max ? min : `${min}～${max}`} 分鐘`,
  boarding: { board: '上車', alight: '下車' },
  scheduled: '表定',
  overviewNotes: (unmatched) => [
    '資料來自 TDX 公車動態的進出站事件（A2），由本專案自行收集，不含第三方 App 的抄錄紀錄。這不是官方資料。',
    '每格是這班車在這一站出現過的時間範圍：從歷來最早的到站，到歷來最晚的離站；下方是這一站的紀錄筆數，每天最多一筆。時間捨去秒數。',
    '上車站最好在範圍開頭以前到站，下車站最晚在範圍結尾抵達，所以另一端以淡色顯示。',
    '上車站的「距前站」是從前一站離站到這一站到站，歷來最短到最長的時間，以整分鐘往外取整：看到車子從前一站離站時，至少還有最短的那麼久。只計算兩個事件都有紀錄的日子，樣本通常比筆數少。',
    '起站的到站與發車事件都常漏記，所以起站另外納入 TDX 記錄的實際發車時間與表定時間；實際提早發車時，會顯示比表定更早的時間。',
    '某天漏記某一站時，以前後站推得範圍：車子到下一站之前一定先經過這一站，所以每站的最早時間不晚於後面各站，最晚時間不早於前面各站。',
    'TDX 每台車只保留最新的一筆事件，車輛通常在兩分鐘內離站，到站事件常在被查到之前就被離站事件取代。某天只記到其中一個時，以它代替另一個；以離站代替時，那天實際抵達得更早。',
    '沒有紀錄的格子以「—」表示，不做推算。',
    '班次以表定發車時間辨識：實際發車時間與表定相差 20 分鐘以內，就算那一班。' +
      (unmatched > 0 ? `另有 ${unmatched} 班對不到表定班次，未列入。` : ''),
    '首班車幾乎每天都有紀錄；其他班次主要來自每 6 天一次的全天收集，筆數較少，最早與最晚時間也較不可靠。',
    '平日與假日合併計算。目前首班車在平日與週末沒有明顯差異；其他班次的週末全天資料只有一天，還無法比較。',
    '午夜後的時間以 24 時以上表示，例如 25:15 是隔天凌晨 01:15，仍算在前一天的班次。',
    '查詢條件存在這個瀏覽器裡，下次開啟時沿用。',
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
  overviewTab: 'Overview',
  rawTab: 'Raw records',
  updated: (time) => `Updated ${time} (Taipei time)`,
  languageName: 'English',
  hint: { text: 'This site is also available in English.', action: 'View in English', dismiss: 'Close' },
  loading: 'Loading…',
  loadFailed: (message) => `Could not load the data (${message})`,
  directionName: (direction) => (direction === 0 ? 'To Taoyuan Airport' : 'To Taipei City Hall Bus Station'),
  stopName: (stop) => stop.nameEn,
  shortStopName: (stop) => stop.nameEn.replace('Taiwan Taoyuan International Airport ', ''),
  direction: 'Direction',
  trip: 'Trip',
  stop: 'Stop',
  all: 'All',
  clear: 'Clear',
  resultLead: (scheduled, stopName) => `The ${scheduled} trip at ${stopName}: `,
  noRecords: 'no records',
  records: (count) => (count === 1 ? '1 record' : `${count} records`),
  paren: (text) => ` (${text})`,
  fromPrevious: (min, max) => `about ${min === max ? min : `${min}–${max}`} min from the previous stop`,
  fromPreviousShort: (min, max) => `${min === max ? min : `${min}–${max}`} min from prev. stop`,
  boarding: { board: 'Pick-up', alight: 'Drop-off' },
  scheduled: 'Scheduled',
  overviewNotes: (unmatched) => [
    'Times come from the arrival and departure events (A2) of the TDX real-time bus data, collected by this project. Records copied from a third-party app are not included. This is not official data.',
    'Each cell is the range of times this trip has been at the stop: from the earliest arrival to the latest departure on record. Below it is the number of records at the stop, at most one a day. Seconds are dropped.',
    'At a pick-up stop, be there before the start of the range; at a drop-off stop, the bus arrives by the end of it. The other end is faded.',
    'At pick-up stops, the time from the previous stop is the shortest to the longest on record, from leaving the previous stop to arriving at this one, rounded outwards to whole minutes: once the bus leaves the previous stop, you have at least the shortest time. Only days with both events recorded count, so there are usually fewer of them than records.',
    'Arrivals and departures at the first stop are often missed, so the first stop also takes in the start time recorded by TDX and the scheduled time. When a bus left early, the range starts before the scheduled time.',
    'When a stop was missed on some day, the range follows from the stops around it: a bus passes a stop before reaching the next, so no stop’s earliest time is later than a later stop’s, and no stop’s latest time is earlier than an earlier stop’s.',
    'TDX keeps only the latest event of each bus. Buses usually leave a stop within two minutes, so an arrival is often replaced by the departure before it is polled. On a day with only one of the two, it stands in for the other; when the departure stands in, the bus arrived earlier that day.',
    '“—” marks a stop without records; nothing is estimated.',
    'Trips are told apart by their scheduled departure: a trip that started within 20 minutes of a scheduled time is that trip.' +
      (unmatched > 0 ? ` ${unmatched} more ${unmatched === 1 ? 'trip matches' : 'trips match'} no scheduled time and ${unmatched === 1 ? 'is' : 'are'} not listed.` : ''),
    'The first trip is recorded almost every day. Other trips come mostly from the full-day collection every 6 days, so they have fewer records and less certain earliest and latest times.',
    'Weekdays and weekends are counted together. So far the first trip shows no clear difference between them; the other trips have only one weekend day on record, too few to compare.',
    'Times after midnight go past 24:00: 25:15 is 01:15 the next morning, still counted with the previous day’s trips.',
    'Your query is kept in this browser for your next visit.',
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
