# 網站資料格式

網站讀取的 JSON 由 `npm run export` 從 repo 內的原始資料產生，輸出到 `web/public/data/`，不進 repo。型別定義在 `src/export/types.ts`，網站與匯出程式共用。

所有時間都是台灣時間（`Asia/Taipei`）。

網站有中文（`/`）與英文（`/en/`）兩頁，讀取同一份資料；介面文字在 `web/src/text.ts`，英文站名來自 `stops[].nameEn`。`npm run build` 會把兩頁的班次概況（兩個方向都包含，另一個方向隱藏）預先渲染成靜態 HTML，並把 `summary.json` 與 `overview.json` 的內容一起寫進頁面，讓搜尋引擎不必執行 JavaScript 就看得到所有班次；另外產生列出兩頁、互相標為翻譯（`hreflang`）的 `sitemap.xml`（`src/cli/prerender.ts`）。`raw-trips.json` 仍在開啟原始紀錄頁時才讀取。

## summary.json

收集狀態。網站目前只用 `lastUpdatedAt`。

| 欄位 | 說明 |
|---|---|
| `collectedDates` | 有首班車收集紀錄（`mode` 為 `daily`）的日期，新的在前 |
| `fullDayDates` | 有全天來回紀錄的日期，新的在前 |
| `testRuns` | 測試執行（`--once`）的次數，不算在收集天數內 |
| `lastUpdatedAt` | 所有執行紀錄中最晚的結束時間；還沒有任何紀錄時為 `null` |

## overview.json

班次概況：每個表定班次在每一站出現過的時間範圍，從歷來最早的到站到歷來最晚的離站。由 `data/raw/` 下所有日期的 A2 事件彙總，格式見 `src/export/types.ts` 的 `Overview`。

```json
{
  "directions": [
    {
      "direction": 0,
      "name": "往機場",
      "stops": [{ "seq": 1, "stopUID": "THB289789", "name": "市府轉運站", "nameEn": "Taipei City Hall Bus Station", "boarding": "board" }],
      "trips": [
        {
          "scheduled": "04:40",
          "stops": [
            { "earliest": "04:39", "latest": "04:49", "count": 32, "fromPrevious": null },
            { "earliest": "04:44", "latest": "04:55", "count": 32, "fromPrevious": { "min": 3, "max": 6, "count": 20 } }
          ]
        }
      ]
    }
  ],
  "unmatched": 3
}
```

| 欄位 | 說明 |
|---|---|
| `directions` | `0` 往機場（6 站）、`1` 往市府轉運站（9 站） |
| `stops[].nameEn` | 英文站名，來自 StopOfRoute 的 `StopName.En`，英文版網頁使用 |
| `stops[].boarding` | `board` 只能上車、`alight` 只能下車，來自 StopOfRoute 的 `StopBoarding`（`docs/api-tests/2026-10-29/stopOfRoute.json`）。1960 沒有可上可下的站：往機場前 4 站上車、機場 2 站下車；往市府轉運站機場 2 站上車、其餘下車 |
| `trips` | 時刻表上的每一班，依時刻表順序；`scheduled` 為表定的首站發車時間 |
| `trips[].stops` | 與 `stops` 一一對應。`earliest` 為各天到站時間中最早的，`latest` 為各天離站時間中最晚的，`count` 為這一站有紀錄的天數。起站另外納入該班的實際發車時間（`TripStartTime`，每筆紀錄都有），`earliest` 也納入表定發車時間，因為起站的到站與發車事件都常漏記。`fromPrevious` 為從前一站離站到這一站到站的最短（`min`，無條件捨去）與最長（`max`，無條件進位）時間，以分鐘為單位，`count` 為兩個事件都有紀錄的天數；起站或沒有這樣的日子時為 `null`。沒有任何紀錄時整格為 `null` |
| `unmatched` | 對不到任何表定班次、未列入的班次數 |

規則：

- **班次切分**：同一台車、同一方向，發車時間（`TripStartTime`）相差 10 分鐘以內的事件算同一班，與收集器判斷同一趟的規則相同。營運日依發車時間判斷，從 03:00 算到隔天 03:00，午夜後發車的末班車仍算在前一天。
- **對應表定班次**：每一班對應發車時間最接近、相差 20 分鐘以內的表定班次（`src/config.ts` 的 `TIMETABLE`，來自 `docs/TIMETABLE.md`）。同一天有兩班對到同一個表定班次時，較近的那班保留，另一班算在 `unmatched`。
- **同一事件**：每次查詢都會重複列出還有效的事件，同一天同一站的同一種事件取最早的時間。
- **到站或離站缺一個時**：A2 每台車只保留最新一筆事件。車輛通常在兩分鐘內離站（停站時間中位數約 110 秒），到站事件常在被查到之前就被離站事件取代；離站事件則會留到下一站到站，很少漏掉。某天只記到其中一個時，以它代替另一個，所以每一站只有一個天數。以離站代替到站時，那天實際抵達得更早。
- **前後站的順序**：車子到下一站之前一定先經過這一站，所以每站的 `earliest` 取它與後面各站 `earliest` 中最早的，`latest` 取它與前面各站 `latest` 中最晚的。這補上某天漏記某一站的情況，也讓表格不會前後顛倒；`count` 仍只算該站實際有紀錄的天數，完全沒有紀錄的站仍為 `null`。
- **前一站過來的時間**：只用真的有到站事件的日子。以離站代替到站會多算停站時間，讓人以為時間比實際寬裕。
- **不推算**：除了上面的範圍推論，只用有紀錄的時間。
- **時間精度**：捨去秒數，只到分鐘，與時鐘的讀法相同。午夜後的時間以 24 時以上表示（`25:15` 是隔天 01:15），與時刻表的 `24:15` 一致。
- **平日與假日合併計算**。2026-12-01 比較過：首班車在平日與週末沒有明顯差異；其他班次的週末全天資料只有 10/31 一天，還無法比較。

## raw-trips.json

原始紀錄：每個方向一張表，每一列是一個班次，列出它在每一站的到站與離站時間，新的在前。格式見 `src/export/types.ts` 的 `RawTrips`。

| 欄位 | 說明 |
|---|---|
| `directions` | 與 `overview.json` 相同的兩個方向與站 |
| `trips[].date` | 營運日，切分方式與 `overview.json` 相同 |
| `trips[].scheduled` | 對應的表定班次，規則與 `overview.json` 相同；對不到時為 `null` |
| `trips[].tripStart` | 實際發車時間（`HH:MM:SS`；App 紀錄為 `HH:MM`） |
| `trips[].plate` | 車牌 |
| `trips[].source` | `tdx` 為本專案收集的 A2 事件；`app` 為收集器上線前從第三方 App 抄錄的紀錄，見 `docs/APP_DRIVING_LOG.md` |
| `trips[].stops` | 與 `stops` 一一對應。`arrival`、`departure` 為到站與離站時間（`HH:MM:SS`，午夜後以 24 時以上表示），沒有紀錄時為 `null`。App 紀錄不分到站與離站，時間放在 `time`，只到分鐘 |

- **時間取捨**：同一事件在多次查詢中重複出現時，取最早的時間。和 `overview.json` 不同，這裡不以離站代替到站，首站的到站與終點站的離站有紀錄時也會列出。
- **App 紀錄**：只有往機場方向，未計入 `overview.json`。
