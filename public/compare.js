/* ==========================================================================
   MODUL 0: ADAPTER TIPIS & IDENTITAS 3 SLOT MODEL (TAB 4 — BANDINGKAN MODEL)
   Tidak mengubah model aktif (selectedModelName) ataupun state Tab 1–3.
   ========================================================================== */
(function initModelComparisonModule() {
  const SHARED = window.__DS_APP__;
  if (!SHARED) return;

  // Tambahkan glosarium evaluasi model ke glosarium global
  Object.assign(SHARED.GLOSSARY_TERMS, {
    "Accuracy": "Persentase prediksi benar dari seluruh komentar uji. Bisa tampak tinggi bila satu kelas sangat dominan.",
    "Precision": "Dari seluruh komentar yang diprediksi masuk suatu kelas, berapa persen yang benar-benar termasuk kelas tersebut.",
    "Recall": "Dari seluruh komentar asli pada suatu kelas, berapa persen yang berhasil ditangkap oleh model.",
    "Confusion Matrix": "Matriks silang antara label sebenarnya (baris) dan prediksi model (kolom) untuk melihat pola kesalahan antar-kelas.",
    "Kalibrasi": "Penyesuaian keluaran skor model menjadi probabilitas. Karena metode kalibrasi tiap algoritma berbeda, bandingkan label dan peringkat kelasnya.",
    "Cohen's kappa": "Ukuran tingkat kesepakatan antar-dua penilai/model yang sudah mengoreksi kemungkinan sepakat secara kebetulan (rentang -1 hingga +1).",
    "McNemar": "Uji statistik berpasangan pada data uji yang sama untuk memeriksa apakah perbedaan kesalahan dua model bermakna secara statistik (p < 0,05).",
  });

  // Identitas visual tetap untuk 3 slot perbandingan (berbeda dari warna sentimen)
  const SLOT_IDENTITY = [
    { idx: 0, initial: "A", shape: "●", shapeName: "Lingkaran", lightColor: "#D97706", darkColor: "#F59E0B", cls: "slot-0" },
    { idx: 1, initial: "B", shape: "■", shapeName: "Kotak",     lightColor: "#7C3AED", darkColor: "#A78BFA", cls: "slot-1" },
    { idx: 2, initial: "C", shape: "▲", shapeName: "Segitiga",  lightColor: "#0891B2", darkColor: "#22D3EE", cls: "slot-2" },
  ];

  // State khusus Tab 4 (in-memory only, tanpa storage browser)
  const cmpState = {
    initialized: false,
    models: [],             // daftar 5 model dari /api/health
    selectedNames: [],      // tepat 3 nama model terpilih (terurut slot A, B, C)
    primaryName: null,      // 1 dari selectedNames sebagai Pembanding utama
    activeSubTab: "performa",
    subScrollMemory: { performa: 0, live: 0, batch: 0, ketahanan: 0 },
    cmMode: "percent",      // "percent" | "count"
    crossHighlightIdx: null,

    // Cache Uji Langsung
    liveText: "",
    liveResults: null,      // array panjang 3: { modelName, ok, data, latencyMs, error }
    liveHistory: [],
    liveStableSince: 0,
    liveTimer: null,

    // Cache Batch 3 Model
    batchParsedFile: null,
    batchCacheKey: null,
    batchResults: null,     // { rows: [...], perModel: [...], kappa: [[...]], agreeAllPct, total }
    diffFilter: "DIFF",     // "DIFF" | "AGREE" | "ALL"
    diffSearch: "",
    diffSort: { key: "agree", dir: "asc" },
    diffPage: 1,

    // Cache Ketahanan (Sebelum vs Sesudah Bot)
    robustParsedFile: null, // file unggahan langsung di sub-tab Ketahanan
    robustResults: null,    // array panjang 3: { modelName, ok, data, error }
  };

  const DIFF_PAGE_SIZE = 15;
  const activeCmpJobs = { batch: null, robust: null };

  function slotColor(slotIdx) {
    const id = SLOT_IDENTITY[slotIdx] || SLOT_IDENTITY[0];
    return SHARED.getTheme() === "dark" ? id.darkColor : id.lightColor;
  }

  function shortModelLabel(name) {
    return String(name || "")
      .replace(" (Calibrated)", " (Cal.)")
      .replace("Logistic Regression", "Log. Reg.")
      .replace("Multinomial Naive Bayes", "Multinomial NB")
      .replace("Complement Naive Bayes", "Complement NB")
      .replace("SGD Classifier", "SGD");
  }

  function slotBadgeHtml(slotIdx, modelName, includePrimaryTag = true) {
    const id = SLOT_IDENTITY[slotIdx] || SLOT_IDENTITY[0];
    const isPrim = includePrimaryTag && modelName === cmpState.primaryName;
    return `
      <span class="cmp-slot-pill ${id.cls}" data-cross-slot="${slotIdx}" tabindex="0" title="Model ${id.initial} (${id.shapeName}): ${SHARED.escapeHtml(modelName)}">
        <span class="cmp-shape-glyph" aria-hidden="true">${id.shape}</span>
        <span>${id.initial}: ${SHARED.escapeHtml(shortModelLabel(modelName))}</span>
        ${isPrim ? `<span class="model-best-tag">Utama</span>` : ""}
      </span>`;
  }

  function getSelectedModelObjs() {
    return cmpState.selectedNames
      .map((name) => cmpState.models.find((m) => m.name === name))
      .filter(Boolean);
  }

  function markTab4Done() {
    document.getElementById("stepDone4")?.classList.remove("hidden");
  }

  /* ========================================================================
     MODUL 1: PEMILIH MODEL (DEFAULT LINEAR SVM + TOP 2 MACRO F1, SHEET MOBILE)
     ======================================================================== */
  function initDefaultSelection(modelsList) {
    cmpState.models = Array.isArray(modelsList) ? [...modelsList] : [];
    if (!cmpState.models.length) return;

    // Pilih default hanya sekali (atau jika pilihan sebelumnya tidak ada di daftar)
    const validPrev = cmpState.selectedNames.filter((n) => cmpState.models.some((m) => m.name === n));
    if (validPrev.length === 3) {
      cmpState.selectedNames = validPrev;
      if (!cmpState.selectedNames.includes(cmpState.primaryName)) cmpState.primaryName = cmpState.selectedNames[0];
    } else {
      const sorted = [...cmpState.models].sort((a, b) => (b.test_macro_f1 ?? -1) - (a.test_macro_f1 ?? -1));
      const svm = sorted.find((m) => /linear\s*svm/i.test(m.name)) || sorted[0];
      const others = sorted.filter((m) => m.name !== svm.name).slice(0, 2);
      cmpState.selectedNames = [svm, ...others].map((m) => m.name);
      cmpState.primaryName = svm.name;
    }

    cmpState.initialized = true;
    renderModelSelectors();
    renderPerformanceView();
    syncRobustBanner();
  }

  function renderSelectorCardsInto(containerId) {
    const el = document.getElementById(containerId);
    if (!el) return;
    if (!cmpState.models.length) {
      el.innerHTML = `<div class="muted-sm">Memuat daftar 5 model dari server...</div>`;
      return;
    }

    el.innerHTML = cmpState.models.map((m, idx) => {
      const slotIdx = cmpState.selectedNames.indexOf(m.name);
      const isPicked = slotIdx !== -1;
      const isPrim = m.name === cmpState.primaryName;
      const slot = isPicked ? SLOT_IDENTITY[slotIdx] : null;
      return `
        <div class="cmp-pick-card ${isPicked ? `picked-${slotIdx}` : ""}" data-cross-slot="${isPicked ? slotIdx : ""}">
          <div class="cmp-pick-top">
            <label class="cmp-pick-label">
              <input type="checkbox" class="cmp-pick-check" data-cmp-model-idx="${idx}" ${isPicked ? "checked" : ""} />
              <span>${SHARED.escapeHtml(m.name)}</span>
            </label>
            ${slot ? `<span class="cmp-slot-pill ${slot.cls}" style="padding:2px 7px;font-size:0.7rem;">${slot.shape} ${slot.initial}</span>` : ""}
          </div>
          <div class="cmp-pick-metrics">
            <span>Macro F1: <strong>${SHARED.fmtDec(m.test_macro_f1, 4)}</strong></span>
            <span>Accuracy: <strong>${m.test_accuracy != null ? SHARED.fmtPct(m.test_accuracy * 100) : "-"}</strong></span>
          </div>
          <div class="cmp-pick-foot">
            ${isPicked
              ? `<button type="button" class="cmp-primary-btn ${isPrim ? "is-primary" : ""}" data-set-primary="${idx}" ${isPrim ? 'aria-pressed="true"' : 'aria-pressed="false"'}>
                  ${isPrim ? "★ Pembanding utama" : "Jadikan utama"}
                </button>`
              : `<span class="muted-sm" style="font-size:0.72rem;">Tidak dipilih</span>`}
          </div>
        </div>`;
    }).join("");

    el.querySelectorAll(".cmp-pick-check").forEach((chk) => {
      chk.addEventListener("change", () => {
        const model = cmpState.models[Number(chk.dataset.cmpModelIdx)];
        if (!model) return;
        const pos = cmpState.selectedNames.indexOf(model.name);
        if (chk.checked) {
          if (cmpState.selectedNames.length >= 3) {
            chk.checked = false;
            SHARED.showToast("Maksimal 3 model. Hapus centang salah satu model terlebih dahulu.", "info", null, 2800);
            return;
          }
          if (pos === -1) cmpState.selectedNames.push(model.name);
        } else {
          if (cmpState.selectedNames.length <= 1) {
            chk.checked = true;
            SHARED.showToast("Minimal 1 model tetap terpilih.", "info", null, 2200);
            return;
          }
          if (pos !== -1) cmpState.selectedNames.splice(pos, 1);
          if (cmpState.primaryName === model.name) cmpState.primaryName = cmpState.selectedNames[0] || null;
        }
        onModelSelectionChanged();
      });
    });

    el.querySelectorAll("[data-set-primary]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const model = cmpState.models[Number(btn.dataset.setPrimary)];
        if (!model || !cmpState.selectedNames.includes(model.name)) return;
        cmpState.primaryName = model.name;
        renderModelSelectors();
        renderPerformanceView();
        if (cmpState.robustResults) renderRobustResults();
        SHARED.showToast(`Pembanding utama diubah ke ${model.name}.`, "info", null, 2000);
      });
    });
  }

  function onModelSelectionChanged() {
    renderModelSelectors();
    if (cmpState.selectedNames.length === 3) {
      renderPerformanceView();
      if (cmpState.liveText && cmpState.activeSubTab === "live") {
        runLiveComparison(cmpState.liveText, { saveHistory: false, silent: true });
      }
      // Reset hasil batch/ketahanan hanya jika kombinasi model berubah agar tidak salah atribusi
      cmpState.batchResults = null;
      document.getElementById("cmpBatchResultsArea")?.classList.add("hidden");
      cmpState.robustResults = null;
      document.getElementById("cmpRobustResults")?.classList.add("hidden");
      document.getElementById("cmpRobustEmpty")?.classList.remove("hidden");
      syncRobustBanner();
    }
  }

  function renderModelSelectors() {
    renderSelectorCardsInto("cmpModelCardsGrid");
    renderSelectorCardsInto("cmpMobileSelectorGrid");

    const count = cmpState.selectedNames.length;
    const badge = document.getElementById("cmpSelectedBadge");
    if (badge) {
      badge.textContent = count === 3 ? "3 model dipilih" : `${count}/3 model dipilih — pilih ${3 - count} lagi`;
    }

    const bar = document.getElementById("cmpActiveSlotsBar");
    if (bar) {
      bar.innerHTML = cmpState.selectedNames.length
        ? cmpState.selectedNames.map((name, i) => slotBadgeHtml(i, name, true)).join("")
        : `<span class="muted-sm">Pilih tepat 3 model untuk memulai perbandingan.</span>`;
    }
    bindCrossHighlightTriggers();
    SHARED.refreshIcons();
  }

  // Mobile Selector Bottom Sheet
  const cmpSheet = document.getElementById("cmpModelSheet");
  const cmpSheetBg = document.getElementById("cmpModelSheetBackdrop");
  function openCmpSheet() {
    cmpSheetBg?.classList.remove("hidden");
    cmpSheet?.classList.remove("hidden");
    SHARED.setBodyScrollLocked(true);
    document.getElementById("btnCloseCmpSheet")?.focus();
  }
  function closeCmpSheet() {
    if (!cmpSheet || cmpSheet.classList.contains("hidden")) return;
    cmpSheet.classList.add("hidden");
    cmpSheetBg?.classList.add("hidden");
    SHARED.setBodyScrollLocked(false);
  }
  document.getElementById("btnOpenCmpSelectorMobile")?.addEventListener("click", openCmpSheet);
  document.getElementById("btnCloseCmpSheet")?.addEventListener("click", closeCmpSheet);
  document.getElementById("btnDoneCmpSheet")?.addEventListener("click", () => {
    if (cmpState.selectedNames.length !== 3) {
      SHARED.showToast("Pilih tepat 3 model sebelum menerapkan.", "error", null, 2400);
      return;
    }
    closeCmpSheet();
  });
  cmpSheetBg?.addEventListener("click", closeCmpSheet);

  // Sub-navigasi Tab 4 (Performa | Uji Langsung | Batch | Ketahanan)
  function switchCmpSubTab(subKey) {
    cmpState.subScrollMemory[cmpState.activeSubTab] = window.scrollY || 0;
    cmpState.activeSubTab = subKey;

    document.querySelectorAll("#cmpSubnav [data-cmp-sub]").forEach((btn) => {
      const act = btn.dataset.cmpSub === subKey;
      btn.classList.toggle("active", act);
      btn.setAttribute("aria-selected", String(act));
    });
    const map = {
      performa: "cmpPanelPerforma",
      live: "cmpPanelLive",
      batch: "cmpPanelBatch",
      ketahanan: "cmpPanelRobust",
    };
    Object.entries(map).forEach(([k, id]) => {
      document.getElementById(id)?.classList.toggle("active", k === subKey);
    });
    if (subKey === "ketahanan") syncRobustBanner();
    setTimeout(() => SHARED.resizeAllCharts(), 70);
  }

  document.querySelectorAll("#cmpSubnav [data-cmp-sub]").forEach((btn) => {
    btn.addEventListener("click", () => switchCmpSubTab(btn.dataset.cmpSub));
  });

  // Tautan "Bandingkan model ->" di dropdown model & mobile sheet
  document.addEventListener("click", (e) => {
    const jump = e.target.closest("[data-open-compare-tab]");
    if (!jump) return;
    e.preventDefault();
    SHARED.closeAllOverlays();
    SHARED.showView("dashboard", "tab-4");
  });

  /* ========================================================================
     MODUL 2: PERFORMA (TABEL, GROUPED BAR, CONFUSION MATRIX, MCNEMAR)
     ======================================================================== */
  // Fungsi erfc (Abramowitz & Stegun 7.1.26) untuk p-value uji McNemar (chi-square df=1)
  function normalErfc(x) {
    const z = Math.abs(x);
    const t = 1.0 / (1.0 + 0.5 * z);
    const ans = t * Math.exp(
      -z * z - 1.26551223 + t * (1.00002368 + t * (0.37409196 + t * (0.09678418 +
      t * (-0.18628806 + t * (0.27886807 + t * (-1.13520398 + t * (1.48851587 +
      t * (-0.82215223 + t * 0.17087277))))))))
    );
    return x >= 0 ? ans : 2.0 - ans;
  }

  function computeMcNemar(yTrue, predA, predB) {
    if (!Array.isArray(yTrue) || !Array.isArray(predA) || !Array.isArray(predB)) return null;
    if (yTrue.length !== predA.length || yTrue.length !== predB.length || yTrue.length < 10) return null;
    let b = 0, c = 0; // b: A benar B salah, c: A salah B benar
    for (let i = 0; i < yTrue.length; i++) {
      const aOk = predA[i] === yTrue[i];
      const bOk = predB[i] === yTrue[i];
      if (aOk && !bOk) b++;
      else if (!aOk && bOk) c++;
    }
    if (b + c === 0) return { b, c, chi2: 0, pValue: 1.0 };
    const chi2 = Math.pow(Math.max(0, Math.abs(b - c) - 1), 2) / (b + c);
    const pValue = normalErfc(Math.sqrt(chi2 / 2));
    return { b, c, chi2, pValue };
  }

  function renderPerformanceView() {
    const sel = getSelectedModelObjs();
    if (sel.length !== 3) return;
    const primaryObj = sel.find((m) => m.name === cmpState.primaryName) || sel[0];

    // 2.7 Ringkasan otomatis netral & berbasis data
    const rankedF1 = [...sel].sort((a, b) => (b.test_macro_f1 ?? -1) - (a.test_macro_f1 ?? -1));
    const top1 = rankedF1[0], top2 = rankedF1[1], top3 = rankedF1[2];
    const diff12Pts = ((top1.test_macro_f1 ?? 0) - (top2.test_macro_f1 ?? 0)) * 100;
    const diff13Pts = ((top1.test_macro_f1 ?? 0) - (top3.test_macro_f1 ?? 0)) * 100;

    document.getElementById("cmpPerfSummaryBanner").innerHTML = `
      <i data-lucide="lightbulb"></i>
      <div>
        <strong>Ringkasan Data Uji:</strong> Berdasarkan <strong>Macro F1</strong> pada data uji,
        <strong>${SHARED.escapeHtml(top1.name)}</strong> mencatat skor tertinggi (<span class="mono">${SHARED.fmtDec(top1.test_macro_f1, 4)}</span>),
        unggul <span class="mono">${SHARED.fmtDec(diff12Pts, 2)}</span> poin dari <strong>${SHARED.escapeHtml(top2.name)}</strong> (<span class="mono">${SHARED.fmtDec(top2.test_macro_f1, 4)}</span>)
        dan <span class="mono">${SHARED.fmtDec(diff13Pts, 2)}</span> poin dari <strong>${SHARED.escapeHtml(top3.name)}</strong> (<span class="mono">${SHARED.fmtDec(top3.test_macro_f1, 4)}</span>).
      </div>`;

    // 2.5 Peringatan makna selisih (< 1 poin) + uji McNemar bila prediksi per sampel uji tersedia
    const sigBox = document.getElementById("cmpStatSigBanner");
    const mcnemarLines = [];
    const yTrue = window.__DS_HEALTH_METRICS__?.y_test || null;
    if (yTrue && sel.every((m) => Array.isArray(m.test_predictions))) {
      sel.filter((m) => m.name !== primaryObj.name).forEach((m) => {
        const res = computeMcNemar(yTrue, primaryObj.test_predictions, m.test_predictions);
        if (res) {
          mcnemarLines.push(`Uji <span class="glossary-term" tabindex="0" data-glossary="McNemar">McNemar</span> (${SHARED.escapeHtml(shortModelLabel(primaryObj.name))} vs ${SHARED.escapeHtml(shortModelLabel(m.name))}): χ² = <span class="mono">${SHARED.fmtDec(res.chi2, 2)}</span>, p = <span class="mono">${SHARED.fmtDec(res.pValue, 4)}</span> (${res.pValue < 0.05 ? "bermakna secara statistik pada α = 0,05" : "belum bermakna secara statistik pada α = 0,05"}).`);
        }
      });
    }

    const smallGapPairs = [];
    for (let i = 0; i < sel.length; i++) {
      for (let j = i + 1; j < sel.length; j++) {
        const gapPts = Math.abs((sel[i].test_macro_f1 ?? 0) - (sel[j].test_macro_f1 ?? 0)) * 100;
        if (gapPts < 1.0) smallGapPairs.push(`${shortModelLabel(sel[i].name)} vs ${shortModelLabel(sel[j].name)} (${SHARED.fmtDec(gapPts, 2)} poin)`);
      }
    }

    if (mcnemarLines.length || smallGapPairs.length) {
      const notes = [];
      if (smallGapPairs.length) {
        notes.push(`<strong>Catatan Makna Selisih:</strong> Selisih kecil (&lt; 1,0 poin) terdeteksi pada ${SHARED.escapeHtml(smallGapPairs.join("; "))}; belum tentu bermakna secara statistik.`);
      }
      if (mcnemarLines.length) notes.push(mcnemarLines.join(" "));
      else notes.push(`Uji <span class="glossary-term" tabindex="0" data-glossary="McNemar">McNemar</span> membutuhkan array prediksi per sampel uji (<code>y_test</code> &amp; <code>test_predictions</code>) yang belum diekspor dari backend.`);
      sigBox.innerHTML = `<i data-lucide="info"></i><div>${notes.join(" ")}</div>`;
      sigBox.classList.remove("hidden");
    } else {
      sigBox.classList.add("hidden");
    }

    // 2.1 Tabel Perbandingan Metrik (dinamis mengikuti field nyata yang tersedia)
    const rowsDef = [
      { key: "test_macro_f1", label: "Test Macro F1", isPct: false, higherBetter: true, get: (m) => m.test_macro_f1 },
      { key: "test_accuracy", label: "Test Accuracy", isPct: true,  higherBetter: true, get: (m) => m.test_accuracy != null ? m.test_accuracy * 100 : null },
    ];
    if (sel.some((m) => m.cv_macro_f1 != null)) {
      rowsDef.push({ key: "cv_macro_f1", label: "CV Macro F1 (5-Fold)", isPct: false, higherBetter: true, get: (m) => m.cv_macro_f1 });
    }
    if (sel.some((m) => m.recall_negatif != null)) {
      rowsDef.push({ key: "recall_negatif", label: "Recall Kelas Negatif", isPct: true, higherBetter: true, get: (m) => m.recall_negatif != null ? m.recall_negatif * 100 : null });
    }

    // Per-class metrics (Precision / Recall / F1 per Positif, Netral, Negatif) bila tersedia
    const hasPerClass = sel.some((m) => m.per_class_metrics && (m.per_class_metrics.Positif || m.per_class_metrics.Negatif));
    if (hasPerClass) {
      ["Positif", "Negatif", "Netral"].forEach((cls) => {
        ["precision", "recall", "f1"].forEach((metric) => {
          const nice = metric === "f1" ? "F1" : metric === "precision" ? "Precision" : "Recall";
          rowsDef.push({
            key: `${cls}_${metric}`,
            label: `${nice} — ${cls}`,
            isPct: false,
            higherBetter: true,
            get: (m) => m.per_class_metrics?.[cls]?.[metric] ?? null,
          });
        });
      });
    }

    // 2.6 Info tambahan (hanya tampil jika ada data nyata)
    if (sel.some((m) => m.train_time_sec != null)) {
      rowsDef.push({ key: "train_time_sec", label: "Waktu Latih (detik)", isPct: false, higherBetter: false, decimals: 2, get: (m) => m.train_time_sec });
    }
    if (sel.some((m) => m.infer_ms_per_1k != null)) {
      rowsDef.push({ key: "infer_ms_per_1k", label: "Inferensi / 1.000 Komentar (ms)", isPct: false, higherBetter: false, decimals: 1, get: (m) => m.infer_ms_per_1k });
    }
    if (sel.some((m) => m.model_size_kb != null)) {
      rowsDef.push({ key: "model_size_kb", label: "Ukuran Model (KB)", isPct: false, higherBetter: false, decimals: 1, get: (m) => m.model_size_kb });
    }

    document.getElementById("tblCmpMetricsHead").innerHTML = `
      <tr>
        <th>Metrik Evaluasi</th>
        ${sel.map((m, i) => `<th data-cross-slot="${i}">${slotBadgeHtml(i, m.name, true)}</th>`).join("")}
      </tr>`;

    document.getElementById("tblCmpMetricsBody").innerHTML = rowsDef.map((rd) => {
      const vals = sel.map((m) => rd.get(m));
      const numericVals = vals.filter((v) => v != null && !Number.isNaN(Number(v))).map(Number);
      const bestVal = numericVals.length ? (rd.higherBetter ? Math.max(...numericVals) : Math.min(...numericVals)) : null;
      const primVal = rd.get(primaryObj);

      return `
        <tr>
          <td><strong>${SHARED.escapeHtml(rd.label)}</strong></td>
          ${sel.map((m, i) => {
            const v = vals[i];
            if (v == null || Number.isNaN(Number(v))) return `<td class="mono" data-cross-slot="${i}">-</td>`;
            const isBest = bestVal != null && Math.abs(Number(v) - bestVal) < 1e-6;
            const valFmt = rd.isPct ? SHARED.fmtPct(v) : SHARED.fmtDec(v, rd.decimals ?? 4);

            let deltaHtml = "";
            if (m.name === primaryObj.name) {
              deltaHtml = `<span class="cmp-delta-sub base">Pembanding utama</span>`;
            } else if (primVal != null) {
              const diff = Number(v) - Number(primVal);
              const diffPts = rd.isPct ? diff : (rd.decimals ? diff : diff * 100);
              const unit = rd.decimals ? "" : " poin";
              const sign = diffPts > 0 ? "+" : "";
              const arrow = Math.abs(diff) < 1e-6 ? "•" : diff > 0 ? "▲" : "▼";
              const isGood = Math.abs(diff) < 1e-6 ? "base" : ((diff > 0) === rd.higherBetter ? "up" : "down");
              deltaHtml = `<span class="cmp-delta-sub ${isGood}">${arrow} ${sign}${SHARED.fmtDec(diffPts, 2)}${unit}</span>`;
            }

            return `
              <td class="mono ${isBest ? "cmp-best-cell" : ""}" data-cross-slot="${i}">
                ${isBest ? `<span class="cmp-crown-icon" title="Nilai terbaik pada metrik ini" aria-label="Tertinggi"><i data-lucide="crown"></i></span>` : ""}
                <span>${valFmt}</span>
                ${deltaHtml}
              </td>`;
          }).join("")}
        </tr>`;
    }).join("");

    const extraNotice = document.getElementById("cmpExtraMetricsNotice");
    if (!hasPerClass) {
      extraNotice.textContent = "Catatan: Precision/Recall/F1 per kelas, waktu latih, dan ukuran model otomatis disembunyikan karena belum disertakan pada /api/health saat ini.";
      extraNotice.classList.remove("hidden");
    } else {
      extraNotice.classList.add("hidden");
    }

    // 2.2 Grafik Grouped Bar: Macro F1 & Accuracy
    renderPerfGroupedBar(sel);
    // 2.2 Grafik Per-Class F1 (jika tersedia)
    renderPerClassBar(sel, hasPerClass);
    // 2.3 Confusion Matrix (jika tersedia)
    renderConfusionMatrices(sel);

    bindCrossHighlightTriggers();
    SHARED.refreshIcons();
  }

  function renderPerfGroupedBar(sel) {
    const inst = SHARED.getChartInstance("chartCmpMacroAcc");
    if (!inst) return;
    const tc = SHARED.getThemeColors();

    inst.setOption({
      animationDuration: SHARED.REDUCED_MOTION ? 0 : 450,
      tooltip: {
        ...SHARED.getThemedTooltipBase(),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const title = params[0]?.axisValue || "";
          const lines = params.map((p) => {
            const valFmt = title === "Macro F1" ? SHARED.fmtDec(p.value / 100, 4) : SHARED.fmtPct(p.value);
            return `${p.marker} ${SHARED.escapeHtml(p.seriesName)}: <strong class="mono">${valFmt}</strong>`;
          });
          return `<strong>${title}</strong><br/>${lines.join("<br/>")}`;
        },
      },
      legend: { bottom: 0, textStyle: { color: tc.muted, fontSize: 12 } },
      grid: { top: 28, bottom: 48, left: 46, right: 16 },
      xAxis: {
        type: "category",
        data: ["Macro F1", "Accuracy"],
        axisLabel: { color: tc.text, fontSize: 12, fontWeight: 600 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        interval: 20,
        axisLabel: { color: tc.muted, fontSize: 12, formatter: "{value}%" },
        splitLine: { lineStyle: { color: tc.grid } },
      },
      series: sel.map((m, i) => ({
        name: `${SLOT_IDENTITY[i].shape} ${SLOT_IDENTITY[i].initial}: ${shortModelLabel(m.name)}`,
        type: "bar",
        barMaxWidth: 38,
        itemStyle: { color: slotColor(i), borderRadius: [5, 5, 0, 0] },
        label: {
          show: true,
          position: "top",
          color: tc.text,
          fontSize: 11,
          fontFamily: "JetBrains Mono, monospace",
          formatter: (p) => (p.name === "Macro F1" ? SHARED.fmtDec(p.value / 100, 3) : SHARED.fmtPct(p.value)),
        },
        data: [
          Number(((m.test_macro_f1 ?? 0) * 100).toFixed(2)),
          Number(((m.test_accuracy ?? 0) * 100).toFixed(2)),
        ],
      })),
    }, true);

    document.getElementById("altCmpMacroAcc").innerHTML = `
      <table><thead><tr><th>Model</th><th>Test Macro F1</th><th>Test Accuracy</th></tr></thead>
      <tbody>${sel.map((m, i) => `<tr><td>${slotBadgeHtml(i, m.name, false)}</td><td class="mono">${SHARED.fmtDec(m.test_macro_f1, 4)}</td><td class="mono">${SHARED.fmtPct((m.test_accuracy ?? 0) * 100)}</td></tr>`).join("")}</tbody></table>`;
  }

  function renderPerClassBar(sel, hasPerClass) {
    const emptyEl = document.getElementById("cmpPerClassEmpty");
    const chartEl = document.getElementById("chartCmpPerClass");
    const toggleBtn = document.getElementById("btnToggleCmpPerClass");
    if (!hasPerClass) {
      emptyEl.classList.remove("hidden");
      chartEl.classList.add("hidden");
      toggleBtn.classList.add("hidden");
      return;
    }
    emptyEl.classList.add("hidden");
    chartEl.classList.remove("hidden");
    toggleBtn.classList.remove("hidden");

    const inst = SHARED.getChartInstance("chartCmpPerClass");
    if (!inst) return;
    const tc = SHARED.getThemeColors();
    const classes = ["Positif", "Negatif", "Netral"];

    inst.setOption({
      animationDuration: SHARED.REDUCED_MOTION ? 0 : 450,
      tooltip: {
        ...SHARED.getThemedTooltipBase(),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => `<strong>F1 Kelas ${params[0]?.axisValue}</strong><br/>` + params.map((p) => `${p.marker} ${SHARED.escapeHtml(p.seriesName)}: <strong class="mono">${SHARED.fmtDec(p.value / 100, 4)}</strong>`).join("<br/>"),
      },
      legend: { bottom: 0, textStyle: { color: tc.muted, fontSize: 12 } },
      grid: { top: 28, bottom: 48, left: 46, right: 16 },
      xAxis: { type: "category", data: classes, axisLabel: { color: tc.text, fontSize: 12, fontWeight: 600 } },
      yAxis: { type: "value", min: 0, max: 100, interval: 20, axisLabel: { color: tc.muted, fontSize: 12, formatter: "{value}%" }, splitLine: { lineStyle: { color: tc.grid } } },
      series: sel.map((m, i) => ({
        name: `${SLOT_IDENTITY[i].shape} ${SLOT_IDENTITY[i].initial}: ${shortModelLabel(m.name)}`,
        type: "bar",
        barMaxWidth: 30,
        itemStyle: { color: slotColor(i), borderRadius: [5, 5, 0, 0] },
        label: { show: true, position: "top", color: tc.text, fontSize: 11, formatter: (p) => SHARED.fmtDec(p.value / 100, 2) },
        data: classes.map((c) => Number(((m.per_class_metrics?.[c]?.f1 ?? 0) * 100).toFixed(2))),
      })),
    }, true);

    document.getElementById("altCmpPerClass").innerHTML = `
      <table><thead><tr><th>Model</th><th>F1 Positif</th><th>F1 Netral</th><th>F1 Negatif</th></tr></thead>
      <tbody>${sel.map((m, i) => `<tr><td>${slotBadgeHtml(i, m.name, false)}</td>${classes.map((c) => `<td class="mono">${SHARED.fmtDec(m.per_class_metrics?.[c]?.f1, 4)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }

  function renderConfusionMatrices(sel) {
    const hasCm = sel.some((m) => Array.isArray(m.confusion_matrix) && m.confusion_matrix.length === 3);
    document.getElementById("cmpCmEmpty").classList.toggle("hidden", hasCm);
    document.getElementById("cmpCmGridWrap").classList.toggle("hidden", !hasCm);
    document.getElementById("cmpCmModeGroup").classList.toggle("hidden", !hasCm);
    if (!hasCm) return;

    const labels = ["Positif", "Negatif", "Netral"];
    const dark = SHARED.getTheme() === "dark";
    const car = document.getElementById("cmpCmCarousel");

    car.innerHTML = sel.map((m, slotIdx) => {
      const rawMat = m.confusion_matrix;
      if (!Array.isArray(rawMat) || rawMat.length !== 3) {
        return `<div class="cmp-cm-card" data-cross-slot="${slotIdx}">${slotBadgeHtml(slotIdx, m.name, true)}<p class="muted-sm">Matriks belum tersedia untuk model ini.</p></div>`;
      }

      // Artefak diekspor dengan urutan [Positif, Netral, Negatif] -> permutasi [0, 2, 1] ke urutan notebook [Positif, Negatif, Netral]
      const alreadyNbOrder = Array.isArray(m.cm_labels) && m.cm_labels[1] === "Negatif";
      const perm = alreadyNbOrder ? [0, 1, 2] : [0, 2, 1];
      const mat = perm.map((ri) => perm.map((ci) => rawMat[ri]?.[ci] ?? 0));

      // Cari pasangan kesalahan terbesar (off-diagonal)
      let worstVal = -1, worstActual = "", worstPred = "";
      const rowSums = mat.map((r) => r.reduce((a, b) => a + Number(b || 0), 0));

      const bodyRows = mat.map((row, ri) => {
        const rSum = Math.max(rowSums[ri], 1);
        const cells = row.map((val, ci) => {
          const n = Number(val || 0);
          const pct = (n / rSum) * 100;
          if (ri !== ci && n > worstVal) { worstVal = n; worstActual = labels[ri]; worstPred = labels[ci]; }
          const intensity = Math.min(0.85, Math.max(0.08, pct / 100));
          const bg = ri === ci
            ? `rgba(42, 157, 143, ${intensity.toFixed(2)})`
            : `rgba(229, 96, 77, ${(intensity * 0.85).toFixed(2)})`;
          const fg = intensity > 0.45 ? "#FFFFFF" : (dark ? "#F8FAFC" : "#1A1A2E");
          const txt = cmpState.cmMode === "percent" ? SHARED.fmtPct(pct) : SHARED.fmtInt(n);
          return `<td class="cmp-cm-cell mono ${ri === ci ? "is-diag" : ""}" style="background:${bg};color:${fg};" title="Aktual ${labels[ri]} → Prediksi ${labels[ci]}: ${SHARED.fmtInt(n)} (${SHARED.fmtPct(pct)})">${txt}</td>`;
        }).join("");
        return `<tr><th>${labels[ri]}</th>${cells}</tr>`;
      }).join("");

      const errNote = worstVal > 0
        ? `Kesalahan tersering: aktual <strong>${worstActual}</strong> keliru diprediksi <strong>${worstPred}</strong> (${SHARED.fmtInt(worstVal)} komentar).`
        : "Tidak terdapat kesalahan klasifikasi pada data uji ini.";

      return `
        <div class="cmp-cm-card" data-cross-slot="${slotIdx}">
          <div>${slotBadgeHtml(slotIdx, m.name, true)}</div>
          <table class="cmp-cm-table" aria-label="Confusion matrix ${SHARED.escapeHtml(m.name)}">
            <thead><tr><th>Aktual \\ Pred</th>${labels.map((l) => `<th>${l.slice(0, 3)}</th>`).join("")}</tr></thead>
            <tbody>${bodyRows}</tbody>
          </table>
          <p class="cmp-cm-err-note">${errNote}</p>
        </div>`;
    }).join("");

    const dots = document.getElementById("cmpCmDots");
    dots.innerHTML = sel.map((_, i) => `<button type="button" class="cmp-dot-btn ${i === 0 ? "active" : ""}" data-cm-slide="${i}" aria-label="Geser ke matriks model ${SLOT_IDENTITY[i].initial}"></button>`).join("");
    dots.querySelectorAll("[data-cm-slide]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = car.children[Number(btn.dataset.cmSlide)];
        if (card) card.scrollIntoView({ behavior: SHARED.REDUCED_MOTION ? "auto" : "smooth", inline: "center", block: "nearest" });
        dots.querySelectorAll(".cmp-dot-btn").forEach((d) => d.classList.toggle("active", d === btn));
      });
    });
  }

  document.querySelectorAll("#cmpCmModeGroup [data-cm-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cmpState.cmMode = btn.dataset.cmMode;
      document.querySelectorAll("#cmpCmModeGroup [data-cm-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      renderConfusionMatrices(getSelectedModelObjs());
    });
  });

  /* ========================================================================
     MODUL 3: UJI LANGSUNG (1 KOMENTAR -> 3 MODEL PARALEL, BANNER, KATA BERSAMA)
     ======================================================================== */
  async function fetchSingleForModel(text, modelName) {
    const t0 = performance.now();
    const res = await fetch("/api/predict/single", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, threshold: SHARED.getThreshold(), model_name: modelName }),
    });
    const data = await res.json();
    const latencyMs = Math.max(1, Math.round(performance.now() - t0));
    if (!res.ok) throw new Error(data.error || `Model ${modelName} gagal memproses.`);
    return { data, latencyMs };
  }

  async function runLiveComparison(text, opts = { saveHistory: true, silent: false }) {
    if (!text) {
      resetLiveView();
      if (!opts.silent) SHARED.showToast("Masukkan komentar yang ingin dibandingkan.", "error");
      return;
    }
    if (cmpState.selectedNames.length !== 3) {
      SHARED.showToast("Pilih tepat 3 model terlebih dahulu.", "error");
      return;
    }

    cmpState.liveText = text;
    const statusPill = document.getElementById("cmpLiveStatusPill");
    const grid = document.getElementById("cmpLiveCardsGrid");
    statusPill.classList.remove("hidden");
    document.getElementById("cmpLiveEmpty").classList.add("hidden");
    grid.classList.remove("hidden");

    // Skeleton 3 kartu saat menunggu
    if (!opts.silent) {
      grid.innerHTML = cmpState.selectedNames.map((name, i) => `
        <div class="cmp-live-card ${SLOT_IDENTITY[i].cls}">
          <div>${slotBadgeHtml(i, name, true)}</div>
          <div class="skeleton-panel">
            <div class="skel-line w-60 shimmer"></div>
            <div class="skel-line w-100 shimmer"></div>
            <div class="skel-line w-85 shimmer"></div>
          </div>
        </div>`).join("");
    }

    const settled = await Promise.allSettled(
      cmpState.selectedNames.map((mName) => fetchSingleForModel(text, mName))
    );

    cmpState.liveResults = settled.map((s, i) => ({
      modelName: cmpState.selectedNames[i],
      ok: s.status === "fulfilled",
      data: s.status === "fulfilled" ? s.value.data : null,
      latencyMs: s.status === "fulfilled" ? s.value.latencyMs : null,
      error: s.status === "rejected" ? (s.reason?.message || "Gagal dimuat") : null,
    }));

    statusPill.classList.add("hidden");
    markTab4Done();
    renderLiveComparisonResults();

    if (opts.saveHistory && cmpState.liveResults.some((r) => r.ok)) {
      pushCmpLiveHistory(text, cmpState.liveResults);
    }
  }

  async function retrySingleModelCard(slotIdx) {
    const modelName = cmpState.selectedNames[slotIdx];
    if (!modelName || !cmpState.liveText) return;
    try {
      const res = await fetchSingleForModel(cmpState.liveText, modelName);
      cmpState.liveResults[slotIdx] = { modelName, ok: true, data: res.data, latencyMs: res.latencyMs, error: null };
    } catch (err) {
      cmpState.liveResults[slotIdx] = { modelName, ok: false, data: null, latencyMs: null, error: err.message };
    }
    renderLiveComparisonResults();
  }

  function computeAgreementInfo(results) {
    const okRes = results.filter((r) => r.ok && r.data);
    const counts = { Positif: 0, Netral: 0, Negatif: 0 };
    okRes.forEach((r) => { counts[r.data.prediksi] = (counts[r.data.prediksi] || 0) + 1; });
    const entries = Object.entries(counts).filter(([, c]) => c > 0).sort((a, b) => b[1] - a[1]);
    const majorityLabel = entries[0]?.[0] || null;
    const majorityCount = entries[0]?.[1] || 0;
    const allAgree = okRes.length === 3 && majorityCount === 3;
    const summaryText = allAgree
      ? `3 dari 3 model sepakat: ${majorityLabel}`
      : okRes.length
      ? `Model berbeda pendapat: ${entries.map(([k, c]) => `${c} ${k}`).join(", ")}`
      : "Belum ada model yang berhasil merespons.";
    return { allAgree, majorityLabel, majorityCount, counts, summaryText, okCount: okRes.length };
  }

  function extractKeywordList(data) {
    if (!data) return [];
    if (Array.isArray(data.kata_bobot) && data.kata_bobot.length) {
      return data.kata_bobot.map((x) => String(x.kata || "").toLowerCase()).filter(Boolean);
    }
    if (Array.isArray(data.kata_kunci) && data.kata_kunci.length) {
      return data.kata_kunci.map((k) => String(k || "").toLowerCase()).filter(Boolean);
    }
    return [];
  }

  function renderLiveComparisonResults() {
    const results = cmpState.liveResults;
    if (!results) return;

    const ag = computeAgreementInfo(results);
    const banner = document.getElementById("cmpAgreementBanner");
    banner.className = `cmp-agreement-banner mt-16 ${ag.allAgree ? "all-agree" : "split-vote"}`;
    banner.innerHTML = `
      <div class="cmp-agreement-left">
        <i data-lucide="${ag.allAgree ? "check-circle-2" : "git-branch"}"></i>
        <span>${SHARED.escapeHtml(ag.summaryText)}</span>
      </div>
      <span class="mono muted-sm">Ambang aktif: ${SHARED.fmtDec(SHARED.getThreshold(), 2)}</span>`;
    banner.classList.remove("hidden");

    // Cari kata kunci yang SAMA-SAMA dipilih oleh ketiga model
    const kwSets = results.map((r) => new Set(extractKeywordList(r.data)));
    const sharedWords = new Set();
    if (kwSets.every((s) => s.size > 0)) {
      kwSets[0].forEach((w) => { if (kwSets[1].has(w) && kwSets[2].has(w)) sharedWords.add(w); });
    }

    const th = SHARED.getThreshold();
    const grid = document.getElementById("cmpLiveCardsGrid");
    grid.innerHTML = results.map((r, i) => {
      const slot = SLOT_IDENTITY[i];
      if (!r.ok || !r.data) {
        return `
          <article class="cmp-live-card ${slot.cls}" data-cross-slot="${i}">
            <div class="cmp-live-card-head">${slotBadgeHtml(i, r.modelName, true)}</div>
            <div class="cmp-error-card-box">
              <strong>Model ${SHARED.escapeHtml(r.modelName)} gagal dimuat</strong>
              <span>${SHARED.escapeHtml(r.error || "Terjadi gangguan jaringan.")}</span>
              <button type="button" class="btn-primary btn-sm cmp-retry-live" data-retry-slot="${i}">Coba lagi</button>
            </div>
          </article>`;
      }

      const d = r.data;
      const pred = d.prediksi;
      const isDissenter = !ag.allAgree && ag.majorityCount >= 2 && pred !== ag.majorityLabel;
      const isLow = Number(d.confidence) < th;
      const kws = extractKeywordList(d);

      const barsHtml = ["Positif", "Netral", "Negatif"].map((cls) => {
        const val = Number(d.probabilitas?.[cls] ?? 0);
        return `
          <div class="prob-bar-row">
            <div class="prob-bar-head" style="font-size:0.8rem;">
              <span class="prob-bar-name ${cls}">${cls}</span>
              <span class="mono">${SHARED.fmtPct(val)}</span>
            </div>
            <div class="prob-bar-track" style="height:9px;">
              <div class="prob-bar-fill ${cls}" style="width:${Math.min(100, val).toFixed(1)}%"></div>
            </div>
          </div>`;
      }).join("");

      const kwHtml = kws.length
        ? kws.slice(0, 8).map((w) => `<span class="kw-chip ${pred} ${sharedWords.has(w) ? "cmp-kw-shared" : ""}" title="${sharedWords.has(w) ? "Dipilih oleh ketiga model" : "Fitur pendorong model ini"}">${sharedWords.has(w) ? "★ " : ""}${SHARED.escapeHtml(w)}</span>`).join("")
        : `<span class="muted-sm">Tidak tersedia</span>`;

      return `
        <article class="cmp-live-card ${slot.cls} ${isDissenter ? "is-dissenter" : ""}" data-cross-slot="${i}">
          <div class="cmp-live-card-head">
            ${slotBadgeHtml(i, r.modelName, true)}
            <span class="cmp-latency-pill" title="Waktu inferensi nyata">${SHARED.fmtInt(r.latencyMs)} ms</span>
          </div>
          <div class="cmp-verdict-row">
            <span class="cmp-verdict-big ${pred}">${pred}</span>
            <span class="verdict-status-tag ${isLow ? "low-conf" : ""}" style="font-size:0.74rem;">
              <i data-lucide="${isLow ? "alert-circle" : "check-circle-2"}" style="width:13px;height:13px;"></i>
              <span>${isLow ? "Keyakinan Rendah" : "Memadai"}</span>
            </span>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">${barsHtml}</div>
          <div class="cmp-kw-section">
            <div class="muted-sm" style="margin-bottom:6px;"><strong>Kata pendorong:</strong></div>
            <div class="kw-chips-wrap" style="margin-bottom:0;">${kwHtml}</div>
          </div>
        </article>`;
    }).join("");

    grid.querySelectorAll(".cmp-retry-live").forEach((btn) => {
      btn.addEventListener("click", () => retrySingleModelCard(Number(btn.dataset.retrySlot)));
    });

    const sharedBox = document.getElementById("cmpSharedKeywordsBox");
    if (sharedWords.size) {
      sharedBox.innerHTML = `
        <div class="kw-chips-wrap" style="margin:0;">
          <span class="sub-label"><i data-lucide="sparkles"></i> Kata kunci yang sama-sama dipilih ketiga model:</span>
          ${[...sharedWords].map((w) => `<span class="kw-chip ${ag.majorityLabel || "Netral"} cmp-kw-shared">★ ${SHARED.escapeHtml(w)}</span>`).join("")}
        </div>`;
      sharedBox.classList.remove("hidden");
    } else {
      sharedBox.classList.add("hidden");
    }

    document.getElementById("btnCmpCopyLive").classList.remove("hidden");
    document.getElementById("btnCmpExportLive").classList.remove("hidden");
    bindCrossHighlightTriggers();
    SHARED.refreshIcons();
  }

  function resetLiveView() {
    cmpState.liveText = "";
    cmpState.liveResults = null;
    document.getElementById("cmpAgreementBanner").classList.add("hidden");
    document.getElementById("cmpLiveCardsGrid").classList.add("hidden");
    document.getElementById("cmpSharedKeywordsBox").classList.add("hidden");
    document.getElementById("cmpLiveEmpty").classList.remove("hidden");
    document.getElementById("btnCmpCopyLive").classList.add("hidden");
    document.getElementById("btnCmpExportLive").classList.add("hidden");
  }

  function pushCmpLiveHistory(text, results) {
    const now = Date.now();
    const ag = computeAgreementInfo(results);
    const entry = { text, results: results.map((r) => ({ ...r })), allAgree: ag.allAgree, summary: ag.summaryText, _savedAt: now };

    if (cmpState.liveHistory.length > 0) {
      const top = cmpState.liveHistory[0];
      const within30s = now - (top._savedAt || 0) <= 30000;
      const sim = SHARED.computeDiceSimilarity(text, top.text);
      if ((within30s && sim > 0.8) || text.trim().toLowerCase() === top.text.trim().toLowerCase()) {
        cmpState.liveHistory[0] = entry;
        renderCmpLiveHistory();
        return;
      }
    }
    cmpState.liveHistory = cmpState.liveHistory.filter((h) => h.text.trim().toLowerCase() !== text.trim().toLowerCase());
    cmpState.liveHistory.unshift(entry);
    if (cmpState.liveHistory.length > 5) cmpState.liveHistory = cmpState.liveHistory.slice(0, 5);
    renderCmpLiveHistory();
  }

  function renderCmpLiveHistory() {
    const list = document.getElementById("cmpLiveHistList");
    document.getElementById("cmpLiveHistCount").textContent = `${cmpState.liveHistory.length} / 5`;
    if (!cmpState.liveHistory.length) {
      list.innerHTML = `<div class="history-empty">Belum ada riwayat perbandingan langsung pada sesi ini.</div>`;
      return;
    }
    list.innerHTML = cmpState.liveHistory.map((h, i) => `
      <div class="history-card-row">
        <button type="button" class="history-main-btn" data-cmphist-i="${i}">
          <span class="history-item-text">${SHARED.escapeHtml(h.text)}</span>
          <span class="badge ${h.allAgree ? "badge-Positif" : "badge-Netral"}">${h.allAgree ? "✓ 3/3 Sepakat" : "⇄ Berbeda"}</span>
        </button>
      </div>`).join("");
    list.querySelectorAll("[data-cmphist-i]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const item = cmpState.liveHistory[Number(btn.dataset.cmphistI)];
        if (!item) return;
        document.getElementById("cmpLiveInput").value = item.text;
        cmpState.liveText = item.text;
        cmpState.liveResults = item.results;
        document.getElementById("cmpLiveEmpty").classList.add("hidden");
        document.getElementById("cmpLiveCardsGrid").classList.remove("hidden");
        renderLiveComparisonResults();
      });
    });
  }

  const cmpLiveInput = document.getElementById("cmpLiveInput");
  cmpLiveInput?.addEventListener("input", (e) => {
    const val = e.target.value.trim();
    cmpState.liveStableSince = Date.now();
    clearTimeout(cmpState.liveTimer);
    if (!val) { resetLiveView(); return; }
    if (val.split(/\s+/).filter(Boolean).length >= 3) {
      cmpState.liveTimer = setTimeout(() => runLiveComparison(val, { saveHistory: false, silent: true }), 500);
    }
  });
  cmpLiveInput?.addEventListener("blur", () => {
    const val = cmpLiveInput.value.trim();
    if (val && cmpState.liveResults && cmpState.liveText === val && Date.now() - cmpState.liveStableSince >= 2000) {
      pushCmpLiveHistory(val, cmpState.liveResults);
    }
  });
  cmpLiveInput?.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      clearTimeout(cmpState.liveTimer);
      runLiveComparison(cmpLiveInput.value.trim(), { saveHistory: true, silent: false });
    }
  });
  document.getElementById("btnCmpRunLive")?.addEventListener("click", () => {
    clearTimeout(cmpState.liveTimer);
    runLiveComparison(cmpLiveInput.value.trim(), { saveHistory: true, silent: false });
  });
  document.getElementById("btnCmpClearLive")?.addEventListener("click", () => {
    cmpLiveInput.value = "";
    resetLiveView();
    cmpLiveInput.focus();
  });
  document.querySelectorAll("#cmpQuickExamples .btn-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      cmpLiveInput.value = btn.dataset.example;
      runLiveComparison(btn.dataset.example, { saveHistory: true, silent: false });
    });
  });
  document.getElementById("btnCmpRandomExample")?.addEventListener("click", () => {
    const pool = Object.values(SHARED.EXAMPLE_POOL).flat();
    const pick = pool[Math.floor(Math.random() * pool.length)];
    cmpLiveInput.value = pick;
    runLiveComparison(pick, { saveHistory: true, silent: false });
  });
  document.getElementById("btnCmpCopyLive")?.addEventListener("click", async () => {
    if (!cmpState.liveResults) return;
    const ag = computeAgreementInfo(cmpState.liveResults);
    const lines = [
      `Komentar: "${cmpState.liveText}"`,
      `Kesepakatan: ${ag.summaryText}`,
      ...cmpState.liveResults.map((r) => r.ok ? `- ${r.modelName}: ${r.data.prediksi} (Pos ${SHARED.fmtPct(r.data.probabilitas.Positif)}, Net ${SHARED.fmtPct(r.data.probabilitas.Netral)}, Neg ${SHARED.fmtPct(r.data.probabilitas.Negatif)}, ${r.latencyMs} ms)` : `- ${r.modelName}: Gagal (${r.error})`),
    ];
    try { await navigator.clipboard.writeText(lines.join("\n")); SHARED.showToast("Ringkasan uji 3 model disalin.", "success", null, 2400); }
    catch { SHARED.showToast("Gagal menyalin ke clipboard.", "error"); }
  });
  document.getElementById("btnCmpExportLive")?.addEventListener("click", () => {
    if (!cmpState.liveResults) return;
    const rows = cmpState.liveResults.map((r) => ({
      Komentar: cmpState.liveText,
      Model: r.modelName,
      Prediksi: r.ok ? r.data.prediksi : "ERROR",
      Prob_Positif: r.ok ? r.data.probabilitas.Positif : "",
      Prob_Netral: r.ok ? r.data.probabilitas.Netral : "",
      Prob_Negatif: r.ok ? r.data.probabilitas.Negatif : "",
      Latensi_ms: r.latencyMs ?? "",
    }));
    SHARED.downloadAsCsv(rows, "uji_langsung_3_model.csv");
  });

  /* ========================================================================
     MODUL 4: BATCH (CSV/XLSX -> 3 MODEL, STEPPER A->B->C, COHEN'S KAPPA 3x3)
     ======================================================================== */
  SHARED.initDropzoneCustom("dzCmpBatch", (parsedObj) => {
    cmpState.batchParsedFile = parsedObj;
    syncRobustBanner();
  });

  function computeCohensKappa(predsA, predsB) {
    const n = Math.min(predsA.length, predsB.length);
    if (!n) return { kappa: 0, agreePct: 0 };
    const classes = ["Positif", "Netral", "Negatif"];
    let agree = 0;
    const cA = { Positif: 0, Netral: 0, Negatif: 0 };
    const cB = { Positif: 0, Netral: 0, Negatif: 0 };
    for (let i = 0; i < n; i++) {
      const a = predsA[i], b = predsB[i];
      if (a === b) agree++;
      if (cA[a] != null) cA[a]++;
      if (cB[b] != null) cB[b]++;
    }
    const po = agree / n;
    let pe = 0;
    classes.forEach((c) => { pe += (cA[c] / n) * (cB[c] / n); });
    const kappa = pe >= 1 ? 1 : (po - pe) / (1 - pe);
    return { kappa, agreePct: po * 100 };
  }

  async function runBatchComparison(useDemo, btnEl) {
    if (cmpState.selectedNames.length !== 3) {
      SHARED.showToast("Pilih tepat 3 model terlebih dahulu.", "error");
      return;
    }
    if (!useDemo && !cmpState.batchParsedFile) {
      SHARED.showToast("Unggah file CSV/XLSX yang valid terlebih dahulu.", "error");
      return;
    }

    const stages = [
      `Model A (${shortModelLabel(cmpState.selectedNames[0])})`,
      `Model B (${shortModelLabel(cmpState.selectedNames[1])})`,
      `Model C (${shortModelLabel(cmpState.selectedNames[2])})`,
      "Matriks & Tabel",
    ];
    const job = SHARED.createInlineJob("cmpBatchInlineProgress", "cmpBatch", "Membandingkan 3 Model pada Dataset", stages, () => runBatchComparison(useDemo, btnEl));
    if (btnEl) btnEl.disabled = true;

    try {
      const perModel = [];
      const rowsInput = useDemo ? null : cmpState.batchParsedFile.rows;
      const chunkSize = 1200;
      const chunks = rowsInput ? Array.from({ length: Math.ceil(rowsInput.length / chunkSize) }, (_, ci) => rowsInput.slice(ci * chunkSize, (ci + 1) * chunkSize)) : [null];
      const totalSteps = 3 * chunks.length;
      let doneSteps = 0;

      for (let mIdx = 0; mIdx < 3; mIdx++) {
        const mName = cmpState.selectedNames[mIdx];
        const modelRows = [];
        const ring = { Positif: 0, Negatif: 0, Netral: 0 };

        for (let ci = 0; ci < chunks.length; ci++) {
          const pct = Math.round((doneSteps / totalSteps) * 100);
          job.update(pct, mIdx, `Menjalankan ${mName} (bagian ${ci + 1}/${chunks.length})...`);

          const fd = new FormData();
          fd.append("threshold", SHARED.getThreshold());
          fd.append("model_name", mName);
          if (useDemo) {
            fd.append("use_demo", "true");
          } else {
            fd.append("use_demo", "false");
            fd.append("file", new Blob([SHARED.rowsToCsvString(chunks[ci])], { type: "text/csv;charset=utf-8" }), "cmp_chunk.csv");
          }
          const res = await fetch("/api/predict/batch", { method: "POST", body: fd, signal: job.signal });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || `Gagal menjalankan ${mName}.`);
          modelRows.push(...data.data);
          ring.Positif += data.ringkasan.Positif || 0;
          ring.Negatif += data.ringkasan.Negatif || 0;
          ring.Netral += data.ringkasan.Netral || 0;
          doneSteps++;
          await SHARED.yieldToBrowser();
        }
        perModel.push({ modelName: mName, rows: modelRows, ringkasan: ring });
      }

      job.update(100, 3, "Menghitung kesepakatan 3 model dan Cohen's kappa...");
      const n = Math.min(...perModel.map((pm) => pm.rows.length));
      const merged = [];
      let agreeAll = 0;
      for (let i = 0; i < n; i++) {
        const p0 = perModel[0].rows[i].Prediksi_Sentimen;
        const p1 = perModel[1].rows[i].Prediksi_Sentimen;
        const p2 = perModel[2].rows[i].Prediksi_Sentimen;
        const allSame = p0 === p1 && p1 === p2;
        if (allSame) agreeAll++;
        merged.push({
          Platform: perModel[0].rows[i].Platform,
          Komentar: perModel[0].rows[i].Komentar,
          p0, p1, p2,
          c0: perModel[0].rows[i].Confidence,
          c1: perModel[1].rows[i].Confidence,
          c2: perModel[2].rows[i].Confidence,
          agree: allSame,
        });
      }

      const kappaMat = [0, 1, 2].map((i) => [0, 1, 2].map((j) => {
        if (i === j) return { kappa: 1, agreePct: 100 };
        return computeCohensKappa(
          perModel[i].rows.slice(0, n).map((r) => r.Prediksi_Sentimen),
          perModel[j].rows.slice(0, n).map((r) => r.Prediksi_Sentimen)
        );
      }));

      cmpState.batchResults = {
        total: n,
        agreeAll,
        agreeAllPct: n ? (agreeAll / n) * 100 : 0,
        perModel,
        kappa: kappaMat,
        rows: merged,
      };
      cmpState.diffPage = 1;
      markTab4Done();
      renderBatchComparisonResults();
      job.finish();
      SHARED.showToast(`Perbandingan batch selesai pada ${SHARED.fmtInt(n)} komentar.`, "success");
    } catch (err) {
      job.fail(err);
    } finally {
      if (btnEl) btnEl.disabled = !useDemo && !cmpState.batchParsedFile;
    }
  }

  function renderBatchComparisonResults() {
    const br = cmpState.batchResults;
    if (!br) return;
    document.getElementById("cmpBatchResultsArea").classList.remove("hidden");
    document.getElementById("btnCmpBatchExport").classList.remove("hidden");

    // 4.2: 3 Stat Cards per Model
    document.getElementById("cmpBatchStatCards").innerHTML = br.perModel.map((pm, i) => {
      const tot = Math.max(br.total, 1);
      return `
        <div class="card cmp-live-card ${SLOT_IDENTITY[i].cls}" data-cross-slot="${i}">
          <div>${slotBadgeHtml(i, pm.modelName, true)}</div>
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;">
            <div class="drawer-stat"><div class="drawer-stat-lbl">Positif</div><div class="drawer-stat-val" style="color:var(--pos-text)">${SHARED.fmtInt(pm.ringkasan.Positif)}</div><div class="mono muted-sm">${SHARED.fmtPct((pm.ringkasan.Positif / tot) * 100)}</div></div>
            <div class="drawer-stat"><div class="drawer-stat-lbl">Netral</div><div class="drawer-stat-val" style="color:var(--net-text)">${SHARED.fmtInt(pm.ringkasan.Netral)}</div><div class="mono muted-sm">${SHARED.fmtPct((pm.ringkasan.Netral / tot) * 100)}</div></div>
            <div class="drawer-stat"><div class="drawer-stat-lbl">Negatif</div><div class="drawer-stat-val" style="color:var(--neg-text)">${SHARED.fmtInt(pm.ringkasan.Negatif)}</div><div class="mono muted-sm">${SHARED.fmtPct((pm.ringkasan.Negatif / tot) * 100)}</div></div>
          </div>
        </div>`;
    }).join("");

    // 4.2: Stacked 100% Bar Distribusi Sentimen per Model (ECharts)
    const inst = SHARED.getChartInstance("chartCmpBatchDist");
    if (inst) {
      const tc = SHARED.getThemeColors();
      const tot = Math.max(br.total, 1);
      const yLabels = br.perModel.map((pm, i) => `${SLOT_IDENTITY[i].shape} ${SLOT_IDENTITY[i].initial}: ${shortModelLabel(pm.modelName)}`);
      inst.setOption({
        animationDuration: SHARED.REDUCED_MOTION ? 0 : 450,
        tooltip: {
          ...SHARED.getThemedTooltipBase(),
          trigger: "axis",
          axisPointer: { type: "shadow" },
          formatter: (params) => `<strong>${SHARED.escapeHtml(params[0]?.axisValue || "")}</strong><br/>` + params.map((p) => `${p.marker} ${p.seriesName}: <strong class="mono">${SHARED.fmtPct(p.value)}</strong>`).join("<br/>"),
        },
        legend: { bottom: 0, textStyle: { color: tc.muted, fontSize: 12 } },
        grid: { top: 14, bottom: 44, left: 12, right: 20, containLabel: true },
        xAxis: { type: "value", min: 0, max: 100, axisLabel: { color: tc.muted, fontSize: 12, formatter: "{value}%" }, splitLine: { lineStyle: { color: tc.grid } } },
        yAxis: { type: "category", inverse: true, data: yLabels, axisLabel: { color: tc.text, fontSize: 12, fontWeight: 600 } },
        series: ["Positif", "Netral", "Negatif"].map((cls) => ({
          name: cls,
          type: "bar",
          stack: "total",
          barMaxWidth: 32,
          itemStyle: { color: SHARED.SENTIMENT_COLORS[cls] },
          label: { show: true, position: "inside", color: "#FFFFFF", fontSize: 11, fontFamily: "JetBrains Mono, monospace", formatter: (p) => (p.value >= 9 ? SHARED.fmtPct(p.value) : "") },
          data: br.perModel.map((pm) => Number(((pm.ringkasan[cls] / tot) * 100).toFixed(1))),
        })),
      }, true);
    }

    document.getElementById("altCmpBatchDist").innerHTML = `
      <table><thead><tr><th>Model</th><th>Positif</th><th>Netral</th><th>Negatif</th></tr></thead>
      <tbody>${br.perModel.map((pm, i) => `<tr><td>${slotBadgeHtml(i, pm.modelName, false)}</td><td class="mono">${SHARED.fmtInt(pm.ringkasan.Positif)} (${SHARED.fmtPct((pm.ringkasan.Positif / Math.max(br.total, 1)) * 100)})</td><td class="mono">${SHARED.fmtInt(pm.ringkasan.Netral)} (${SHARED.fmtPct((pm.ringkasan.Netral / Math.max(br.total, 1)) * 100)})</td><td class="mono">${SHARED.fmtInt(pm.ringkasan.Negatif)} (${SHARED.fmtPct((pm.ringkasan.Negatif / Math.max(br.total, 1)) * 100)})</td></tr>`).join("")}</tbody></table>`;

    // 4.3: Kesepakatan 3 Model & Matriks Cohen's Kappa 3x3
    document.getElementById("cmpBatchAgreeHeadline").textContent = `${SHARED.fmtPct(br.agreeAllPct)} Komentar Sepakat di 3 Model`;
    document.getElementById("cmpBatchAgreeDesc").textContent = `${SHARED.fmtInt(br.agreeAll)} dari ${SHARED.fmtInt(br.total)} komentar mendapat label yang sama dari ketiga model (${SHARED.fmtInt(br.total - br.agreeAll)} komentar berbeda).`;

    document.getElementById("tblCmpKappa").innerHTML = `
      <thead><tr><th>Model</th>${br.perModel.map((pm, i) => `<th>${SLOT_IDENTITY[i].shape} ${SLOT_IDENTITY[i].initial}</th>`).join("")}</tr></thead>
      <tbody>
        ${br.perModel.map((pm, i) => `
          <tr>
            <th style="text-align:left;">${SLOT_IDENTITY[i].shape} ${SLOT_IDENTITY[i].initial} (${SHARED.escapeHtml(shortModelLabel(pm.modelName))})</th>
            ${[0, 1, 2].map((j) => {
              if (i === j) return `<td class="cmp-kappa-diag mono">—</td>`;
              const cell = br.kappa[i][j];
              return `<td class="mono"><span class="cmp-kappa-val">κ ${SHARED.fmtDec(cell.kappa, 2)}</span><span class="cmp-kappa-sub">${SHARED.fmtPct(cell.agreePct)}</span></td>`;
            }).join("")}
          </tr>`).join("")}
      </tbody>`;

    document.getElementById("cntCmpAll").textContent = SHARED.fmtInt(br.total);
    document.getElementById("cntCmpAgree").textContent = SHARED.fmtInt(br.agreeAll);
    document.getElementById("cntCmpDiff").textContent = SHARED.fmtInt(br.total - br.agreeAll);

    renderDiffTable();
    bindCrossHighlightTriggers();
    SHARED.refreshIcons();
  }

  function renderDiffTable() {
    const br = cmpState.batchResults;
    if (!br) return;
    let rows = br.rows;
    if (cmpState.diffFilter === "DIFF") rows = rows.filter((r) => !r.agree);
    else if (cmpState.diffFilter === "AGREE") rows = rows.filter((r) => r.agree);
    if (cmpState.diffSearch) {
      const q = cmpState.diffSearch.toLowerCase();
      rows = rows.filter((r) => r.Komentar.toLowerCase().includes(q) || r.Platform.toLowerCase().includes(q));
    }

    const totalPages = Math.max(1, Math.ceil(rows.length / DIFF_PAGE_SIZE));
    if (cmpState.diffPage > totalPages) cmpState.diffPage = totalPages;
    const start = (cmpState.diffPage - 1) * DIFF_PAGE_SIZE;
    const pageItems = rows.slice(start, start + DIFF_PAGE_SIZE);

    document.getElementById("cmpDiffPageInfo").textContent = rows.length
      ? `Menampilkan ${SHARED.fmtInt(start + 1)}–${SHARED.fmtInt(start + pageItems.length)} dari ${SHARED.fmtInt(rows.length)} komentar`
      : "Tidak ada komentar yang cocok";
    document.getElementById("btnCmpDiffPrev").disabled = cmpState.diffPage <= 1;
    document.getElementById("btnCmpDiffNext").disabled = cmpState.diffPage >= totalPages;

    const loadToLive = (row) => {
      document.getElementById("cmpLiveInput").value = row.Komentar;
      switchCmpSubTab("live");
      runLiveComparison(row.Komentar, { saveHistory: true, silent: false });
      document.getElementById("cmpPanelLive").scrollIntoView({ behavior: SHARED.REDUCED_MOTION ? "auto" : "smooth", block: "start" });
    };

    const mobileCards = document.getElementById("cmpDiffMobileCards");
    const tableWrap = document.getElementById("cmpDiffTableWrap");

    if (window.innerWidth < 768) {
      tableWrap.classList.add("hidden");
      mobileCards.classList.remove("hidden");
      if (!pageItems.length) {
        mobileCards.innerHTML = `<div class="styled-empty-state"><p>Tidak ada komentar yang cocok dengan filter aktif.</p></div>`;
        return;
      }
      mobileCards.innerHTML = pageItems.map((r, i) => `
        <article class="m-data-card" tabindex="0" data-cdm-i="${i}">
          <div class="m-card-top">
            <span class="mono" style="font-size:0.76rem;font-weight:700;">${SHARED.escapeHtml(r.Platform)}</span>
            <span class="badge ${r.agree ? "badge-Positif" : "badge-Netral"}">${r.agree ? "3/3 Sepakat" : "Berbeda"}</span>
          </div>
          <div class="comment-clamp">${SHARED.escapeHtml(r.Komentar)}</div>
          <div class="m-card-meta-row">
            <span><strong>● A:</strong> <span class="badge badge-${r.p0}">${r.p0}</span></span>
            <span><strong>■ B:</strong> <span class="badge badge-${r.p1}">${r.p1}</span></span>
            <span><strong>▲ C:</strong> <span class="badge badge-${r.p2}">${r.p2}</span></span>
          </div>
        </article>`).join("");
      mobileCards.querySelectorAll(".m-data-card").forEach((c) => {
        const row = pageItems[Number(c.dataset.cdmI)];
        c.addEventListener("click", () => loadToLive(row));
        c.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); loadToLive(row); } });
      });
      return;
    }

    mobileCards.classList.add("hidden");
    tableWrap.classList.remove("hidden");
    document.getElementById("tblCmpDiffHead").innerHTML = `
      <tr>
        <th style="width:auto;">Komentar (klik untuk Uji Langsung)</th>
        ${br.perModel.map((pm, i) => `<th style="width:128px;" data-cross-slot="${i}">${SLOT_IDENTITY[i].shape} ${SLOT_IDENTITY[i].initial}: ${SHARED.escapeHtml(shortModelLabel(pm.modelName))}</th>`).join("")}
        <th style="width:105px;">Status</th>
      </tr>`;

    const tbody = document.getElementById("tblCmpDiffBody");
    if (!pageItems.length) {
      tbody.innerHTML = `<tr class="empty-row"><td colspan="5">Tidak ada komentar yang cocok.</td></tr>`;
      return;
    }
    tbody.innerHTML = pageItems.map((r, i) => `
      <tr class="clickable-row" tabindex="0" data-cd-i="${i}">
        <td><div class="comment-clamp">${SHARED.escapeHtml(r.Komentar)}</div></td>
        <td data-cross-slot="0"><span class="badge badge-${r.p0}">${r.p0}</span></td>
        <td data-cross-slot="1"><span class="badge badge-${r.p1}">${r.p1}</span></td>
        <td data-cross-slot="2"><span class="badge badge-${r.p2}">${r.p2}</span></td>
        <td><span class="badge ${r.agree ? "badge-Positif" : "badge-Netral"}">${r.agree ? "Sepakat" : "Berbeda"}</span></td>
      </tr>`).join("");

    tbody.querySelectorAll("tr.clickable-row").forEach((tr) => {
      const row = pageItems[Number(tr.dataset.cdI)];
      tr.addEventListener("click", () => loadToLive(row));
      tr.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); loadToLive(row); } });
    });
  }

  document.getElementById("btnCmpBatchDemo")?.addEventListener("click", (e) => runBatchComparison(true, e.currentTarget));
  document.getElementById("btnCmpBatchRun")?.addEventListener("click", (e) => runBatchComparison(false, e.currentTarget));
  document.getElementById("btnCmpBatchExport")?.addEventListener("click", () => {
    const br = cmpState.batchResults;
    if (!br) return;
    const [m0, m1, m2] = br.perModel.map((p) => p.modelName);
    const out = br.rows.map((r) => ({
      Platform: r.Platform,
      Komentar: r.Komentar,
      [`Pred_${m0}`]: r.p0,
      [`Pred_${m1}`]: r.p1,
      [`Pred_${m2}`]: r.p2,
      Sepakat_3_Model: r.agree ? "Ya" : "Tidak",
    }));
    SHARED.downloadAsCsv(out, "perbandingan_batch_3_model.csv");
  });
  document.getElementById("cmpDiffSearch")?.addEventListener("input", (e) => { cmpState.diffSearch = e.target.value.trim(); cmpState.diffPage = 1; renderDiffTable(); });
  document.querySelectorAll("#cmpDiffFilterChips [data-diff-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      cmpState.diffFilter = btn.dataset.diffFilter;
      cmpState.diffPage = 1;
      document.querySelectorAll("#cmpDiffFilterChips [data-diff-filter]").forEach((b) => b.classList.toggle("active", b === btn));
      renderDiffTable();
    });
  });
  document.getElementById("btnCmpDiffPrev")?.addEventListener("click", () => { if (cmpState.diffPage > 1) { cmpState.diffPage--; renderDiffTable(); } });
  document.getElementById("btnCmpDiffNext")?.addEventListener("click", () => { cmpState.diffPage++; renderDiffTable(); });

  /* ========================================================================
     MODUL 5: KETAHANAN HASIL (SEBELUM VS SESUDAH BOT UNTUK 3 MODEL)
     ======================================================================== */
  function resolveAvailableFileForRobust() {
    if (cmpState.robustParsedFile) {
      return { kind: "parsed", payload: cmpState.robustParsedFile, label: cmpState.robustParsedFile.file?.name || "Ketahanan" };
    }
    if (cmpState.batchParsedFile) {
      return { kind: "parsed", payload: cmpState.batchParsedFile, label: `${cmpState.batchParsedFile.file?.name || "Batch"} (dari sub-tab Batch)` };
    }
    const shared = SHARED.getSharedSource();
    if (shared && shared.kind === "parsed" && shared.payload) {
      return { kind: "parsed", payload: shared.payload, label: `${shared.payload.file?.name || "Tab 2/3"} (dari Tab 2/3)` };
    }
    return null;
  }

  function syncRobustBanner() {
    const fileSrc = resolveAvailableFileForRobust();
    const shared = SHARED.getSharedSource();
    const runFileBtn = document.getElementById("btnCmpRobustRunFile");
    if (runFileBtn) runFileBtn.disabled = !fileSrc;

    const banner = document.getElementById("cmpRobustReuseBanner");
    if (!banner) return;

    const hasReusable = Boolean(fileSrc || shared);
    banner.classList.toggle("hidden", !hasReusable);
    if (hasReusable) {
      const txt = document.getElementById("cmpRobustReuseText");
      const reuseBtn = document.getElementById("btnCmpRobustReuse");
      if (fileSrc) {
        if (txt) txt.innerHTML = `Berkas <strong>${SHARED.escapeHtml(fileSrc.label)}</strong> siap diuji ketahanannya pada ketiga model tanpa unggah ulang.`;
        if (reuseBtn) reuseBtn.innerHTML = `<i data-lucide="play"></i> Uji File Ini (3 Model)`;
      } else if (shared) {
        if (txt) txt.innerHTML = `Hasil sampel demo dari <strong>Tab 2/3</strong> sudah tersedia di memori sesi.`;
        if (reuseBtn) reuseBtn.innerHTML = `<i data-lucide="play"></i> Gunakan hasil dari Tab 3`;
      }
      SHARED.refreshIcons();
    }
  }

  SHARED.initDropzoneCustom("dzCmpRobust", (parsedObj) => {
    cmpState.robustParsedFile = parsedObj;
    syncRobustBanner();
  });

  async function runHybridSingleModel(modelName, sourceObj, signal) {
    if (!sourceObj || sourceObj.kind === "demo") {
      const fd = new FormData();
      fd.append("threshold", SHARED.getThreshold());
      fd.append("use_demo", "true");
      fd.append("model_name", modelName);
      const res = await fetch("/api/hybrid", { method: "POST", body: fd, signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Gagal menjalankan ${modelName}.`);
      return data;
    }

    const chunks = SHARED.chunkRowsByWholeAccount(sourceObj.payload.rows, 1400);
    const before = { Positif: 0, Negatif: 0, Netral: 0 };
    const after = { Positif: 0, Negatif: 0, Netral: 0 };
    let totBefore = 0, totRemoved = 0, botAccounts = 0;

    for (let i = 0; i < chunks.length; i++) {
      const fd = new FormData();
      fd.append("threshold", SHARED.getThreshold());
      fd.append("use_demo", "false");
      fd.append("model_name", modelName);
      fd.append("file", new Blob([SHARED.rowsToCsvString(chunks[i])], { type: "text/csv;charset=utf-8" }), "rob_chunk.csv");
      const res = await fetch("/api/hybrid", { method: "POST", body: fd, signal });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || `Gagal memproses ${modelName}.`);
      totBefore += d.total_sebelum || 0;
      totRemoved += d.komentar_bot_disaring || 0;
      botAccounts += d.akun_bot_terdeteksi || 0;
      ["Positif", "Negatif", "Netral"].forEach((k) => { before[k] += d.sebelum[k] || 0; after[k] += d.sesudah[k] || 0; });
      await SHARED.yieldToBrowser();
    }
    const totAfter = Math.max(totBefore - totRemoved, 0);
    const shift = ["Positif", "Negatif", "Netral"].map((k) => {
      const bp = totBefore ? (before[k] / totBefore) * 100 : 0;
      const ap = totAfter ? (after[k] / totAfter) * 100 : 0;
      return { kelas: k, sebelum_jumlah: before[k], sebelum_persen: bp, sesudah_jumlah: after[k], sesudah_persen: ap, pergeseran_poin: ap - bp };
    });
    return { total_sebelum: totBefore, total_sesudah: totAfter, komentar_bot_disaring: totRemoved, akun_bot_terdeteksi: botAccounts, sebelum: before, sesudah: after, tabel_pergeseran: shift };
  }

  async function runRobustnessComparison(mode) {
    if (cmpState.selectedNames.length !== 3) {
      SHARED.showToast("Pilih tepat 3 model terlebih dahulu.", "error");
      return;
    }

    let src = { kind: "demo" };
    if (mode === "file" || mode === "reuse") {
      const fileSrc = resolveAvailableFileForRobust();
      if (fileSrc) {
        src = fileSrc;
      } else if (mode === "file") {
        SHARED.showToast("Unggah file CSV/XLSX terlebih dahulu.", "error");
        return;
      } else {
        src = SHARED.getSharedSource() || { kind: "demo" };
      }
    }

    const stages = [
      `Model A (${shortModelLabel(cmpState.selectedNames[0])})`,
      `Model B (${shortModelLabel(cmpState.selectedNames[1])})`,
      `Model C (${shortModelLabel(cmpState.selectedNames[2])})`,
      "Ringkasan Ketahanan",
    ];
    const titleLabel = src.kind === "parsed"
      ? `Menghitung Ketahanan pada ${src.label} (3 Model)`
      : "Menghitung Ketahanan pada Sampel Demo (3 Model)";
    const job = SHARED.createInlineJob("cmpRobustInlineProgress", "cmpRobust", titleLabel, stages, () => runRobustnessComparison(mode));

    try {
      const results = [];
      for (let i = 0; i < 3; i++) {
        const mName = cmpState.selectedNames[i];
        job.update(Math.round((i / 3) * 100), i, `Menjalankan pipeline integrasi untuk ${mName}...`);
        try {
          const data = await runHybridSingleModel(mName, src, job.signal);
          results.push({ modelName: mName, ok: true, data, error: null });
        } catch (err) {
          if (err?.name === "AbortError") throw err;
          results.push({ modelName: mName, ok: false, data: null, error: err.message });
        }
      }
      job.update(100, 3, "Menyusun perbandingan ketahanan...");
      cmpState.robustResults = results;
      markTab4Done();
      renderRobustResults();
      job.finish();
      SHARED.showToast("Analisis ketahanan 3 model selesai.", "success");
    } catch (err) {
      job.fail(err);
    }
  }
  document.getElementById("btnCmpRobustReuse")?.addEventListener("click", () => runRobustnessComparison("reuse"));
  document.getElementById("btnCmpRobustDemo")?.addEventListener("click", () => runRobustnessComparison("demo"));
  document.getElementById("btnCmpRobustRunFile")?.addEventListener("click", () => runRobustnessComparison("file"));
  document.getElementById("btnCmpRobustExport")?.addEventListener("click", () => {
    if (!cmpState.robustResults) return;
    const rows = [];
    cmpState.robustResults.forEach((r) => {
      if (!r.ok || !r.data) return;
      r.data.tabel_pergeseran.forEach((x) => {
        rows.push({
          Model: r.modelName,
          Kelas: x.kelas,
          Sebelum_Persen: x.sebelum_persen,
          Sesudah_Persen: x.sesudah_persen,
          Pergeseran_Poin: x.pergeseran_poin,
        });
      });
    });
    SHARED.downloadAsCsv(rows, "ketahanan_filter_bot_3_model.csv");
  });

  /* ========================================================================
     MODUL 6: SOROT SILANG, TOGGLE GRAFIK/TABEL & HOOKS EVENT GLOBAL
     ======================================================================== */
  function applyCrossHighlight(slotIdx) {
    cmpState.crossHighlightIdx = slotIdx;
    const root = document.getElementById("tab-compare");
    if (!root) return;
    root.querySelectorAll("[data-cross-slot]").forEach((el) => {
      const s = el.dataset.crossSlot;
      if (s === "" || slotIdx == null) {
        el.classList.remove("cmp-cross-dim", "cmp-cross-focus", "cmp-col-hl");
        return;
      }
      const match = Number(s) === slotIdx;
      if (el.tagName === "TD" || el.tagName === "TH") {
        el.classList.toggle("cmp-col-hl", match);
      } else if (el.classList.contains("cmp-live-card") || el.classList.contains("cmp-cm-card") || el.classList.contains("cmp-robust-pair-card")) {
        el.classList.toggle("cmp-cross-focus", match);
        el.classList.toggle("cmp-cross-dim", !match);
      }
    });
  }

  function bindCrossHighlightTriggers() {
    const root = document.getElementById("tab-compare");
    if (!root) return;
    root.querySelectorAll(".cmp-slot-pill[data-cross-slot]").forEach((pill) => {
      if (pill.dataset.hlBound) return;
      pill.dataset.hlBound = "1";
      const idx = Number(pill.dataset.crossSlot);
      pill.addEventListener("mouseenter", () => applyCrossHighlight(idx));
      pill.addEventListener("mouseleave", () => applyCrossHighlight(null));
      pill.addEventListener("click", () => applyCrossHighlight(cmpState.crossHighlightIdx === idx ? null : idx));
    });
  }

  // Toggle Grafik | Tabel untuk seluruh grafik di Tab 4
  document.querySelectorAll("#tab-compare .cmp-toggle-alt").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chartEl = document.getElementById(btn.dataset.chartId);
      const altEl = document.getElementById(btn.dataset.altId);
      if (!chartEl || !altEl) return;
      const showTbl = altEl.classList.contains("hidden");
      altEl.classList.toggle("hidden", !showTbl);
      chartEl.classList.toggle("hidden", showTbl);
      btn.setAttribute("aria-pressed", String(showTbl));
      btn.innerHTML = showTbl ? `<i data-lucide="bar-chart-2"></i> Grafik` : `<i data-lucide="table"></i> Tabel`;
      if (!showTbl) setTimeout(() => SHARED.resizeAllCharts(), 45);
      SHARED.refreshIcons();
    });
  });

  // Daftarkan callback ke adapter global (saat health dimuat, tema/threshold/viewport berubah)
  SHARED.registerCompareHooks({
    onModelsLoaded(modelsList, metricsObj) {
      window.__DS_HEALTH_METRICS__ = metricsObj || {};
      initDefaultSelection(modelsList);
    },
    onThemeChanged() {
      if (!cmpState.initialized) return;
      renderPerformanceView();
      if (cmpState.batchResults) renderBatchComparisonResults();
      if (cmpState.robustResults) renderRobustResults();
    },
    onThresholdChanged() {
      if (cmpState.liveResults) renderLiveComparisonResults();
    },
    onViewportChanged() {
      if (cmpState.batchResults) renderDiffTable();
    },
    onTabEntered() {
      if (!cmpState.initialized && SHARED.getModelsList().length) {
        initDefaultSelection(SHARED.getModelsList());
      }
      syncRobustBanner();
      setTimeout(() => SHARED.resizeAllCharts(), 70);
    },
    onEscape() {
      closeCmpSheet();
    },
  });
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
