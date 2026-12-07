# 1960 機場巴士班次紀錄

**網站：<https://kendratang.github.io/airport-bus-tracker/>**（English: <https://kendratang.github.io/airport-bus-tracker/en/>）

大有巴士 1960（市府轉運站－桃園機場）每一班車在每一站的實際到站與離站時間。資料由本專案從交通部 TDX 公車動態自行收集，每天記錄首班車，每 6 天記錄一次兩個方向的所有班次。非官方資料。

- **往桃園機場／往市府轉運站**：首頁的兩個分頁，列出每個表定班次在每一站出現過的時間範圍。上車站看最早時間，下車站看最晚時間，上車站另外列出從前一站過來要多久。
- **原始紀錄**：每一班車在每一站的到站與離站時間，從首頁最下方的連結進入。

## 文件

- [`docs/SITE_DATA.md`](docs/SITE_DATA.md)：網站資料的格式與統計規則
- [`docs/TDX_API.md`](docs/TDX_API.md)：使用的 TDX API 與實測行為
- [`docs/TIMETABLE.md`](docs/TIMETABLE.md)：1960 時刻表
- [`docs/APP_DRIVING_LOG.md`](docs/APP_DRIVING_LOG.md)：收集器上線前，從第三方 App 抄錄的紀錄

## 開發

```sh
npm ci
npm test
npm run dev     # 匯出資料並啟動網站
npm run build   # 建置網站，首頁預先渲染成靜態 HTML
```

推送到 `main` 後，GitHub Actions 會建置並部署到 GitHub Pages。

### 改動時要一併檢查的檔案

- [`web/public/llms.txt`](web/public/llms.txt)：給 AI agent 看的網站說明，發布在 `/airport-bus-tracker/llms.txt`。它描述了網站的頁面、資料檔、收集頻率與時間的表示方式，是手寫的，不會自動更新。新增或刪除頁面、改資料檔的名稱或欄位、改收集排程、改網址時，要確認是否需要同步修改。
