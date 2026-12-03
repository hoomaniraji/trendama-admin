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
- Apps Script web-app deploy (one-time, browser): open the sheet → Extensions → Apps Script → paste apps-script/Code.gs → Deploy as web app (Execute as me, Anyone) → paste URL into config.js APPS_SCRIPT_URL → push + tag. Until then decisions live on Hooman's device + export only — the panel says so.
- No login on the panel in v1 (unlisted URL); password gate is a later option if Hooman wants it.
- trendama repo, amazon-central repo, and trendama.com were NOT touched.
