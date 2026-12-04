/* Trendama Backoffice v1 — review UI only. No auto-learning, no auto-publish.
   Decisions live in localStorage; if APPS_SCRIPT_URL is set they are also
   POSTed to the Apps Script bridge. Nothing is faked: local mode says so. */
(function () {
  "use strict";

  var GROUPS = [
    { key: "occasions", label: "Occasions" },
    { key: "tech", label: "Gadgets" },
    { key: "home", label: "Home" },
    { key: "kitchen", label: "Kitchen" },
    { key: "tools", label: "Tools & DIY" },
    { key: "fitness", label: "Fitness" },
    { key: "beauty", label: "Self-care" },
    { key: "outdoor", label: "Outdoor" },
    { key: "pets", label: "Pets" },
    { key: "jewelry", label: "Jewelry" },
    { key: "fashion", label: "Fashion" },
    { key: "toys", label: "Toys & Games" },
    { key: "baby", label: "Baby" }
  ];

  var GROUP_LABEL = {};
  GROUPS.forEach(function (g) { GROUP_LABEL[g.key] = g.label; });

  // Sheet values arrive in many shapes ("Kitchen", "Gadgets", "Self-care",
  // "toys") but chips, filters and decisions all use GROUPS keys. Normalize
  // so the suggested group always matches a key — otherwise the approve
  // dropdown falls back to the first option (Occasions) and chip filtering
  // misses the candidate entirely.
  function normGroupKey(v) {
    var s = String(v == null ? "" : v).trim().toLowerCase();
    if (s === "gadgets" || s === "tech") return "tech";
    if (s === "self-care" || s === "selfcare" || s === "beauty") return "beauty";
    if (s === "toys & games" || s === "toys") return "toys";
    if (s === "tools & diy" || s === "tools") return "tools";
    if (s === "occasions") return "occasions";
    var known = ["home", "kitchen", "fitness", "outdoor", "pets", "jewelry", "fashion", "baby"];
    return known.indexOf(s) !== -1 ? s : "";
  }

  // Fallback live counts (bundled, used only when the live fetch fails).
  // Verified against the live service 2026-12-03. Per-group values are
  // correct; note the 3 occasion picks are also counted in their own
  // category, so the displayed total excludes occasions (= 52 real picks).
  var FALLBACK_COUNTS = {
    occasions: 3, tech: 1, home: 2, kitchen: 3, tools: 4, fitness: 9,
    beauty: 9, outdoor: 4, pets: 5, jewelry: 3, fashion: 1, toys: 5, baby: 6
  };
  var LIVE_URL = "https://amazon-central-ten.vercel.app/api/amazon-data?site=trendama";

  var config = (window.BACKOFFICE_CONFIG || {});
  var SHEET_CSV_URL = (config.SHEET_CSV_URL || "").trim();
  var APPS_SCRIPT_URL = (config.APPS_SCRIPT_URL || "").trim();

  var selectedGroup = "all"; // "all" = show every candidate; a chip filters the list
  var candidates = [];
  var decisions = {}; // key = index in candidates array -> {decision, group, reason, date, sync}
  var enrichment = {}; // title -> verified asin/videoId/priceBand from bundled candidates.json
  var DECISION_KEY = "trendama-backoffice-decisions-v1";

  var chipsEl = document.getElementById("groupChips");
  var countsEl = document.getElementById("liveCounts");
  var gridEl = document.getElementById("candidateGrid");
  var sourceLineEl = document.getElementById("sourceLine");
  var filterLineEl = document.getElementById("filterLine");
  var syncNoteEl = document.getElementById("syncNote");
  var exportBoxEl = document.getElementById("exportBox");
  var exportStatusEl = document.getElementById("exportStatus");

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function loadDecisions() {
    try {
      var raw = localStorage.getItem(DECISION_KEY);
      if (raw) decisions = JSON.parse(raw) || {};
    } catch (e) { decisions = {}; }
  }
  function saveDecisions() {
    try { localStorage.setItem(DECISION_KEY, JSON.stringify(decisions)); } catch (e) {}
    renderExport();
  }

  /* ---------- group chips ---------- */
  function renderChips() {
    chipsEl.innerHTML = "";
    var candCounts = {};
    GROUPS.forEach(function (g) { candCounts[g.key] = 0; });
    candidates.forEach(function (c, idx) {
      var k = effectiveGroup(c, idx);
      if (candCounts.hasOwnProperty(k)) candCounts[k] += 1;
    });
    var all = document.createElement("button");
    all.type = "button";
    all.className = "chip";
    all.textContent = "همه (" + candidates.length + ")";
    all.setAttribute("aria-pressed", selectedGroup === "all" ? "true" : "false");
    all.addEventListener("click", function () {
      selectedGroup = "all";
      renderChips();
      renderCards();
    });
    chipsEl.appendChild(all);
    GROUPS.forEach(function (g) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.textContent = g.label + " (" + (candCounts[g.key] || 0) + ")";
      b.setAttribute("aria-pressed", g.key === selectedGroup ? "true" : "false");
      b.addEventListener("click", function () {
        selectedGroup = g.key;
        renderChips();
        renderCards();
      });
      chipsEl.appendChild(b);
    });
  }

  // A candidate belongs to the group he approved it into, else its suggested group.
  function effectiveGroup(c, idx) {
    var d = decisions[idx];
    if (d && d.group) return d.group;
    return normGroupKey(c.suggestedGroup);
  }

  /* ---------- live counts ---------- */
  function renderCounts(counts, offline) {
    var total = 0;
    var parts = GROUPS.map(function (g) {
      var n = counts[g.key] || 0;
      // Occasion picks are also counted in their own category, so they
      // must not be added to the total again (total = 52 real picks).
      if (g.key !== "occasions") total += n;
      return esc(g.label) + " <b>" + n + "</b>";
    });
    countsEl.innerHTML = "تعداد زنده در سایت: " + parts.join(" · ") +
      " — مجموع <b>" + total + "</b>" +
      (offline ? ' <span class="offline">(counts offline — تعدادها آفلاین)</span>' : "");
  }
  function fetchLiveCounts() {
    var tried = 0;
    function attempt() {
      fetch(LIVE_URL)
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (data) {
          var products = (data && data.products) || [];
          var counts = {};
          GROUPS.forEach(function (g) { counts[g.key] = 0; });
          products.forEach(function (p) {
            if (p.event) counts.occasions += 1;
            var cat = String(p.category || "").toLowerCase();
            if (cat === "tech") counts.tech += 1;
            else if (cat === "beauty") counts.beauty += 1;
            else if (counts.hasOwnProperty(cat)) counts[cat] += 1;
          });
          renderCounts(counts, false);
        })
        .catch(function () {
          tried += 1;
          if (tried === 1) { setTimeout(attempt, 4000); return; }
          renderCounts(FALLBACK_COUNTS, true);
        });
    }
    attempt();
  }

  /* ---------- candidates: Sheet CSV first, bundled JSON fallback ---------- */
  function parseCsv(text) {
    var rows = [], row = [], cur = "", inQ = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (inQ) {
        if (c === '"') {
          if (text[i + 1] === '"') { cur += '"'; i++; } else { inQ = false; }
        } else { cur += c; }
      } else if (c === '"') { inQ = true; }
      else if (c === ",") { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        row.push(cur); cur = "";
        if (row.length > 1 || row[0] !== "") rows.push(row);
        row = [];
      } else { cur += c; }
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return h.trim(); });
    return rows.slice(1).filter(function (r) { return r.some(function (v) { return String(v).trim() !== ""; }); })
      .map(function (r) {
        var o = {};
        head.forEach(function (h, j) { o[h] = (r[j] || "").trim(); });
        return {
          title: o.title || "", description: o.description || "",
          source: o.source || "", trendEvidence: o.trendEvidence || "",
          suggestedGroup: o.suggestedGroup || "", priceBand: o.priceBand || "",
          asin: o.asin || "", videoId: o.videoId || "", status: o.status || "pending"
        };
      });
  }

  /* The Sheet is the input and is never written by the panel. Verified facts
     (official videoId, ASIN, price band) live in the bundled candidates.json;
     empty Sheet cells are filled from it, matched by title. */
  function normTitle(t) { return String(t || "").trim().toLowerCase(); }
  function loadEnrichment() {
    return fetch("candidates.json")
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        enrichment = {};
        (Array.isArray(data) ? data : []).forEach(function (c) {
          if (c && c.title) enrichment[normTitle(c.title)] = c;
        });
        return data;
      })
      .catch(function () { enrichment = {}; return []; });
  }
  function applyEnrichment() {
    var filled = 0;
    candidates.forEach(function (c) {
      var e = enrichment[normTitle(c.title)];
      if (!e) return;
      ["asin", "videoId", "priceBand"].forEach(function (k) {
        if (!c[k] && e[k]) { c[k] = e[k]; filled += 1; }
      });
    });
    return filled;
  }

  function loadCandidates() {
    if (SHEET_CSV_URL) {
      return fetch(SHEET_CSV_URL)
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
        .then(function (text) {
          var parsed = parseCsv(text);
          if (!parsed.length) throw new Error("empty CSV");
          candidates = parsed;
          return loadEnrichment().then(function () {
            var filled = applyEnrichment();
            sourceLineEl.textContent = "منبع نامزدها: Google Sheet (CSV) — " + candidates.length + " نامزد." +
              (filled ? " " + filled + " خانهٔ خالی با داده‌های تأییدشده تکمیل شد." : "");
          });
        })
        .catch(function () { return loadBundled("CSV در دسترس نبود؛ از فایل همراه استفاده شد."); });
    }
    return loadBundled("");
  }
  function loadBundled(note) {
    return fetch("candidates.json")
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (data) {
        candidates = Array.isArray(data) ? data : [];
        sourceLineEl.textContent = "منبع نامزدها: candidates.json همراه پنل — " + candidates.length + " نامزد." + (note ? " " + note : "");
      })
      .catch(function () {
        candidates = [];
        sourceLineEl.textContent = "نامزدها بارگذاری نشدند. اتصال را بررسی کنید.";
      });
  }

  /* ---------- candidate cards ---------- */
  function videoBlock(c) {
    if (c.videoId) {
      var thumb = "https://i.ytimg.com/vi/" + encodeURIComponent(c.videoId) + "/hqdefault.jpg";
      return '<div class="video">' +
        '<img src="' + esc(thumb) + '" alt="Video thumbnail" loading="lazy">' +
        '<button type="button" class="play" aria-label="Play video"><span>▶</span></button>' +
        '</div>';
    }
    return '<div class="video-placeholder">ویدیو هنوز ثبت نشده</div>';
  }

  function renderCards() {
    renderChips(); // keep chip candidate counts fresh after load/decisions
    gridEl.innerHTML = "";
    if (!candidates.length) {
      filterLineEl.textContent = "";
      gridEl.innerHTML = '<p class="status-line">نامزدی برای نمایش نیست.</p>';
      return;
    }
    var visible = [];
    candidates.forEach(function (c, idx) {
      if (selectedGroup === "all" || effectiveGroup(c, idx) === selectedGroup) visible.push(idx);
    });
    var filterLabel = selectedGroup === "all" ? "همه" : (GROUP_LABEL[selectedGroup] || selectedGroup);
    filterLineEl.textContent = "نمایش: " + filterLabel + " — " + visible.length + " از " + candidates.length + " نامزد.";
    if (!visible.length) {
      var empty = document.createElement("div");
      empty.innerHTML = '<p class="status-line">برای این گروه نامزدی نیست.</p>';
      var back = document.createElement("button");
      back.type = "button";
      back.className = "btn btn-secondary";
      back.textContent = "نمایش همهٔ نامزدها";
      back.addEventListener("click", function () {
        selectedGroup = "all";
        renderChips();
        renderCards();
      });
      empty.appendChild(back);
      gridEl.appendChild(empty);
      renderExport();
      return;
    }
    visible.forEach(function (idx) {
      var c = candidates[idx];
      var card = document.createElement("article");
      card.className = "card";
      var d = decisions[idx];

      var groupOptions = GROUPS.map(function (g) {
        // Destination defaults to the suggested group automatically; Hooman
        // changes it only when he wants a different group.
        var sel = (d ? d.group : (normGroupKey(c.suggestedGroup) || selectedGroup)) === g.key ? " selected" : "";
        return '<option value="' + esc(g.key) + '"' + sel + '>' + esc(g.label) + '</option>';
      }).join("");

      card.innerHTML =
        '<h3>' + esc(c.title || "بدون عنوان") + '</h3>' +
        '<p class="desc">' + esc(c.description || "") + '</p>' +
        videoBlock(c) +
        '<dl>' +
        '<div><dt>شواهد ترند:</dt><dd>' + esc(c.trendEvidence || "—") + '</dd></div>' +
        '<div><dt>منبع:</dt><dd>' + esc(c.source || "—") + '</dd></div>' +
        '<div><dt>قیمت:</dt><dd>' + (c.priceBand ? esc(c.priceBand) + ' <span class="badge-guide">راهنما</span>' : "نامشخص") + '</dd></div>' +
        '<div><dt>ASIN:</dt><dd dir="ltr">' + esc(c.asin || "—") + '</dd></div>' +
        '<div><dt>گروه پیشنهادی:</dt><dd>' + esc(GROUP_LABEL[normGroupKey(c.suggestedGroup)] || c.suggestedGroup || "—") + '</dd></div>' +
        '</dl>' +
        '<div class="actions">' +
          '<div class="row"><label>گروه مقصد:</label><select class="group-select">' + groupOptions + '</select></div>' +
          '<div class="row"><input type="text" class="reason-input" placeholder="چرا؟ (اختیاری)" value="' + esc(d ? d.reason || "" : "") + '"></div>' +
          '<div class="row">' +
            '<button type="button" class="btn btn-approve">تایید برای گروه</button>' +
            '<button type="button" class="btn btn-reject">رد</button>' +
          '</div>' +
          '<p class="sync-status"></p>' +
        '</div>';

      if (d) {
        card.classList.add(d.decision === "approved" ? "decided-approved" : "decided-rejected");
        var badge = document.createElement("div");
        badge.className = "decision " + d.decision;
        badge.textContent = (d.decision === "approved" ? "✓ تایید شده برای " : "✕ رد شده") +
          (d.decision === "approved" ? (GROUP_LABEL[d.group] || d.group) : "") +
          (d.reason ? " — " + d.reason : "") + " (" + d.date + ")";
        card.insertBefore(badge, card.querySelector(".actions"));
      }

      var playBtn = card.querySelector(".play");
      if (playBtn) {
        playBtn.addEventListener("click", function () {
          var v = card.querySelector(".video");
          v.innerHTML = '<iframe src="https://www.youtube.com/embed/' + encodeURIComponent(c.videoId) +
            '?autoplay=1&rel=0" title="Official video" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>';
        });
      }

      var groupSel = card.querySelector(".group-select");
      var reasonInput = card.querySelector(".reason-input");
      var syncEl = card.querySelector(".sync-status");

      function setSync(msg, cls) {
        syncEl.innerHTML = msg ? '<span class="' + cls + '">' + esc(msg) + '</span>' : "";
      }
      if (d && d.sync) setSync(d.sync === "ok" ? "همگام شد ✓" : "همگام‌سازی ناموفق — فقط روی دستگاه ذخیره شد", d.sync === "ok" ? "ok" : "fail");

      function decide(decision) {
        var entry = {
          date: new Date().toISOString().slice(0, 10),
          asin: c.asin || "",
          title: c.title || "",
          group: groupSel.value,
          decision: decision,
          reason: reasonInput.value.trim()
        };
        decisions[idx] = entry;
        saveDecisions();
        if (!APPS_SCRIPT_URL) {
          entry.sync = "local";
          decisions[idx] = entry;
          saveDecisions();
          renderCards();
          return;
        }
        setSync("در حال ارسال…", "");
        fetch(APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(entry)
        })
          .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json().catch(function () { return {}; }); })
          .then(function (res) {
            entry.sync = (res && res.ok === false) ? "fail" : "ok";
            decisions[idx] = entry;
            saveDecisions();
            setSync(entry.sync === "ok" ? "همگام شد ✓" : "همگام‌سازی ناموفق — فقط روی دستگاه ذخیره شد", entry.sync === "ok" ? "ok" : "fail");
            renderCards();
          })
          .catch(function () {
            entry.sync = "fail";
            decisions[idx] = entry;
            saveDecisions();
            setSync("همگام‌سازی ناموفق — فقط روی دستگاه ذخیره شد", "fail");
            renderCards();
          });
      }

      card.querySelector(".btn-approve").addEventListener("click", function () { decide("approved"); });
      card.querySelector(".btn-reject").addEventListener("click", function () { decide("rejected"); });

      gridEl.appendChild(card);
    });
    renderExport();
  }

  /* ---------- export ---------- */
  function decisionRows() {
    return Object.keys(decisions).sort(function (a, b) { return a - b; }).map(function (idx) {
      var c = candidates[Number(idx)] || {};
      var d = decisions[idx];
      return {
        date: d.date, asin: d.asin || c.asin || "", title: d.title || c.title || "",
        group: d.group, decision: d.decision, reason: d.reason || ""
      };
    });
  }
  function renderExport() {
    var rows = decisionRows();
    exportBoxEl.value = rows.length ? JSON.stringify(rows, null, 2) : "";
    exportStatusEl.textContent = rows.length ? rows.length + " تصمیم ثبت شده." : "هنوز تصمیمی ثبت نشده است.";
  }
  function csvEscape(v) {
    v = String(v == null ? "" : v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  document.getElementById("copyBtn").addEventListener("click", function () {
    var rows = decisionRows();
    var text = JSON.stringify(rows, null, 2);
    function done() { exportStatusEl.textContent = "تصمیم‌ها کپی شد (" + rows.length + " مورد)."; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () {
        exportBoxEl.select(); document.execCommand("copy"); done();
      });
    } else { exportBoxEl.select(); document.execCommand("copy"); done(); }
  });
  document.getElementById("csvBtn").addEventListener("click", function () {
    var rows = decisionRows();
    var head = ["date", "asin", "title", "group", "decision", "reason"];
    var csv = head.join(",") + "\n" + rows.map(function (r) {
      return head.map(function (h) { return csvEscape(r[h]); }).join(",");
    }).join("\n");
    var blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "trendama-decisions.csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    exportStatusEl.textContent = "فایل CSV دانلود شد (" + rows.length + " مورد).";
  });

  /* ---------- init ---------- */
  if (APPS_SCRIPT_URL) {
    syncNoteEl.textContent = "پل Apps Script متصل است؛ هر تصمیم هم روی همین دستگاه ذخیره می‌شود و هم به Google Sheet ارسال می‌شود. در صورت خطا، وضعیت همگام‌سازی روی همان کارت نمایش داده می‌شود.";
  }
  loadDecisions();
  renderChips();
  fetchLiveCounts();
  loadCandidates().then(renderCards);
})();
