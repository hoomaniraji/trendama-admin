# Trendama Backoffice

A static review panel for Trendama product candidates. Review-only: it never
publishes anything and has no auto-learning or auto-publish logic. A human
approves or rejects each candidate into a group; the decisions are exported
for the coordinator to apply to the live site.

## What it is

- Persian RTL UI, mobile-first, plain HTML + CSS + vanilla JS. No build step,
  no framework, no external fonts or CDNs (YouTube thumbnails/embeds load
  only when a candidate actually has a video).
- Top row: 13 group chips (one active at a time) with live counts per group,
  fetched at runtime from the amazon-central API
  (`https://amazon-central-ten.vercel.app/api/amazon-data?site=trendama`).
  Occasions = products with an `event` set; other groups = products by
  `category` (tech → Gadgets, beauty → Self-care). If the fetch fails, the
  panel shows bundled fallback counts (total 52) and says "counts offline".
- Candidate cards from `candidates.json` (bundled). If `SHEET_CSV_URL` is set
  in `config.js`, the Sheet CSV is used instead, falling back to
  `candidates.json` on failure.
- Each card shows title, description, trend evidence + source, price band
  (labelled راهنما — a guide price, never verified), ASIN if known (else —),
  and the official video: a YouTube thumbnail that plays the embed on tap,
  or a "ویدیو هنوز ثبت نشده" placeholder when no video is recorded.
  ASINs, video IDs and prices are never invented — unknown fields stay empty.
- Per card: approve into the selected group (with a per-card group `<select>`
  to change the target group), reject, and an optional "چرا؟" reason.
  Decisions can be changed after being made.
- Decisions are saved to `localStorage`. The "خروجی تصمیم‌ها" section copies
  them as JSON or downloads them as CSV.

## Wiring the Google Sheet (coordinator)

Edit `config.js`:

```js
window.BACKOFFICE_CONFIG = {
  SHEET_CSV_URL: "",   // published CSV of the Candidates tab (or "" = bundled candidates.json)
  APPS_SCRIPT_URL: ""  // deployed Apps Script web-app URL (or "" = local mode)
};
```

- **Sheet CSV:** in the Sheet, File > Share > Publish to web, publish the
  Candidates tab as CSV, paste the URL as `SHEET_CSV_URL`. Same columns as
  `candidates.json`: title, description, source, trendEvidence,
  suggestedGroup, priceBand, asin, videoId, status.
- **Apps Script bridge:** see `apps-script/Code.gs` — create the script bound
  to the sheet (Extensions > Apps Script), deploy as a web app ("Execute as
  me", "Who has access: Anyone"), paste the `/exec` URL as `APPS_SCRIPT_URL`.
  `doGet` returns the Candidates tab as JSON; `doPost` appends a decision row
  (`date | asin | title | group | decision | reason`) to the Decisions tab
  and returns `{ok:true}`.
- **Local mode (v1 default):** with `APPS_SCRIPT_URL` empty, the panel says
  plainly that decisions are stored on this device only. When it is set,
  each decision is POSTed as JSON
  `{date, asin, title, group, decision, reason}` and success/failure is
  shown on the card. Sync is never faked.

## Run locally

Any static server, e.g.:

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

## Security

v1 has no login — keep the deployed URL unlisted. Do not put secrets in
`config.js`; the two URLs above are the only configuration.
