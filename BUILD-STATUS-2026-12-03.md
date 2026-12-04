# Trendama Backoffice — build status 2026-12-03 ~07:00 EST

## v1.0.3 — two user-reported bugs fixed (3 Dec ~12:10 EST)
- **Video showed nothing:** root cause was DATA, not the player — every candidate in the Sheet CSV and in bundled candidates.json had an empty videoId (the 3 Dec verification found only ONE official YouTube video among the 7: Pikachu, Jazwares FjNkREr5-yU). Fix: bundled candidates.json now carries the verified facts (Pikachu videoId + ASINs: Pikachu B0G2296B3J, Play-Doh Kitchen B0G2TC2HG8, LEGO Turtle B0FMS7PPHV, NeeDoh B0DR3JPPTX, BRIO train B0CFXZG8WD; price bands updated for LEGO ~$9.61 CAD and NeeDoh ~$9.99), and app.js merges them into empty Sheet cells by title — the Sheet itself is never written by the panel (his "don't touch the input" rule). The other 6 cards honestly still show "ویدیو هنوز ثبت نشده" because no official video exists for them (verified).
- **Chips didn't change the list:** root cause was CODE — renderCards() rendered all candidates regardless of selectedGroup; the chip only changed the per-card dropdown default (invisible). Fix: chips now filter the grid (decided group, else suggested group); new "همه" chip; filter status line ("نمایش: … — X از ۷ نامزد"); empty state with a "نمایش همهٔ نامزدها" button.

## Built and shipped
- Repo: https://github.com/hoomaniraji/trendama-admin — main @ 59aa8e5, tags v1.0 / v1.0.1 / v1.0.2
  - v1.0 (ad555a4): panel (Persian RTL, static, no build step)
  - v1.0.1 (92bdff7): fallback group counts fixed — pets 5, toys 5, jewelry 3 (verified live; the earlier browser check had misread those three rails)
  - v1.0.2 (59aa8e5): Sheet CSV wired into config.js
- Sheet: "Trendama — بک‌آفیس (موقت)", ID 1GS4OcsDdo6k7YQSVIyKafgiPQDGyCVhE3l8Qmt6MG0Y, in Clara/Projects/Trendama
  - Tabs: Candidates (header + 7 seeded rows, verified by read-back) and Decisions (header only)
  - Shared anyone-with-link VIEWER (not editable, not public-searchable)
  - Anonymous CSV read verified: https://docs.google.com/spreadsheets/d/1GS4OcsDdo6k7YQSVIyKafgiPQDGyCVhE3l8Qmt6MG0Y/gviz/tq?tqx=out:csv&sheet=Candidates (HTTP 200, 7 rows)
- Panel: 13 group chips with live counts from https://amazon-central-ten.vercel.app/api/amazon-data?site=trendama (fallback counts verified: total 52, occasions 3); candidate grid reads Sheet CSV first, falls back to bundled candidates.json; per-card approve-into-group (default = selected top group, changeable), reject, optional reason; decisions in localStorage + copy-JSON / download-CSV export; honest local-mode note.
- Apps Script bridge: code ready in repo at apps-script/Code.gs (doGet Candidates as JSON; doPost appends to Decisions). NOT deployed — no Apps Script API in the Google CLI and no token extraction allowed.

## NOT done — Vercel deploy blocked (needs parent/browser)
- `vercel call-tool create_git_project` (repo hoomaniraji/trendama-admin, teamId team_u4UDS2zSrOh0BAmHSlK6IuI9) → 403 forbidden, team scope (same as AGENTS.md lesson; list_teams returns 0 teams). MCP connection is identity-only.
- No CLI fallback: /opt/hatch/bin/vercel is only the MCP wrapper; no standalone Vercel CLI credentials exist here, and extracted tokens are forbidden.
- Remaining step (parent agent, cloud browser): Vercel dashboard → Add New → Project → Import Git Repository → hoomaniraji/trendama-admin → team ahmadreza-irajizadehs-projects → Deploy. Static site, no build command, no env vars. After import, pushes to main auto-deploy. May need Hooman's Google sign-in confirmation on his phone.
- After deploy: verify the panel loads, the 7 candidates render from the Sheet CSV, and the group counts show live numbers; then hand Hooman the URL.

## Still open after deploy (not this build)
- Apps Script web-app deploy: DONE 3 Dec 22:14 EST (see v1.0.4/v1.0.5 section above).
- No login on the panel in v1 (unlisted URL); password gate is a later option if Hooman wants it.
- trendama repo, amazon-central repo, and trendama.com were NOT touched.

## v1.0.4 / v1.0.5 — Apps Script bridge deployed (3 Dec 2026, 22:14 EST)

- Hooman signed in himself in the cloud browser as hoomaniraji@gmail.com (takeover; no saved password used — the saved Google password belongs to the Tisfoon account and is wrong for the personal account).
- Apps Script project created bound to the sheet (project 1yak1rJGlcAKcfG32tKmMzc6Ndpb2N_Oz-UbHVEFUUpc0YxkH09psD5k2); Code.gs pasted exactly; deployed as Web app Version 1, Execute as Me, Anyone.
- /exec URL: https://script.google.com/macros/s/AKfycbwxH__l5IW5G31e6Q7DWqyOLHRCCKhaYKdo8XFyLCWDGtT84qH_LM1p2uTDz8gQdmb-bA/exec — verified returning {"ok":true,"candidates":[...]} with all 7 candidates, status pending.
- v1.0.4 (ce13dfa): APPS_SCRIPT_URL wired into config.js — decisions now POST to the Decisions tab (app.js shows "همگام شد ✓" on success) as well as localStorage.
- v1.0.5 (45cc3b7): footer version bump to match. Live-verified: trendama-admin.vercel.app serves v1.0.5 and config.js carries the /exec URL.
- Render check 3 Dec 22:09 (cloud Env 2): panel loads, 7 cards, Pikachu video thumbnail present (3rd card), chips filter both ways, no errors — no defect found on the cloud side. Hooman still reports "هنوز خراب است" — cause unidentified; stale phone cache suspected (advised one refresh); asked him what exactly he sees.

## v1.0.6 — videos added + total fixed (3 Dec 2026, ~22:30 EST)

- Hooman's report "ویدیو نداریم" was right: only 1 of 7 cards (Pikachu) had a video — the other 6 have no official YouTube video at all (verified in the Christmas rounds 1–2).
- Added 2 video-verified round-2 candidates as new rows in the sheet's Candidates tab (A9:I10, verified by read-back): Elf on the Shelf Elf Door Kit (B0CCQD5X5D, video gM3q9soTnek, under-10) and Melissa & Doug Countdown to Christmas Wooden Advent Calendar (B00EXYG7FG, video PbqkuhQP--0; .ca price still unchecked). Existing rows untouched. /exec now returns 9 candidates, 2 with videoId in the sheet; Pikachu's video still comes from the bundled enrichment, so the panel shows 3 videos total.
- Counts bug found from his screenshot: the strip showed "مجموع 55" + "(counts offline)". The 55 was NOT stale data — renderCounts summed all groups including occasions, but the 3 occasion picks are also counted in their own category, so they were double-counted. Fix (app.js): occasions excluded from the total → 52 real picks. The "(counts offline)" label means the live fetch to amazon-central failed from his phone that moment (cold-start/connection); fallback per-group values were already correct.
- v1.0.6 (8a82af3): total fix + footer version. Live-verified: panel serves v1.0.6, /exec returns 9 candidates.

## 4 Dec 2026 — backoffice is video-only now (data change, no code version)

- Hooman's rule (4 Dec 2026): «من در بک‌آفیس نباید محصولی ببینم که ویدیو نداشته باشه» — the backoffice must NEVER show a product without a video.
- The 6 video-less candidates (Bluey Heeler House, Play-Doh Super Sizzlin' Kitchen, NeeDoh Collection, LEGO Creator 3-in-1 Turtle, Classic wooden toy train set, Ski mugs) were moved out of the Candidates tab into a new «بدون ویدیو» tab in the same sheet (keeps the verification record). Candidates now holds only 3 rows, all with verified official videos + ASINs: Pikachu Puppetronic (B0G2296B3J, FjNkREr5-yU — videoId + ASIN now written in the sheet, no longer only via the bundled enrichment), Elf Door Kit (B0CCQD5X5D, gM3q9soTnek), Melissa & Doug Advent (B00EXYG7FG, PbqkuhQP--0).
- /exec verified returning exactly 3 candidates, all with videoId. No code change, no version bump, no deploy needed — the panel reads the sheet.
- Rule recorded in the refresh skill (method step 7) + MEMORY.md: new candidates go to Candidates ONLY with a verified official video; video-less products go to «بدون ویدیو».

## v1.0.7 — suggested group auto-fills + chip counts + live-count retry (4 Dec 2026, ~06:35 EST)

- Hooman's request (4 Dec 2026): «در پنل ادمین محصولات گروه پیشنهادیت باید در گروه مقصد به صورت اتوماتیک بیاد — اگر خواستیم عوضش می‌کنیم ولی معمولا پیشنهاداتت درسته».
- Root cause found: the approve dropdown already tried to pre-select the suggested group, but it compared the Sheet value ("Kitchen", "Gadgets", "Self-care") against lowercase GROUPS keys ("kitchen", "tech", "beauty") — never equal, so the browser fell back to the first option (Occasions). The same mismatch broke chip filtering for capitalised suggested groups.
- Fix (app.js): `normGroupKey()` normalizes any Sheet value to a GROUPS key (lowercase + Gadgets→tech, Self-care→beauty, Toys & Games→toys, Tools & DIY→tools). Used in `effectiveGroup()`, the dropdown pre-selection, and the "گروه پیشنهادی" display. The destination now defaults to the suggested group; Hooman changes it only when he wants to.
- Chip candidate counts (planned v1.0.7, 3 Dec): each chip now shows its candidate count (e.g. "Toys (5)", "همه (30)"), counted via `effectiveGroup()`; `renderChips()` is called inside `renderCards()` so counts stay fresh after load and after decisions.
- Live-count retry (planned v1.0.7, 3 Dec): `fetchLiveCounts()` retries once after 4s before falling back to the offline counts — the "(counts offline)" label means the live fetch failed from his phone at that moment (cold-start/connection); the fallback numbers are correct.
- v1.0.7 (fcab7cf): app.js + index.html footer. Tag v1.0.7 pushed. Live-verified: trendama-admin.vercel.app serves v1.0.7, deployed app.js contains normGroupKey + the 4s retry.
- Note: the earlier 'toys'→'Toys' sheet edit (4 Dec morning) is now harmless — the normalizer accepts both casings.

## 4 Dec 2026 — candidate pool scaled to 30 (data change, no code version)

- Hooman: «با این روش باید هزاران محصول بتونی پیدا کنی» — the candidate subagent scaled up: Candidates now holds 30 verified video candidates (verified via /exec — ALL have videoId). Groups: Toys 5, Kitchen 8, Outdoor 5, Pets 3, Fitness 2, Tools 2, Gadgets 2, Baby 1, Self-care 1, Fashion 1.
- Only 11 have a verified .ca price band; 19 have an empty band (need Hooman's phone .ca price check before publishing). Notable: Fitbit Charge 6, Magna-Tiles, Leatherman Wave+, Ember Mug 2, Garmin Forerunner 55, SodaStream Terra, Nespresso Essenza Mini, KONG, YETI, Hydro Flask.
- Video check remains the main filter — most checked products fail it (brand films don't count; only exact-product videos on the brand's own channel).
