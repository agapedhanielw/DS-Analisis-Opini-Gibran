/* ==========================================================================
   MODUL: LAPISAN DESAIN EDITORIAL, SPOTLIGHT, JUDUL TEMUAN & RINGKASAN CERITA
   Tidak mengubah backend, endpoint, ID elemen lama, ataupun fungsi app.js.
   ========================================================================== */
(function initEditorialLayer() {
  const SHARED = window.__DS_APP__;
  if (!SHARED) return;

  let manualReduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let storySlides = [];
  let storyIdx = 0;

  /* ========================================================================
     1. PENGATURAN "KURANGI ANIMASI" (IN-MEMORY ONLY, TANPA STORAGE)
     ======================================================================== */
  function setReduceMotion(flag) {
    manualReduceMotion = Boolean(flag);
    document.documentElement.setAttribute("data-reduce-motion", manualReduceMotion ? "true" : "false");
    document.querySelectorAll("[data-reduce-motion-toggle]").forEach((el) => {
      if (el.type === "checkbox") el.checked = manualReduceMotion;
    });
  }

  function injectReduceMotionControls() {
    const pop = document.getElementById("thresholdPopover");
    if (pop && !document.getElementById("edReduceMotionRow")) {
      const row = document.createElement("div");
      row.id = "edReduceMotionRow";
      row.className = "ed-motion-row";
      row.innerHTML = `
        <label class="toggle-switch" for="chkReduceMotion" style="width:100%;justify-content:space-between;">
          <span class="toggle-text">Kurangi animasi</span>
          <input type="checkbox" id="chkReduceMotion" data-reduce-motion-toggle="1" ${manualReduceMotion ? "checked" : ""} />
          <span class="toggle-track" aria-hidden="true"></span>
        </label>`;
      pop.appendChild(row);
    }

    const mobileActions = document.querySelector("#mobileMoreSheet .mobile-sheet-body");
    if (mobileActions && !document.getElementById("edReduceMotionMobile")) {
      const row = document.createElement("div");
      row.id = "edReduceMotionMobile";
      row.className = "ed-motion-row";
      row.innerHTML = `
        <label class="toggle-switch" for="chkReduceMotionMob" style="width:100%;justify-content:space-between;">
          <span class="toggle-text">Kurangi animasi</span>
          <input type="checkbox" id="chkReduceMotionMob" data-reduce-motion-toggle="1" ${manualReduceMotion ? "checked" : ""} />
          <span class="toggle-track" aria-hidden="true"></span>
        </label>`;
      mobileActions.appendChild(row);
    }

    document.querySelectorAll("[data-reduce-motion-toggle]").forEach((chk) => {
      chk.addEventListener("change", (e) => {
        setReduceMotion(e.target.checked);
        SHARED.showToast(e.target.checked ? "Animasi dikurangi." : "Animasi standar diaktifkan.", "info", null, 1800);
      });
    });
  }

  /* ========================================================================
     2. SPOTLIGHT KURSOR (HANYA PERANGKAT HOVER, JEDA SAAT TAB TERSEMBUNYI)
     ======================================================================== */
  const hasHover = window.matchMedia("(hover: hover)").matches;
  if (hasHover) {
    let spotQueued = false;
    let lastX = 0, lastY = 0;
    window.addEventListener("pointermove", (e) => {
      if (manualReduceMotion || document.hidden) return;
      lastX = e.clientX;
      lastY = e.clientY;
      if (spotQueued) return;
      spotQueued = true;
      requestAnimationFrame(() => {
        spotQueued = false;
        document.documentElement.style.setProperty("--mx", `${lastX}px`);
        document.documentElement.style.setProperty("--my", `${lastY}px`);
      });
    }, { passive: true });
  }

  /* ========================================================================
     3. SUMBER & METODE DI BAWAH TIAP CHART (GAYA OWID / REUTERS GRAPHICS)
     ======================================================================== */
  function attachChartSources() {
    const map = [
      { id: "chartBatchSentPie", text: "Sumber: Korpus komentar sesi aktif • Metode: TF-IDF + model Jalur B terpilih" },
      { id: "chartAccScatter",   text: "Sumber: Akun multi-komentar sesi aktif • Metode: Isolation Forest (8 fitur perilaku)" },
      { id: "chartAccPie",       text: "Sumber: Seluruh akun unik (Platform + Username) • Akun 1 komentar tidak diklasifikasi bot" },
      { id: "chartHybridFlow",   text: "Sumber: Integrasi Jalur A × Jalur B • Alur penyaringan akun terindikasi bot" },
      { id: "chartHybridTrend",  text: "Sumber: Distribusi tanggal komentar • Garis putus-putus menandai sampel kecil (n < 10)" },
      { id: "chartCmpMacroAcc",  text: "Sumber: Evaluasi data uji split 80/20 (notebook AM552 FTI UKSW)" },
      { id: "chartCmpPerClass",  text: "Sumber: Laporan klasifikasi per kelas pada data uji (notebook AM552 FTI UKSW)" },
      { id: "chartCmpBatchDist", text: "Sumber: Inferensi paralel 3 model pada dataset batch yang sama" },
      { id: "chartCmpRobustDot", text: "Sumber: Pergeseran proporsi Negatif sebelum vs sesudah penyaringan bot di 3 model" },
    ];
    map.forEach(({ id, text }) => {
      const el = document.getElementById(id);
      const wrap = el?.closest(".chart-wrapper");
      if (!wrap || wrap.querySelector(".ed-chart-source")) return;
      const cap = document.createElement("div");
      cap.className = "ed-chart-source";
      cap.innerHTML = `<span>${SHARED.escapeHtml(text)}</span>`;
      wrap.appendChild(cap);
    });
  }

  /* ========================================================================
     4. MODE "RINGKASAN HASIL" BERGAYA CERITA (SPOTIFY WRAPPED — 4 LAYAR)
     Dibangun 100% dari angka nyata di Tab 3 (#hybridMetricsRow & #tblHybridShift)
     ======================================================================== */
  function buildStoryOverlayDom() {
    if (document.getElementById("edStoryOverlay")) return;
    const el = document.createElement("div");
    el.id = "edStoryOverlay";
    el.className = "story-overlay hidden";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-label", "Ringkasan Hasil Bergaya Cerita");
    el.innerHTML = `
      <div class="story-top">
        <div class="story-bars" id="edStoryBars"></div>
        <div class="story-head-row">
          <span class="mono muted-sm" id="edStoryCounter">1 / 4</span>
          <button type="button" id="btnCloseStory" class="btn-outline btn-sm">Lewati (Esc)</button>
        </div>
      </div>
      <div class="story-stage" id="edStoryStage" aria-live="polite"></div>
      <div class="story-foot">
        <button type="button" id="btnStoryPrev" class="btn-outline">← Sebelumnya</button>
        <button type="button" id="btnStoryNext" class="btn-primary">Lanjut →</button>
      </div>`;
    document.body.appendChild(el);

    document.getElementById("btnCloseStory").addEventListener("click", closeStory);
    document.getElementById("btnStoryPrev").addEventListener("click", () => renderStorySlide(storyIdx - 1));
    document.getElementById("btnStoryNext").addEventListener("click", () => {
      if (storyIdx < storySlides.length - 1) renderStorySlide(storyIdx + 1);
      else closeStory();
    });
    document.addEventListener("keydown", (e) => {
      const ov = document.getElementById("edStoryOverlay");
      if (!ov || ov.classList.contains("hidden")) return;
      if (e.key === "Escape") closeStory();
      else if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); if (storyIdx < storySlides.length - 1) renderStorySlide(storyIdx + 1); else closeStory(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); renderStorySlide(storyIdx - 1); }
    });
  }

  function extractHybridNumbersFromDom() {
    const metricVals = [...document.querySelectorAll("#hybridMetricsRow .metric-value")].map((n) => n.textContent.trim());
    const metricHeads = [...document.querySelectorAll("#hybridMetricsRow .metric-head span")].map((n) => n.textContent.trim());
    const rows = [...document.querySelectorAll("#tblHybridShift tbody tr")].map((tr) => {
      const tds = [...tr.querySelectorAll("td")].map((td) => td.textContent.trim());
      return { kelas: tds[0], sebJml: tds[1], sebPct: tds[2], sesJml: tds[3], sesPct: tds[4], delta: tds[5] };
    });
    if (metricVals.length < 3 || rows.length < 3) return null;
    const negRow = rows.find((r) => /Negatif/i.test(r.kelas)) || rows[2];
    const posRow = rows.find((r) => /Positif/i.test(r.kelas)) || rows[0];
    const insightText = document.getElementById("hybridInsightBanner")?.innerText.replace(/^Ringkasan Pergeseran Otomatis:\s*/i, "").trim() || "";
    return {
      totalAwal: metricVals[0],
      botRemoved: metricVals[1],
      botHead: metricHeads[1] || "Akun Bot Dikeluarkan",
      totalBersih: metricVals[2],
      negRow,
      posRow,
      insightText,
    };
  }

  function openStoryMode() {
    const info = extractHybridNumbersFromDom();
    if (!info) {
      SHARED.showToast("Jalankan Demo Integrasi atau analisis file di Tab 3 terlebih dahulu.", "info", null, 2600);
      return;
    }
    buildStoryOverlayDom();
    storySlides = [
      {
        kicker: "LANGKAH 1 • VOLUME KORPUS",
        num: info.totalAwal,
        title: "Total komentar yang masuk ke pipeline analisis",
        desc: "Seluruh komentar multi-platform dibersihkan dan dinormalisasi sebelum dipetakan perilaku akun pengirimnya.",
      },
      {
        kicker: "LANGKAH 2 • PENYARINGAN JALUR A",
        num: info.botRemoved,
        title: `${info.botHead}`,
        desc: `Komentar dari akun terindikasi anomali dikeluarkan dari agregasi opini publik, menyisakan ${info.totalBersih} komentar organik untuk dihitung ulang.`,
      },
      {
        kicker: "LANGKAH 3 • PERGESERAN SENTIMEN NEGATIF",
        num: info.negRow.delta,
        title: `Proporsi Negatif bergerak dari ${info.negRow.sebPct} menjadi ${info.negRow.sesPct}`,
        desc: `Sementara itu, proporsi sentimen Positif bergerak dari ${info.posRow.sebPct} menjadi ${info.posRow.sesPct} (${info.posRow.delta}).`,
      },
      {
        kicker: "LANGKAH 4 • KESIMPULAN NETRAL",
        num: info.totalBersih,
        title: "Ringkasan opini publik bersih pasca-filter bot",
        desc: info.insightText || "Penyaringan akun terindikasi bot memberikan gambaran komposisi opini publik yang lebih transparan untuk audit lanjutan.",
      },
    ];
    document.getElementById("edStoryOverlay").classList.remove("hidden");
    SHARED.setBodyScrollLocked(true);
    renderStorySlide(0);
    document.getElementById("btnStoryNext").focus();
  }

  function renderStorySlide(idx) {
    if (idx < 0 || idx >= storySlides.length) return;
    storyIdx = idx;
    const s = storySlides[idx];
    document.getElementById("edStoryCounter").textContent = `${idx + 1} / ${storySlides.length}`;
    document.getElementById("edStoryBars").innerHTML = storySlides
      .map((_, i) => `<div class="story-bar-track ${i < idx ? "done" : i === idx ? "active" : ""}"><div class="story-bar-fill"></div></div>`)
      .join("");
    document.getElementById("edStoryStage").innerHTML = `
      <span class="story-slide-kicker">${SHARED.escapeHtml(s.kicker)}</span>
      <div class="story-giant-num">${SHARED.escapeHtml(s.num)}</div>
      <h2 class="story-slide-title">${SHARED.escapeHtml(s.title)}</h2>
      <p class="story-slide-desc">${SHARED.escapeHtml(s.desc)}</p>`;
    document.getElementById("btnStoryPrev").disabled = idx === 0;
    document.getElementById("btnStoryNext").textContent = idx === storySlides.length - 1 ? "Selesai ✓" : "Lanjut →";
  }

  function closeStory() {
    const ov = document.getElementById("edStoryOverlay");
    if (!ov || ov.classList.contains("hidden")) return;
    ov.classList.add("hidden");
    SHARED.setBodyScrollLocked(false);
  }

  // Sisipkan tombol "Mode Cerita" di toolbar Tab 3 & perbarui judul temuan otomatis saat hasil Tab 3 berubah
  function injectStoryTriggerAndFindingObserver() {
    const toolbar = document.querySelector("#hybridResultsArea .compare-toolbar");
    if (toolbar && !document.getElementById("btnOpenStoryMode")) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.id = "btnOpenStoryMode";
      btn.className = "btn-mini";
      btn.innerHTML = `<i data-lucide="sparkles"></i> Ringkasan Cerita`;
      btn.addEventListener("click", openStoryMode);
      toolbar.appendChild(btn);
      SHARED.refreshIcons();
    }

    const insightEl = document.getElementById("hybridInsightBanner");
    const tab3Heading = document.querySelector("#tab-hybrid .card h2");
    if (insightEl && tab3Heading) {
      tab3Heading.classList.add("ed-finding-title");
      const mo = new MutationObserver(() => {
        const info = extractHybridNumbersFromDom();
        if (info && info.negRow?.delta) {
          tab3Heading.textContent = `Penyaringan bot menggeser proporsi sentimen Negatif sebesar ${info.negRow.delta}`;
        }
      });
      mo.observe(insightEl, { childList: true, subtree: true });
    }
  }

  injectReduceMotionControls();
  attachChartSources();
  injectStoryTriggerAndFindingObserver();
})();

/* === THRESHOLD_UI_SYNC_PATCH === */
(function () {
  function syncThresholdLabelDOM(val) {
    var num = parseFloat(val);
    if (isNaN(num)) return;
    var pctText = (num * 100).toFixed(1).replace(".", ",") + "%";
    var byId = document.getElementById("gaugeThresholdLabel");
    if (byId) {
      byId.textContent = byId.textContent.replace(/BATAS\s+[0-9.,]+%/i, "BATAS " + pctText);
    }
    var candidates = document.querySelectorAll("span, div, p, small");
    for (var i = 0; i < candidates.length; i++) {
      var el = candidates[i];
      if (el.children.length === 0 && /BATAS\s+[0-9.,]+%/i.test(el.textContent || "")) {
        el.textContent = el.textContent.replace(/BATAS\s+[0-9.,]+%/i, "BATAS " + pctText);
      }
    }
  }
  document.addEventListener("input", function (e) {
    var t = e.target;
    if (t && t.type === "range" && (String(t.id || "").toLowerCase().includes("thresh") || String(t.id || "").toLowerCase().includes("ambang") || (parseFloat(t.max) <= 1 && parseFloat(t.min) >= 0))) {
      syncThresholdLabelDOM(t.value);
    }
  });
  document.addEventListener("click", function (e) {
    var btn = e.target && e.target.closest ? e.target.closest("button") : null;
    if (btn && /reset/i.test(btn.textContent || "")) {
      setTimeout(function () { syncThresholdLabelDOM(0.45); }, 20);
    }
  });
})();
