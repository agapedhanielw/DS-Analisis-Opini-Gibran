/* ==========================================================================
   MODUL 0: FONDASI, FORMATTER id-ID & STATE MEMORI (IN-MEMORY ONLY)
   ========================================================================== */
const SENTIMENT_COLORS = { Positif: "#2A9D8F", Negatif: "#E5604D", Netral: "#6B8CAE" };
const ACCOUNT_COLORS = {
  "Data Tidak Cukup (1 Komentar)": "#64748B",
  "Aktif Normal (>1 Komentar)": "#2A9D8F",
  "Terindikasi Bot / Anomali": "#E5604D",
};

const NF_INT = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });
const NF_DEC1 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const NF_DEC2 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NF_DEC4 = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
const MONTHS_ID = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

function fmtInt(n) { return n == null || Number.isNaN(Number(n)) ? "-" : NF_INT.format(Math.round(Number(n))); }
function fmtPct(n) { return n == null || Number.isNaN(Number(n)) ? "-" : `${NF_DEC1.format(Number(n))}%`; }
function fmtDec(n, d = 2) {
  if (n == null || Number.isNaN(Number(n))) return "-";
  if (d === 1) return NF_DEC1.format(Number(n));
  if (d === 4) return NF_DEC4.format(Number(n));
  return NF_DEC2.format(Number(n));
}
function fmtBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${fmtDec(bytes / 1024, 1)} KB`;
  return `${fmtDec(bytes / (1024 * 1024), 2)} MB`;
}

const isMobileViewport = () => window.innerWidth < 768;
const isTabletViewport = () => window.innerWidth >= 768 && window.innerWidth < 1100;

const EXAMPLE_POOL = {
  Positif: [
    "Semangat terus mas Gibran, terima kasih sudah bekerja nyata untuk rakyat!",
    "Salut dengan langkah tenang mas Gibran, semoga amanah dan sukses selalu.",
    "Memang banyak yang fitnah ijazah palsu, tapi saya tetap percaya dan dukung penuh mas Gibran.",
  ],
  Negatif: [
    "Yg blg ijasah palsu gak tau malu, lebih baik mundur saja daripada bikin gaduh!",
    "Mantap banget mas Gibran, semangat mundurnya ya biar bisa fokus mabar GTA 6 di rumah!",
    "Awalnya saya sangat bangga memilih Gibran, namun kinerja sekarang mengecewakan dan lebih baik mundur.",
  ],
  Netral: [
    "Siapa kandidat pengganti wakil presiden yang dibahas di podcast ini?",
    "Apakah benar secara hukum kalau wapres mundur tetap mendapat uang pensiun dan tunjangan?",
    "Semangat terus Pak Mahfud MD dan Om Deddy, pembahasan podcastnya membuka wawasan!",
  ],
};

const GLOSSARY_TERMS = {
  "Isolation Forest": "Algoritma deteksi anomali yang memisahkan akun berperilaku ekstrem (frekuensi tinggi, jeda singkat, atau lintas thread) memakai pohon keputusan acak.",
  "K-Means": "Algoritma pengelompokan yang memetakan profil perilaku akun, misalnya komentar repetitif (copy-paste) dibanding aktivitas intensif.",
  "Macro F1": "Rata-rata skor F1 dari ketiga kelas (Positif, Netral, Negatif) secara setara agar kelas minoritas tidak tertutupi akurasi global.",
  "Threshold Keyakinan": "Batas probabilitas minimal agar prediksi dianggap memadai. Di bawah batas ini hasil ditandai Keyakinan Rendah untuk tinjauan manual.",
  "Skor IF": "Skor anomali dari Isolation Forest. Nilai di atas 0 (lebih tinggi) menunjukkan perilaku akun makin janggal dibanding mayoritas pengguna normal.",
};

const COL_ALIASES = {
  Komentar: ["komentar", "comment", "comments", "text", "teks", "isi", "isi_komentar", "isi_post", "content", "body", "pesan", "ulasan", "review", "tweet", "caption", "opini", "post", "message", "reply", "balasan", "full_text", "comment_text"],
  Platform: ["platform", "sumber", "media", "channel", "sosmed", "social_media", "site", "aplikasi", "app"],
  Username: ["username", "user", "author", "penulis", "nama", "name", "akun", "account", "handle", "user_name", "author_name", "commenter", "pengguna"],
  Tanggal: ["tanggal", "date", "datetime", "time", "waktu", "timestamp", "created_at", "published_at", "tgl", "post_date", "comment_date"],
  Source_ID: ["source_id", "thread_id", "video_id", "post_id", "url", "link", "id_source", "thread", "topic", "judul", "title", "source"],
};

// State in-memory (tanpa storage browser)
let currentView = "landing";
let currentTheme = "light";
let activeTabId = "tab-sentimen";
let selectedModelName = null;
let activeAccountModelName = "Isolation Forest + K-Means (k=3)";
let availableModelsList = [];
const ECHARTS_MAP = new Map();
const tabScrollMemory = { "tab-sentimen": 0, "tab-bot": 0, "tab-hybrid": 0, "tab-compare": 0 };
const tabDataReady = { "tab-sentimen": false, "tab-bot": false, "tab-hybrid": false, "tab-compare": false };

const parsedFilesCache = { batch: null, bot: null, hybrid: null };
let lastSharedSource = null;

let lastSingleData = null;
let lastBatchSentData = [];
let lastBatchMeta = null;
let lastAccountsData = [];
let lastAccountsSummary = null;
let lastHybridData = null;
let lastHybridBase = null;
let lastProbValues = { Positif: 0, Netral: 0, Negatif: 0 };

let analysisHistory = [];
let compareSelectedIdx = new Set();
let liveInputStableSince = 0;
let batchSearchQuery = "";
let batchSentFilter = "ALL";
let batchSortState = { key: "Confidence", dir: "desc" };
let batchCurrentPage = 1;
const BATCH_PAGE_SIZE = 15;

let auditFlaggedAccounts = new Set();
let accountSortState = { key: "Skor_Anomali_IF", dir: "desc" };
let accFilterStatus = "ALL";
let accFilterPlatform = "ALL";
let accSearchQuery = "";
let accBrushSelectedIds = null;
let mobileBrushActive = false;
let accCurrentPage = 1;
const ACC_PAGE_SIZE = 20;
let hoveredAccountId = null;

let hybridViewMode = "compare";
let trendGranularity = "auto";
let activeTrendInstance = null;
let trendZoomRange = { start: 0, end: 100 };

let livePredictTimer = null;
let thresholdDebounceTimer = null;
let simRiskTimer = null;
const activeJobs = { batch: null, bot: null, hybrid: null };
let tourShownOnce = false;
let tourStepIdx = 0;

const REDUCED_MOTION = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function refreshIcons() {
  if (window.lucide && typeof window.lucide.createIcons === "function") window.lucide.createIcons();
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getThreshold() {
  return parseFloat(document.getElementById("thresholdSlider").value);
}

function setBodyScrollLocked(locked) {
  document.body.style.overflow = locked ? "hidden" : "";
}

function autoSizeExampleBox() {
  const el = document.getElementById("examplePreviewBox");
  if (!el) return;
  el.style.height = "auto";
  el.style.height = `${Math.max(82, el.scrollHeight + 4)}px`;
}

async function yieldToBrowser() {
  if (typeof scheduler !== "undefined" && typeof scheduler.yield === "function") await scheduler.yield();
  else await new Promise((r) => setTimeout(r, 0));
}

function animateCountUp(el, targetValue, decimals = 0, suffix = "") {
  if (!el || targetValue == null || Number.isNaN(Number(targetValue))) {
    if (el) el.textContent = "-";
    return;
  }
  const end = Number(targetValue);
  const fmt = (v) => (decimals > 0 ? fmtDec(v, decimals) + suffix : fmtInt(v) + suffix);
  if (REDUCED_MOTION) { el.textContent = fmt(end); return; }
  const start = performance.now();
  const dur = 500;
  function tick(now) {
    const t = Math.min((now - start) / dur, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = fmt(end * eased);
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

function animateNumberBetween(el, fromVal, toVal) {
  if (!el) return;
  if (REDUCED_MOTION) { el.textContent = fmtPct(toVal); return; }
  const start = performance.now();
  const dur = 380;
  function tick(now) {
    const t = Math.min((now - start) / dur, 1);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = fmtPct(fromVal + (toVal - fromVal) * eased);
    if (t < 1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ==========================================================================
   MODUL: CHART RESPONSIF (ECHARTS + RESIZEOBSERVER + ORIENTATIONCHANGE)
   ========================================================================== */
function getThemeColors() {
  const dark = currentTheme === "dark";
  return {
    dark,
    text: dark ? "#F8FAFC" : "#1A1A2E",
    muted: dark ? "#94A3B8" : "#4B5563",
    surface: dark ? "#1E293B" : "#FFFFFF",
    border: dark ? "rgba(248,250,252,0.16)" : "rgba(26,26,46,0.14)",
    grid: dark ? "rgba(248,250,252,0.09)" : "rgba(26,26,46,0.08)",
    halo: dark ? "#1E293B" : "#FFFFFF",
    accent: dark ? "#F59E0B" : "#D97706",
  };
}

function getThemedTooltipBase() {
  const tc = getThemeColors();
  return {
    confine: true,
    backgroundColor: tc.surface,
    borderColor: tc.border,
    borderWidth: 1,
    padding: [10, 12],
    textStyle: { color: tc.text, fontFamily: "Inter, sans-serif", fontSize: 13 },
    extraCssText: "border-radius:10px; box-shadow:0 8px 24px rgba(0,0,0,0.20); max-width:90vw; white-space:normal;",
  };
}

const chartResizeObserver = typeof ResizeObserver !== "undefined"
  ? new ResizeObserver(() => {
      clearTimeout(resizeDebounce);
      resizeDebounce = setTimeout(handleViewportChange, 150);
    })
  : null;

function getChartInstance(domId) {
  const el = document.getElementById(domId);
  if (!el || typeof window.echarts === "undefined") return null;
  let inst = ECHARTS_MAP.get(domId);
  if (!inst || inst.isDisposed()) {
    inst = window.echarts.init(el, null, { renderer: "canvas" });
    ECHARTS_MAP.set(domId, inst);
    if (chartResizeObserver) chartResizeObserver.observe(el);
  }
  return inst;
}

function resizeAllCharts() {
  ECHARTS_MAP.forEach((inst, id) => {
    const el = document.getElementById(id);
    if (el && el.offsetParent !== null && !inst.isDisposed()) {
      try { inst.resize(); } catch (_) {}
    }
  });
}

let resizeDebounce;
function handleViewportChange() {
  updateTabPill();
  autoSizeExampleBox();
  resizeAllCharts();
  if (lastBatchSentData.length) renderBatchTable();
  if (lastAccountsData.length) { renderAccountsScatter(); renderAccountsTable(); }
  if (lastHybridData) renderHybridFlow(lastHybridData);
  window.__DS_COMPARE_HOOKS__?.onViewportChanged?.();
}

window.addEventListener("resize", () => {
  clearTimeout(resizeDebounce);
  resizeDebounce = setTimeout(handleViewportChange, 150);
});
window.addEventListener("orientationchange", () => {
  setTimeout(handleViewportChange, 220);
});

/* ==========================================================================
   MODUL: TOAST & GLOSARIUM (HOVER + TAP + FOKUS)
   ========================================================================== */
function showToast(message, type = "info", undoCallback = null, durationMs = 4000) {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const item = document.createElement("div");
  item.className = `toast-item ${type}`;
  item.innerHTML = `<span>${escapeHtml(message)}</span>`;
  if (typeof undoCallback === "function") {
    const uBtn = document.createElement("button");
    uBtn.type = "button";
    uBtn.className = "toast-undo-btn";
    uBtn.textContent = "Urungkan";
    uBtn.addEventListener("click", () => { undoCallback(); item.remove(); });
    item.appendChild(uBtn);
  }
  stack.appendChild(item);
  setTimeout(() => {
    item.style.opacity = "0";
    item.style.transform = "translateY(6px)";
    setTimeout(() => item.remove(), 220);
  }, durationMs);
}

function showLoading() {}
async function hideLoading() {}
function showPopup(type, title, message) { showToast(`${title}: ${message}`, type === "error" ? "error" : "success"); }
function closePopup() { document.getElementById("statusModal")?.classList.add("hidden"); }
document.getElementById("btnCloseModal")?.addEventListener("click", closePopup);

(function initGlossaryTooltips() {
  const tip = document.getElementById("glossaryTooltip");
  if (!tip) return;
  let activeTarget = null;
  function showTip(target) {
    const text = target.dataset.tipText || GLOSSARY_TERMS[target.dataset.glossary];
    if (!text) return;
    activeTarget = target;
    tip.textContent = text;
    tip.classList.remove("hidden");
    const r = target.getBoundingClientRect();
    const tw = tip.offsetWidth || 260;
    const left = Math.min(window.innerWidth - tw - 12, Math.max(12, r.left + r.width / 2 - tw / 2));
    const top = r.top > 96 ? r.top - tip.offsetHeight - 8 : r.bottom + 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${top}px`;
  }
  function hideTip() { activeTarget = null; tip.classList.add("hidden"); }

  document.addEventListener("mouseover", (e) => { const el = e.target.closest("[data-glossary], [data-tip-text]"); if (el) showTip(el); });
  document.addEventListener("mouseout", (e) => { if (e.target.closest("[data-glossary], [data-tip-text]")) hideTip(); });
  document.addEventListener("focusin", (e) => { const el = e.target.closest("[data-glossary], [data-tip-text]"); if (el) showTip(el); });
  document.addEventListener("focusout", (e) => { if (e.target.closest("[data-glossary], [data-tip-text]")) hideTip(); });
  // Tap support untuk perangkat layar sentuh
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-glossary], [data-tip-text]");
    if (el) {
      if (activeTarget === el && !tip.classList.contains("hidden")) hideTip();
      else showTip(el);
    } else if (!tip.classList.contains("hidden")) {
      hideTip();
    }
  });
})();

/* ==========================================================================
   MODUL: HEADER, MENU MOBILE "...", THRESHOLD SHEET & NAVIGASI
   ========================================================================== */
function applyTheme(theme) {
  currentTheme = theme === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", currentTheme);
  document.querySelectorAll(".icon-moon").forEach((el) => el.classList.toggle("hidden", currentTheme === "dark"));
  document.querySelectorAll(".icon-sun").forEach((el) => el.classList.toggle("hidden", currentTheme !== "dark"));
  if (lastBatchMeta) renderBatchDonut(lastBatchMeta);
  if (lastAccountsData.length) { renderAccountsScatter(); renderAccountFunnel(lastAccountsSummary); }
  if (lastHybridData) renderHybridAllCharts(lastHybridData);
  window.__DS_COMPARE_HOOKS__?.onThemeChanged?.();
}

document.querySelectorAll(".theme-toggle-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyTheme(currentTheme === "light" ? "dark" : "light");
    showToast(`Tema diubah ke mode ${currentTheme === "dark" ? "Gelap" : "Terang"}.`, "info", null, 1800);
  });
});

// Mobile More Bottom Sheet ("...")
const btnMobileMoreMenu = document.getElementById("btnMobileMoreMenu");
const mobileMoreSheet = document.getElementById("mobileMoreSheet");
const mobileMoreBackdrop = document.getElementById("mobileMoreBackdrop");

function openMobileMoreSheet() {
  closeThresholdPopover();
  mobileMoreBackdrop.classList.remove("hidden");
  mobileMoreSheet.classList.remove("hidden");
  btnMobileMoreMenu.setAttribute("aria-expanded", "true");
  setBodyScrollLocked(true);
  document.getElementById("btnCloseMobileMore").focus();
}
function closeMobileMoreSheet() {
  if (mobileMoreSheet.classList.contains("hidden")) return;
  mobileMoreSheet.classList.add("hidden");
  mobileMoreBackdrop.classList.add("hidden");
  btnMobileMoreMenu.setAttribute("aria-expanded", "false");
  setBodyScrollLocked(false);
}

btnMobileMoreMenu.addEventListener("click", openMobileMoreSheet);
document.getElementById("btnCloseMobileMore").addEventListener("click", closeMobileMoreSheet);
mobileMoreBackdrop.addEventListener("click", closeMobileMoreSheet);
document.getElementById("btnMobileSheetHome").addEventListener("click", (e) => {
  e.preventDefault();
  closeMobileMoreSheet();
  showView("landing");
});
document.getElementById("btnMobileSheetHelp").addEventListener("click", () => {
  closeMobileMoreSheet();
  openTourModal(0);
});

// Model Switcher (Desktop/Tablet Dropdown + Mobile Sheet List)
const modelStatusBtn = document.getElementById("modelStatusPill");
const modelDropdownMenu = document.getElementById("modelDropdownMenu");
const closeModelDropdown = () => { modelDropdownMenu.classList.add("hidden"); modelStatusBtn.setAttribute("aria-expanded", "false"); };
modelStatusBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  const open = modelDropdownMenu.classList.contains("hidden");
  modelDropdownMenu.classList.toggle("hidden", !open);
  modelStatusBtn.setAttribute("aria-expanded", String(open));
});
document.addEventListener("click", (e) => { if (!modelDropdownMenu.contains(e.target) && !modelStatusBtn.contains(e.target)) closeModelDropdown(); });

function updateActiveModelUI(m) {
  if (!m) return;
  selectedModelName = m.name;
  const f1Txt = m.test_macro_f1 != null ? fmtDec(m.test_macro_f1, 4) : "-";
  document.getElementById("modelPillLabel").textContent = `${m.name} (${f1Txt})`;
  const mFull = document.getElementById("mobileFullModelLabel");
  if (mFull) mFull.textContent = `${m.name}, Macro F1 ${f1Txt}`;
  const hybM = document.getElementById("hybridModelName");
  if (hybM) hybM.textContent = m.name;
  renderModelDropdownOptions();
  syncHeaderModelContext();
  syncLandingKpis();
}

function buildModelOptionHtml(m, idx) {
  const sel = m.name === selectedModelName;
  return `
    <button type="button" class="model-option-btn ${sel ? "selected" : ""}" role="menuitemradio" aria-checked="${sel}" data-model-idx="${idx}">
      <div>
        <div class="model-opt-title"><span>${escapeHtml(m.name)}</span>${m.is_best ? '<span class="model-best-tag">TERBAIK</span>' : ""}</div>
        <div class="model-opt-meta">Macro F1: ${fmtDec(m.test_macro_f1, 4)} • Acc: ${m.test_accuracy != null ? fmtPct(m.test_accuracy * 100) : "-"}</div>
      </div>
      ${sel ? '<i data-lucide="check" class="model-opt-check"></i>' : ""}
    </button>`;
}

function renderModelDropdownOptions() {
  const html = availableModelsList.map(buildModelOptionHtml).join("");
  ["modelDropdownList", "mobileModelList"].forEach((targetId) => {
    const el = document.getElementById(targetId);
    if (!el) return;
    el.innerHTML = html;
    el.querySelectorAll(".model-option-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const chosen = availableModelsList[Number(btn.dataset.modelIdx)];
        if (!chosen) return;
        const changed = chosen.name !== selectedModelName;
        updateActiveModelUI(chosen);
        closeModelDropdown();
        closeMobileMoreSheet();
        if (changed) {
          showToast(`Model aktif diganti ke ${chosen.name}.`, "info", null, 2200);
          const curTxt = document.getElementById("singleCommentInput").value.trim();
          if (lastSingleData && curTxt) await executeSinglePrediction(curTxt, { saveHistory: true, silent: true });
        }
      });
    });
  });
  refreshIcons();
}

const AVAILABLE_ACCOUNT_MODELS_FALLBACK = [
  {
    name: "Isolation Forest + K-Means (k=3)",
    short_label: "Isolation Forest + K-Means",
    category: "Anomali + 3 Klaster",
    silhouette: 0.4833,
    dbi: 0.8117,
    ari: 0.9426,
    is_best: true,
    description: "Deteksi anomali utama (IF) + profil 3 klaster perilaku (K-Means)",
  },
  {
    name: "K-Means (k=3)",
    short_label: "K-Means (k=3)",
    category: "Clustering (3 Klaster)",
    silhouette: 0.4833,
    dbi: 0.8117,
    ari: 0.9982,
    is_best: false,
    description: "Jarak centroid ke klaster organik (ambang persentil ke-95)",
  },
  {
    name: "BIRCH (k=2)",
    short_label: "BIRCH (k=2)",
    category: "Clustering (2 Klaster)",
    silhouette: 0.6743,
    dbi: 0.6608,
    ari: 0.9659,
    is_best: false,
    description: "CF-Tree 2 klaster: memisahkan kelompok normal vs ekstrem",
  },
  {
    name: "GMM (k=3)",
    short_label: "GMM (k=3)",
    category: "Probabilistik (3 Komponen)",
    silhouette: 0.4604,
    dbi: 1.7815,
    ari: 0.9978,
    is_best: false,
    description: "Negative log-likelihood densitas Gaussian (5% paling janggal)",
  },
];

let availableAccountModelsList = [...AVAILABLE_ACCOUNT_MODELS_FALLBACK];
let lastAccountRunMode = null;

function fmtAxisCompact(v) {
  const num = Number(v);
  if (!Number.isFinite(num)) return "";
  if (Math.abs(num) >= 1000) {
    const k = num / 1000;
    return `${(Number.isInteger(k) ? fmtInt(k) : fmtDec(k, 1))}rb`;
  }
  return fmtInt(num);
}

function shortSentModelName(name) {
  return String(name || "Linear SVM")
    .replace(" (Calibrated)", "")
    .replace("Logistic Regression", "Log. Reg.")
    .replace("Multinomial Naive Bayes", "Multinomial NB")
    .replace("Complement Naive Bayes", "Complement NB")
    .replace("SGD Classifier", "SGD");
}

function shortAccModelName(name) {
  const s = String(name || "Isolation Forest + K-Means (k=3)");
  if (/isolation/i.test(s)) return "IF+K-Means";
  if (/k-?means/i.test(s)) return "K-Means";
  if (/birch/i.test(s)) return "BIRCH";
  if (/gmm/i.test(s)) return "GMM";
  return s;
}

function getCleanAccountModelDisplay(name) {
  const found = availableAccountModelsList.find((m) => m.name === name);
  if (found) return found.short_label || found.name;
  if (/isolation/i.test(String(name || ""))) return "Isolation Forest + K-Means";
  return String(name || "Isolation Forest + K-Means");
}

function buildAccountModelOptionHtml(m, idx) {
  const sel = m.name === activeAccountModelName;
  const metaParts = [];
  if (m.silhouette != null) metaParts.push(`Sil: ${fmtDec(m.silhouette, 4)}`);
  if (m.dbi != null) metaParts.push(`DBI: ${fmtDec(m.dbi, 4)}`);
  if (m.ari != null) metaParts.push(`ARI: ${fmtDec(m.ari, 4)}`);
  return `
    <button type="button" class="model-option-btn ${sel ? "selected" : ""}" role="menuitemradio" aria-checked="${sel}" data-acc-model-idx="${idx}">
      <div>
        <div class="model-opt-title"><span>${escapeHtml(m.name)}</span>${m.is_best ? '<span class="model-best-tag">TERBAIK</span>' : ""}</div>
        <div class="model-opt-meta">${escapeHtml(metaParts.join(" • "))}</div>
      </div>
      ${sel ? '<i data-lucide="check" class="model-opt-check"></i>' : ""}
    </button>`;
}

function attachAccountModelOptionHandlers(containerEl) {
  if (!containerEl) return;
  containerEl.querySelectorAll("[data-acc-model-idx]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const chosen = availableAccountModelsList[Number(btn.dataset.accModelIdx)];
      if (!chosen) return;
      const changed = chosen.name !== activeAccountModelName;
      activeAccountModelName = chosen.name;
      syncHeaderModelContext();
      closeModelDropdown();
      closeMobileMoreSheet();

      if (changed) {
        showToast(`Model Jalur A diganti ke ${chosen.name}.`, "info", null, 2400);
        const riskTitle = document.querySelector("#simLiveRiskBox .sim-risk-head .muted-sm");
        if (riskTitle) riskTitle.innerHTML = `<strong>Meter Risiko Live</strong> (${escapeHtml(chosen.short_label || chosen.name)})`;
        updateSimCounterAndLiveRisk();

        if (activeTabId === "tab-bot" && lastAccountsData.length && lastAccountRunMode) {
          if (lastAccountRunMode === "demo") {
            await runAccountScreening("demo", document.getElementById("btnAccDemo"));
          } else if (lastAccountRunMode === "upload" && parsedFilesCache.bot) {
            await runAccountScreening("upload", document.getElementById("btnAccUpload"));
          } else if (lastAccountRunMode === "sim") {
            await runAccountScreening("sim", document.getElementById("btnAccSim"));
          }
        }
      }
    });
  });
}

function syncHeaderModelContext() {
  const pillBtn = document.getElementById("modelStatusPill");
  const pillLbl = document.getElementById("modelPillLabel");
  const mFull = document.getElementById("mobileFullModelLabel");
  const ddKicker = document.querySelector("#modelDropdownMenu .dropdown-kicker");
  const ddSub = document.querySelector("#modelDropdownMenu .dropdown-sub");
  const ddFoot = document.querySelector("#modelDropdownMenu .model-dropdown-foot");
  const mobSecTitle = document.querySelector("#mobileMoreSheet .mobile-sheet-section-title");
  if (!pillBtn || !pillLbl) return;

  const activeM = availableModelsList.find((m) => m.name === selectedModelName) || availableModelsList[0];
  const sentName = activeM?.name || selectedModelName || "Linear SVM (Calibrated)";
  const f1Txt = activeM?.test_macro_f1 != null ? fmtDec(activeM.test_macro_f1, 4) : "-";
  const accCleanLabel = getCleanAccountModelDisplay(activeAccountModelName);

  pillBtn.classList.remove("ctx-jalur-a", "ctx-hybrid", "ctx-compare");

  // --- MODUL 2: FILTER BOT (JALUR A: 4 MODEL YANG MENDUKUNG .predict()) ---
  if (activeTabId === "tab-bot") {
    pillBtn.classList.add("ctx-jalur-a");
    pillLbl.textContent = accCleanLabel;
    pillBtn.title = `Pilih model Jalur A aktif (${activeAccountModelName})`;
    if (mFull) mFull.textContent = `Jalur A: ${activeAccountModelName}`;
    if (ddKicker) ddKicker.textContent = "MODEL PENYARINGAN BOT (JALUR A)";
    if (ddSub) ddSub.textContent = "4 algoritma yang mendukung .predict() data baru";
    if (mobSecTitle) mobSecTitle.textContent = "Pilih Model Jalur A (4 Algoritma)";
    if (ddFoot) ddFoot.classList.add("hidden");

    const accOptsHtml = availableAccountModelsList.map(buildAccountModelOptionHtml).join("");
    ["modelDropdownList", "mobileModelList"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.innerHTML = accOptsHtml;
        attachAccountModelOptionHandlers(el);
      }
    });
    refreshIcons();
    return;
  }

  // --- MODUL 3: INTEGRASI (JALUR A x JALUR B — KEDUANYA BISA DIPILIH) ---
  if (activeTabId === "tab-hybrid") {
    pillBtn.classList.add("ctx-hybrid");
    pillLbl.textContent = `${shortAccModelName(activeAccountModelName)} × ${shortSentModelName(sentName)}`;
    pillBtn.title = `Hibrida: ${activeAccountModelName} × ${sentName}`;
    if (mFull) mFull.textContent = `Hibrida: ${shortAccModelName(activeAccountModelName)} × ${sentName}`;
    if (ddKicker) ddKicker.textContent = "PIPELINE HIBRIDA (JALUR A × JALUR B)";
    if (ddSub) ddSub.textContent = "Pilih kombinasi model Filter Bot & Sentimen";
    if (mobSecTitle) mobSecTitle.textContent = "Model Integrasi (Jalur A × Jalur B)";
    if (ddFoot) ddFoot.classList.remove("hidden");

    renderModelDropdownOptions();
    const accSectionHtml =
      `<div class="ctx-divider-label">Model Filter Bot — Jalur A (4 Algoritma)</div>` +
      availableAccountModelsList.map(buildAccountModelOptionHtml).join("") +
      `<div class="ctx-divider-label">Model Sentimen — Jalur B (5 Algoritma)</div>`;

    ["modelDropdownList", "mobileModelList"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.insertAdjacentHTML("afterbegin", accSectionHtml);
        attachAccountModelOptionHandlers(el);
      }
    });
    refreshIcons();
    return;
  }

  // --- MODUL 4: BANDINGKAN 3 MODEL ---
  if (activeTabId === "tab-compare") {
    pillBtn.classList.add("ctx-compare");
    pillLbl.textContent = "Mode Banding: 3 Model";
    pillBtn.title = "Tab 4 membandingkan 3 model independen dari model aktif Tab 1–3";
    if (mFull) mFull.textContent = `Tab 4: Mode Banding 3 Model (Aktif Tab 1–3: ${sentName})`;
    if (ddKicker) ddKicker.textContent = "MODE PERBANDINGAN (TAB 4)";
    if (ddSub) ddSub.textContent = "Pemilihan 3 model diatur langsung di kartu pemilih Tab 4";
    if (mobSecTitle) mobSecTitle.textContent = "Info Mode Perbandingan (Tab 4)";
    if (ddFoot) ddFoot.classList.add("hidden");

    const infoHtml = `
      <div class="ctx-info-box" style="border-color:rgba(124,58,237,0.42);background:rgba(124,58,237,0.08);">
        <div class="ctx-info-title"><span>Perbandingan 3 Model Berdampingan</span><span class="model-best-tag">INDEPENDEN</span></div>
        <div class="ctx-info-meta">Pilihan 3 model di Tab 4 tidak mengubah model aktif Tab 1–3.</div>
      </div>
      <div class="ctx-info-box">
        <div class="ctx-info-title"><span>Model Sentimen Tab 1 &amp; 3</span><span class="mono" style="font-size:0.74rem;">${escapeHtml(f1Txt)}</span></div>
        <div class="ctx-info-meta">${escapeHtml(sentName)}</div>
      </div>
      <div class="ctx-info-box active-jalur-a">
        <div class="ctx-info-title"><span>Model Filter Bot Tab 2 &amp; 3</span><span class="model-best-tag">JALUR A</span></div>
        <div class="ctx-info-meta">${escapeHtml(activeAccountModelName)}</div>
      </div>`;

    ["modelDropdownList", "mobileModelList"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.innerHTML = infoHtml;
    });
    refreshIcons();
    return;
  }

  // --- DEFAULT / MODUL 1: SENTIMEN (JALUR B) ---
  pillLbl.textContent = `${sentName} (${f1Txt})`;
  pillBtn.title = "Ganti dan bandingkan 5 model klasifikasi sentimen (Jalur B)";
  if (mFull) mFull.textContent = `${sentName}, Macro F1 ${f1Txt}`;
  if (ddKicker) ddKicker.textContent = "MODEL KLASIFIKASI (JALUR B)";
  if (ddSub) ddSub.textContent = "5 algoritma dari eksperimen notebook";
  if (mobSecTitle) mobSecTitle.textContent = "Pilih Model Klasifikasi (Jalur B)";
  if (ddFoot) ddFoot.classList.remove("hidden");
  renderModelDropdownOptions();
}

async function initHealth() {
  try {
    const res = await fetch("/api/health");
    const data = await res.json();
    if (data.status === "ok") {
      const f1 = data.metrics?.jalur_b_test_macro_f1_80_20 ?? null;
      const acc = data.metrics?.jalur_b_test_accuracy_80_20 ?? null;
      const defName = data.model_sentimen || "Linear SVM (Calibrated)";
      if (Array.isArray(data.available_account_models) && data.available_account_models.length) {
        availableAccountModelsList = data.available_account_models;
      }
      activeAccountModelName = availableAccountModelsList[0]?.name || "Isolation Forest + K-Means (k=3)";
      availableModelsList = Array.isArray(data.available_models) && data.available_models.length
        ? data.available_models
        : [{ name: defName, test_macro_f1: f1, test_accuracy: acc, is_best: true }];
      updateActiveModelUI(availableModelsList.find((m) => m.name === defName) || availableModelsList[0]);
      window.__DS_COMPARE_HOOKS__?.onModelsLoaded?.(availableModelsList, data.metrics || {});
    }
  } catch {
    document.getElementById("modelPillLabel").textContent = "Backend belum aktif";
    const dot = document.getElementById("mobileModelDot");
    if (dot) dot.style.background = "var(--neg)";
  }
}

// Threshold Popover (Desktop/Tablet) & Bottom Sheet (Mobile)
const btnSettingsToggle = document.getElementById("btnSettingsToggle");
const thresholdPopover = document.getElementById("thresholdPopover");
const thresholdBackdrop = document.getElementById("thresholdBackdrop");
const thresholdSlider = document.getElementById("thresholdSlider");

function openThresholdPopover() {
  closeMobileMoreSheet();
  thresholdPopover.classList.remove("hidden");
  btnSettingsToggle.setAttribute("aria-expanded", "true");
  if (isMobileViewport()) {
    thresholdBackdrop.classList.remove("hidden");
    setBodyScrollLocked(true);
    thresholdSlider.focus();
  }
}

function closeThresholdPopover() {
  if (thresholdPopover.classList.contains("hidden")) return;
  thresholdPopover.classList.add("hidden");
  thresholdBackdrop.classList.add("hidden");
  btnSettingsToggle.setAttribute("aria-expanded", "false");
  setBodyScrollLocked(false);
}

btnSettingsToggle.addEventListener("click", (e) => {
  e.stopPropagation();
  if (thresholdPopover.classList.contains("hidden")) openThresholdPopover();
  else closeThresholdPopover();
});
thresholdBackdrop.addEventListener("click", closeThresholdPopover);
document.getElementById("btnCloseThresholdMobile").addEventListener("click", closeThresholdPopover);
document.addEventListener("click", (e) => {
  if (!isMobileViewport() && !thresholdPopover.contains(e.target) && !btnSettingsToggle.contains(e.target)) {
    closeThresholdPopover();
  }
});

function setThresholdValue(val) {
  const num = Math.min(0.80, Math.max(0.25, Number(val)));
  thresholdSlider.value = num.toFixed(2);
  document.getElementById("thresholdVal").textContent = fmtDec(num, 2);
  document.getElementById("thresholdBadge").textContent = fmtDec(num, 2);
  clearTimeout(thresholdDebounceTimer);
  thresholdDebounceTimer = setTimeout(() => applyThresholdLive(num), 150);
}

thresholdSlider.addEventListener("input", (e) => setThresholdValue(e.target.value));
document.getElementById("btnResetThreshold").addEventListener("click", () => {
  setThresholdValue(0.45);
  showToast("Threshold dikembalikan ke 0,45.", "info", null, 2000);
});
document.querySelectorAll(".slider-tick-row [data-tick]").forEach((el) => {
  el.addEventListener("click", () => setThresholdValue(el.dataset.tick));
});

function showThresholdDeltaChip(txt) {
  const c = document.getElementById("thresholdDeltaChip");
  const sd = document.getElementById("thresholdSheetDelta");
  if (c) {
    if (!txt) c.classList.add("hidden");
    else { c.textContent = txt; c.classList.remove("hidden"); }
  }
  if (sd) {
    if (!txt) sd.classList.add("hidden");
    else { sd.textContent = txt; sd.classList.remove("hidden"); }
  }
}

function applyThresholdLive(th) {
  if (lastSingleData) updateGaugeThresholdVisual(th, lastSingleData.confidence);
  if (lastBatchSentData.length) {
    const baseLow = lastBatchSentData.filter((r) => r.Confidence < 0.45).length;
    const curLow = lastBatchSentData.filter((r) => r.Confidence < th).length;
    const diff = curLow - baseLow;
    if (activeTabId === "tab-sentimen") showThresholdDeltaChip(diff !== 0 ? `perubahan: ${diff > 0 ? "+" : ""}${fmtInt(diff)} tinjauan` : "");
    renderBatchTable();
  }
  if (lastAccountsData.length && activeTabId === "tab-bot") {
    const offset = (th - 0.45) * 0.25;
    const baseBots = lastAccountsData.filter((a) => a.Status_Akun === "Terindikasi Bot / Anomali").length;
    const adjBots = lastAccountsData.filter((a) => a.Skor_Anomali_IF != null && a.Skor_Anomali_IF > offset).length;
    const diff = adjBots - baseBots;
    showThresholdDeltaChip(diff !== 0 ? `perubahan: ${diff > 0 ? "+" : ""}${fmtInt(diff)} akun` : "");
    renderAccountsScatter();
  }
  if (lastHybridBase && activeTabId === "tab-hybrid") recomputeHybridWithThreshold(th);
  window.__DS_COMPARE_HOOKS__?.onThresholdChanged?.(th);
}

// Tab Navigasi & Routing
function updateTabPill() {
  const activeBtn = document.querySelector(".tab-btn.active");
  const pill = document.getElementById("tabSlidingPill");
  if (!activeBtn || !pill || isMobileViewport()) return;
  pill.style.width = `${activeBtn.offsetWidth}px`;
  pill.style.transform = `translateX(${activeBtn.offsetLeft - 3}px)`;
}

function updateTabDoneIndicators() {
  document.getElementById("stepDone1")?.classList.toggle("hidden", !tabDataReady["tab-sentimen"]);
  document.getElementById("stepDone2")?.classList.toggle("hidden", !tabDataReady["tab-bot"]);
  document.getElementById("stepDone3")?.classList.toggle("hidden", !tabDataReady["tab-hybrid"]);

  const reuseBanner = document.getElementById("tab3ReuseBanner");
  if (reuseBanner) {
    reuseBanner.classList.toggle("hidden", !(activeTabId === "tab-hybrid" && tabDataReady["tab-bot"] && !lastHybridData && Boolean(lastSharedSource)));
  }
}

function switchTab(tabBtn, skipHash = false) {
  if (!tabBtn) return;
  tabScrollMemory[activeTabId] = window.scrollY || 0;
  activeTabId = tabBtn.dataset.tab;

  document.querySelectorAll(".tab-btn").forEach((b) => {
    const isAct = b === tabBtn;
    b.classList.toggle("active", isAct);
    b.setAttribute("aria-selected", isAct ? "true" : "false");
  });
  document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
  document.getElementById(activeTabId)?.classList.add("active");

  updateTabPill();
  updateTabDoneIndicators();
  syncHeaderModelContext();
  if (!skipHash && tabBtn.dataset.route) history.replaceState(null, "", `#/app/${tabBtn.dataset.route}`);
  window.scrollTo({ top: tabScrollMemory[activeTabId] || 0, behavior: "auto" });
  if (activeTabId === "tab-compare") window.__DS_COMPARE_HOOKS__?.onTabEntered?.();
  setTimeout(() => { autoSizeExampleBox(); resizeAllCharts(); }, 80);
}

document.querySelectorAll(".tab-btn").forEach((btn, idx, list) => {
  btn.addEventListener("click", () => switchTab(btn));
  btn.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { e.preventDefault(); const n = list[(idx + 1) % list.length]; n.focus(); switchTab(n); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); const p = list[(idx - 1 + list.length) % list.length]; p.focus(); switchTab(p); }
  });
});

function showView(viewName, routeTab = null, skipHash = false) {
  const land = document.getElementById("landingView");
  const dash = document.getElementById("dashboardView");
  const switching = currentView !== viewName;
  currentView = viewName;

  if (viewName === "landing") {
    dash.classList.add("hidden");
    land.classList.remove("hidden");
    if (switching) { land.classList.remove("entering"); void land.offsetWidth; land.classList.add("entering"); }
    if (!skipHash) history.replaceState(null, "", "#/");
    window.scrollTo({ top: 0, behavior: "auto" });
    syncLandingKpis();
    landingEngine.resume();
  } else {
    landingEngine.pause();
    land.classList.add("hidden");
    dash.classList.remove("hidden");
    if (switching) { dash.classList.remove("entering"); void dash.offsetWidth; dash.classList.add("entering"); }
    const targetTab = routeTab || "tab-1";
    const btn = document.querySelector(`.tab-btn[data-route="${targetTab}"]`) || document.getElementById("navTabSentimen");
    switchTab(btn, skipHash);
  }
}

function handleHashRoute() {
  const raw = (window.location.hash || "#/").replace(/^#/, "");
  if (raw.startsWith("/app/")) showView("dashboard", raw.replace("/app/", "").trim() || "tab-1", true);
  else if (raw === "tab-1" || raw === "tab-2" || raw === "tab-3" || raw === "tab-4") showView("dashboard", raw, true);
  else showView("landing", null, true);
}
window.addEventListener("hashchange", handleHashRoute);

document.querySelectorAll("[data-enter-dashboard]").forEach((el) => {
  el.addEventListener("click", (e) => { e.preventDefault(); showView("dashboard", el.dataset.enterDashboard || "tab-1"); });
});
document.querySelectorAll("#btnBackHome, #btnHeaderHome").forEach((el) => {
  el.addEventListener("click", (e) => { e.preventDefault(); showView("landing"); });
});
document.querySelectorAll("[data-scroll-to]").forEach((el) => {
  el.addEventListener("click", (e) => {
    e.preventDefault();
    document.getElementById(el.dataset.scrollTo)?.scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth" });
  });
});
document.querySelectorAll("[data-landing-demo]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.dataset.landingDemo === "accounts") {
      showView("dashboard", "tab-2");
      setTimeout(() => document.getElementById("btnAccDemo").click(), 180);
    } else {
      showView("dashboard", "tab-3");
      setTimeout(() => document.getElementById("btnHybridDemo").click(), 180);
    }
  });
});

/* ==========================================================================
   MODUL: LANDING PAGE ENGINE (PARALLAX, CANVAS <=22 NODE DI HP, REVEAL)
   ========================================================================== */
const landingEngine = (function initLandingEngine() {
  const hero = document.getElementById("landingHero");
  const heroText = document.getElementById("landingHeroText");
  const canvas = document.getElementById("landingNetworkCanvas");
  const miniNav = document.getElementById("landingMiniNav");
  const scrollBar = document.getElementById("landingScrollProgress");
  const layers = Array.from(document.querySelectorAll("#landingParallaxStage .p-layer"));

  let heroVisible = true;
  let paused = false;
  let rafId = null;
  let nodes = [];
  let cursor = { x: -999, y: -999 };
  const ctx = canvas ? canvas.getContext("2d") : null;

  function buildNodes() {
    if (!canvas) return;
    const count = isMobileViewport() ? 20 : 52;
    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 500;
    nodes = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.32,
      vy: (Math.random() - 0.5) * 0.32,
      r: 2.3 + Math.random() * 2.0,
      phase: Math.random() * Math.PI * 2,
      kind: i < Math.ceil(count * 0.14) ? "bot" : i < Math.ceil(count * 0.42) ? "Positif" : i < Math.ceil(count * 0.72) ? "Netral" : "Negatif",
    }));
  }

  function resizeCanvas() {
    if (!canvas || !hero) return;
    const r = hero.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(300, Math.floor(r.width * dpr));
    canvas.height = Math.max(300, Math.floor(r.height * dpr));
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildNodes();
  }

  function drawCanvas(ts) {
    if (!ctx || paused || !heroVisible || currentView !== "landing" || document.hidden) {
      rafId = null;
      return;
    }
    const w = canvas.clientWidth || 360;
    const h = canvas.clientHeight || 500;
    ctx.clearRect(0, 0, w, h);
    const lineRgb = currentTheme === "dark" ? "248,250,252" : "26,26,46";

    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (!REDUCED_MOTION) {
        n.x += n.vx; n.y += n.vy;
        if (n.x < 0 || n.x > w) n.vx *= -1;
        if (n.y < 0 || n.y > h) n.vy *= -1;
        const dx = cursor.x - n.x, dy = cursor.y - n.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14 && dist < 125) { n.x += (dx / dist) * 0.22; n.y += (dy / dist) * 0.22; }
      }
      for (let j = i + 1; j < nodes.length; j++) {
        const m = nodes[j];
        const d = Math.hypot(n.x - m.x, n.y - m.y);
        if (d < 105) {
          ctx.beginPath();
          ctx.strokeStyle = `rgba(${lineRgb}, ${(1 - d / 105) * 0.14})`;
          ctx.lineWidth = 1;
          ctx.moveTo(n.x, n.y); ctx.lineTo(m.x, m.y); ctx.stroke();
        }
      }
      const col = n.kind === "bot" || n.kind === "Negatif" ? "#E5604D" : n.kind === "Positif" ? "#2A9D8F" : "#6B8CAE";
      if (n.kind === "bot" && !REDUCED_MOTION) {
        const pulse = (Math.sin(ts * 0.004 + n.phase) + 1) * 0.5;
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r + 3 + pulse * 3.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(229,96,77,${(0.22 * (1 - pulse)).toFixed(3)})`;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.globalAlpha = n.kind === "bot" ? 0.85 : 0.48;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (!REDUCED_MOTION) rafId = requestAnimationFrame(drawCanvas);
  }

  function startCanvas() {
    if (!rafId && !paused && heroVisible && currentView === "landing" && !document.hidden) {
      rafId = requestAnimationFrame(drawCanvas);
    }
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) paused = true;
    else if (currentView === "landing") { paused = false; startCanvas(); }
  });

  if (hero) {
    hero.addEventListener("pointermove", (e) => {
      if (!canvas) return;
      const r = canvas.getBoundingClientRect();
      cursor.x = e.clientX - r.left; cursor.y = e.clientY - r.top;
    }, { passive: true });
    hero.addEventListener("pointerleave", () => { cursor.x = -999; cursor.y = -999; });

    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        heroVisible = entries[0]?.isIntersecting ?? false;
        layers.forEach((l) => l.classList.toggle("active-will-change", heroVisible && !REDUCED_MOTION && !isMobileViewport()));
        if (miniNav) miniNav.classList.toggle("visible", !heroVisible && currentView === "landing");
        if (heroVisible) startCanvas();
      }, { threshold: 0.05 }).observe(hero);
    }
  }

  let scrollQueued = false;
  window.addEventListener("scroll", () => {
    if (currentView !== "landing" || scrollQueued) return;
    scrollQueued = true;
    requestAnimationFrame(() => {
      scrollQueued = false;
      const y = window.scrollY || 0;
      const maxDoc = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      if (scrollBar) scrollBar.style.transform = `scaleX(${Math.min(1, y / maxDoc).toFixed(4)})`;

      if (!REDUCED_MOTION && heroVisible && !isMobileViewport()) {
        layers.forEach((l) => {
          const sp = parseFloat(l.dataset.speed || "0.2");
          l.style.transform = `translate3d(0, ${(y * sp).toFixed(1)}px, 0)`;
        });
        if (heroText) {
          const h = hero ? hero.offsetHeight : 700;
          const fade = Math.max(0, 1 - y / (h * 0.72));
          heroText.style.transform = `translate3d(0, ${(y * 0.14).toFixed(1)}px, 0)`;
          heroText.style.opacity = fade.toFixed(3);
        }
      }
    });
  }, { passive: true });

  const revealEls = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !REDUCED_MOTION) {
    const revIo = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add("is-visible"); revIo.unobserve(e.target); }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -8% 0px" });
    revealEls.forEach((el) => revIo.observe(el));
  } else {
    revealEls.forEach((el) => el.classList.add("is-visible"));
  }

  const stepCards = document.querySelectorAll("[data-scrolly-step]");
  if ("IntersectionObserver" in window && stepCards.length) {
    const scIo = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        const stepNum = e.target.dataset.scrollyStep;
        stepCards.forEach((c) => c.classList.toggle("active", c.dataset.scrollyStep === stepNum));
        document.querySelectorAll("[data-step-node]").forEach((n) => n.classList.toggle("active", n.dataset.stepNode === stepNum));
        const ind = document.getElementById("scrollyStepIndicator");
        if (ind) ind.textContent = `Langkah ${stepNum} / 4`;
      });
    }, { threshold: 0.5 });
    stepCards.forEach((c) => scIo.observe(c));
  }

  window.addEventListener("resize", resizeCanvas);
  resizeCanvas();
  startCanvas();

  return {
    pause() { paused = true; },
    resume() { paused = false; resizeCanvas(); startCanvas(); },
  };
})();

function syncLandingKpis() {
  const f1El = document.getElementById("landKpiF1");
  const mdlEl = document.getElementById("landKpiModel");
  const comEl = document.getElementById("landKpiComments");
  const comSub = document.getElementById("landKpiCommentsSub");
  const botEl = document.getElementById("landKpiBots");
  const botSub = document.getElementById("landKpiBotsSub");

  const activeM = availableModelsList.find((m) => m.name === selectedModelName) || availableModelsList[0];
  if (activeM && f1El) {
    animateCountUp(f1El, activeM.test_macro_f1, 4);
    if (mdlEl) mdlEl.textContent = activeM.name;
  }
  const totalCom = lastHybridData?.total_sebelum ?? (lastBatchSentData.length || null);
  if (totalCom != null && comEl) {
    animateCountUp(comEl, totalCom, 0);
    if (comSub) comSub.textContent = "Dari hasil pemrosesan terakhir pada sesi ini";
  }
  const totalBots = lastHybridData?.akun_bot_terdeteksi ?? lastAccountsSummary?.["Terindikasi Bot / Anomali"] ?? null;
  if (totalBots != null && botEl) {
    animateCountUp(botEl, totalBots, 0);
    if (botSub) botSub.textContent = "Indikasi awal dari Jalur A (Isolation Forest)";
  }
}

/* ==========================================================================
   MODUL: WEB WORKER PARSER & DROPZONE
   ========================================================================== */
function normColKey(s) {
  return String(s || "").trim().toLowerCase().replace(/^\ufeff/, "").replace(/[\s-]+/g, "_").replace(/^_+|_+$/g, "");
}

function detectColumnMappingClient(headers) {
  const normMap = new Map();
  headers.forEach((h) => { const n = normColKey(h); if (n && !normMap.has(n)) normMap.set(n, h); });
  const res = {};
  const used = new Set();
  for (const [canon, aliases] of Object.entries(COL_ALIASES)) {
    let hit = null;
    for (const al of aliases) {
      const na = normColKey(al);
      if (normMap.has(na) && !used.has(normMap.get(na))) { hit = normMap.get(na); break; }
    }
    if (!hit && canon === "Komentar") {
      for (const [nh, orig] of normMap.entries()) {
        if (!used.has(orig) && /komen|comment|text|teks|ulasan|review|pesan|opini|content|isi|post|tweet|caption|reply/.test(nh)) {
          hit = orig; break;
        }
      }
    }
    res[canon] = hit;
    if (hit) used.add(hit);
  }
  return res;
}

const WORKER_SOURCE = `
self.onmessage = async function(e) {
  const { id, filename, buffer } = e.data;
  try {
    const ext = (filename || "").toLowerCase();
    if (ext.endsWith(".xlsx")) {
      importScripts("https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js");
      const wb = self.XLSX.read(new Uint8Array(buffer), { type: "array", cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = self.XLSX.utils.sheet_to_json(ws, { defval: "", raw: false });
      const headers = rows.length ? Object.keys(rows[0]) : [];
      self.postMessage({ id, ok: true, headers, rows });
    } else {
      importScripts("https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js");
      const text = new TextDecoder("utf-8").decode(new Uint8Array(buffer));
      const parsed = self.Papa.parse(text, { header: true, skipEmptyLines: true });
      self.postMessage({ id, ok: true, headers: parsed.meta.fields || [], rows: parsed.data || [] });
    }
  } catch (err) {
    self.postMessage({ id, ok: false, error: err && err.message ? err.message : String(err) });
  }
};
`;

async function parseFileInWorker(file) {
  const buffer = await file.arrayBuffer();
  try {
    const blob = new Blob([WORKER_SOURCE], { type: "application/javascript" });
    const workerUrl = URL.createObjectURL(blob);
    const worker = new Worker(workerUrl);
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => { worker.terminate(); URL.revokeObjectURL(workerUrl); reject(new Error("Parsing file melebihi batas waktu.")); }, 45000);
      worker.onmessage = (ev) => {
        clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(workerUrl);
        if (ev.data.ok) resolve(ev.data); else reject(new Error(ev.data.error));
      };
      worker.onerror = (err) => { clearTimeout(timer); worker.terminate(); URL.revokeObjectURL(workerUrl); reject(new Error(err.message || "Worker error")); };
      worker.postMessage({ id: 1, filename: file.name, buffer }, [buffer]);
    });
  } catch (_) {
    if (file.name.toLowerCase().endsWith(".xlsx") && window.XLSX) {
      const wb = window.XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: "array", cellDates: true });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = window.XLSX.utils.sheet_to_json(ws, { defval: "", raw: false });
      return { headers: rows.length ? Object.keys(rows[0]) : [], rows };
    }
    if (window.Papa) {
      return await new Promise((resolve, reject) => {
        window.Papa.parse(file, {
          header: true, skipEmptyLines: true, worker: true,
          complete: (res) => resolve({ headers: res.meta.fields || [], rows: res.data || [] }),
          error: (err) => reject(err),
        });
      });
    }
    throw new Error("Gagal membaca berkas. Pastikan format CSV atau XLSX valid.");
  }
}

async function normalizeParsedRowsYielded(rawRows, colMap) {
  const out = [];
  const komKey = colMap.Komentar, platKey = colMap.Platform, userKey = colMap.Username, dateKey = colMap.Tanggal, srcKey = colMap.Source_ID;
  for (let i = 0; i < rawRows.length; i++) {
    const r = rawRows[i];
    const kom = String(r[komKey] ?? "").trim();
    if (!kom) continue;
    out.push({
      Platform: platKey ? (String(r[platKey] ?? "").trim() || "Umum") : "Umum",
      Source_ID: srcKey ? (String(r[srcKey] ?? "").trim() || "source_default") : "source_default",
      Tanggal: dateKey ? String(r[dateKey] ?? "").trim() : "",
      Username: userKey ? (String(r[userKey] ?? "").trim() || `user_${i + 1}`) : `user_${i + 1}`,
      Komentar: kom,
    });
    if (i > 0 && i % 500 === 0) await yieldToBrowser();
  }
  return out;
}

function rowsToCsvString(rows) {
  const headers = ["Platform", "Source_ID", "Tanggal", "Username", "Komentar"];
  const lines = [headers.join(",")];
  for (const r of rows) lines.push(headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(","));
  return lines.join("\n");
}

function chunkRowsByWholeAccount(rows, targetSize = 1400) {
  const byAcc = new Map();
  for (const r of rows) {
    const key = `${r.Platform} | ${r.Username}`;
    if (!byAcc.has(key)) byAcc.set(key, []);
    byAcc.get(key).push(r);
  }
  const chunks = [];
  let cur = [];
  for (const accRows of byAcc.values()) {
    if (cur.length > 0 && cur.length + accRows.length > targetSize) { chunks.push(cur); cur = []; }
    cur.push(...accRows);
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}

function initDropzone(dzId, cacheKey) {
  const dz = document.getElementById(dzId);
  if (!dz) return;
  const inp = document.getElementById(dz.dataset.fileInput);
  const actionBtn = document.getElementById(dz.dataset.actionBtn);
  const promptEl = dz.querySelector(".dz-prompt");
  const prevEl = dz.querySelector(".dz-preview");

  async function handleFileSelect(file) {
    if (!file) return;
    promptEl.innerHTML = `<span class="mini-spinner"></span> <span>Membaca <strong>${escapeHtml(file.name)}</strong> (${fmtBytes(file.size)})...</span>`;
    prevEl.classList.add("hidden");
    promptEl.classList.remove("hidden");
    if (actionBtn) actionBtn.disabled = true;

    try {
      const { headers, rows } = await parseFileInWorker(file);
      const colMap = detectColumnMappingClient(headers);
      const validKom = Boolean(colMap.Komentar);
      const normRows = validKom ? await normalizeParsedRowsYielded(rows, colMap) : [];

      parsedFilesCache[cacheKey] = validKom ? { file, headers, colMap, rows: normRows } : null;
      if (actionBtn) actionBtn.disabled = !validKom || !normRows.length;

      const pillsHtml = ["Komentar", "Username", "Platform", "Tanggal", "Source_ID"]
        .map((c) => {
          if (colMap[c]) return `<span class="col-pill ok">✓ ${c} (${escapeHtml(colMap[c])})</span>`;
          if (c === "Komentar") return `<span class="col-pill err">✕ ${c} (wajib)</span>`;
          return `<span class="col-pill miss">• ${c} (opsional)</span>`;
        })
        .join("");

      const previewSlice = normRows.slice(0, 5);
      const previewTableHtml = validKom && previewSlice.length
        ? `<div class="dz-mini-table-wrap"><table class="dz-mini-table">
            <thead><tr><th>Platform</th><th>Username</th><th>Tanggal</th><th>Komentar (Pratinjau 5 Baris)</th></tr></thead>
            <tbody>${previewSlice.map((r) => `<tr><td>${escapeHtml(r.Platform)}</td><td class="mono">${escapeHtml(r.Username)}</td><td class="mono">${escapeHtml(r.Tanggal || "-")}</td><td>${escapeHtml(r.Komentar)}</td></tr>`).join("")}</tbody>
          </table></div>`
        : `<p class="muted-sm" style="color:var(--neg-text)">Kolom teks komentar tidak ditemukan. Gunakan nama kolom seperti <code>Komentar</code>, <code>Comment</code>, <code>Text</code>, atau <code>Isi</code>.</p>`;

      prevEl.innerHTML = `
        <div class="dz-meta-bar">
          <span class="dz-file-badge"><i data-lucide="file-check-2"></i> ${escapeHtml(file.name)} • ${fmtBytes(file.size)} • ${fmtInt(normRows.length)} baris</span>
          <button type="button" class="btn-mini dz-change-btn">Ganti file</button>
        </div>
        <div class="dz-col-checks">${pillsHtml}</div>
        ${previewTableHtml}
      `;
      promptEl.classList.add("hidden");
      prevEl.classList.remove("hidden");
      prevEl.querySelector(".dz-change-btn").addEventListener("click", (ev) => { ev.stopPropagation(); inp.value = ""; inp.click(); });
      refreshIcons();
    } catch (err) {
      promptEl.innerHTML = `<i data-lucide="alert-circle" class="dz-icon" style="color:var(--neg)"></i><div><strong>Gagal membaca berkas:</strong> ${escapeHtml(err.message)}</div>`;
      refreshIcons();
    }
  }

  dz.addEventListener("click", (e) => { if (!e.target.closest(".dz-preview")) inp.click(); });
  dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } });
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
  dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("drag-over"); if (e.dataTransfer.files?.length) handleFileSelect(e.dataTransfer.files[0]); });
  inp.addEventListener("change", () => { if (inp.files?.length) handleFileSelect(inp.files[0]); });
}

initDropzone("dzBatch", "batch");
initDropzone("dzBot", "bot");
initDropzone("dzHybrid", "hybrid");

function createInlineJob(panelId, jobKey, title, stages, retryFn) {
  if (activeJobs[jobKey]) activeJobs[jobKey].abort();
  const controller = new AbortController();
  const startedAt = Date.now();
  let timedOut = false;
  let elapsedTimer = null;
  const panel = document.getElementById(panelId);

  const timeoutId = setTimeout(() => { timedOut = true; controller.abort(); }, 120000);
  let state = { pct: null, stageIdx: 0, detail: "Menyiapkan permintaan..." };

  function renderPanel(errMsg = null) {
    if (!panel) return;
    const elapsedSec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    let etaText = "";
    if (state.pct != null && state.pct >= 10 && state.pct < 100) {
      const remSec = Math.max(1, Math.round((elapsedSec / state.pct) * (100 - state.pct)));
      etaText = ` • Sisa ±${remSec} dtk`;
    }
    const pctLabel = state.pct != null ? `${fmtInt(state.pct)}%` : "Memproses";

    panel.innerHTML = `
      <div class="ip-top">
        <div class="ip-title"><span class="mini-spinner"></span> <span>${escapeHtml(title)}</span></div>
        <div class="mini-btn-row">
          <span class="ip-meta">${pctLabel} • ${elapsedSec} dtk${etaText}</span>
          ${!errMsg ? `<button type="button" class="btn-mini ip-cancel-btn"><i data-lucide="x"></i> Batalkan</button>` : ""}
        </div>
      </div>
      <div class="ip-steps">
        ${stages.map((st, i) => `<span class="ip-step ${i < state.stageIdx ? "done" : i === state.stageIdx ? "active" : ""}">${i < state.stageIdx ? "✓ " : ""}${escapeHtml(st)}</span>`).join("")}
      </div>
      <div class="ip-bar-track">
        ${state.pct != null
          ? `<div class="ip-bar-fill" style="transform:scaleX(${Math.min(1, Math.max(0.02, state.pct / 100)).toFixed(3)})"></div>`
          : `<div class="ip-bar-fill indeterminate"></div>`}
      </div>
      <p class="muted-sm mt-10">${escapeHtml(state.detail)}</p>
      ${errMsg ? `<div class="ip-error-row"><span>${escapeHtml(errMsg)}</span><button type="button" class="btn-primary btn-sm ip-retry-btn">Coba lagi</button></div>` : ""}
    `;
    panel.classList.remove("hidden");
    panel.querySelector(".ip-cancel-btn")?.addEventListener("click", () => controller.abort());
    panel.querySelector(".ip-retry-btn")?.addEventListener("click", () => { panel.classList.add("hidden"); retryFn(); });
    refreshIcons();
  }

  elapsedTimer = setInterval(() => renderPanel(), 1000);
  renderPanel();
  activeJobs[jobKey] = controller;

  return {
    signal: controller.signal,
    update(pct, stageIdx, detail) { state = { pct, stageIdx, detail }; renderPanel(); },
    fail(err) {
      clearTimeout(timeoutId); clearInterval(elapsedTimer); activeJobs[jobKey] = null;
      const msg = timedOut
        ? "Proses melebihi batas waktu 120 detik. Coba unggah berkas lebih kecil atau klik Coba lagi."
        : (err?.name === "AbortError" ? "Proses dibatalkan." : (err?.message || "Terjadi kesalahan saat memproses data."));
      renderPanel(msg);
    },
    finish() { clearTimeout(timeoutId); clearInterval(elapsedTimer); activeJobs[jobKey] = null; panel?.classList.add("hidden"); },
  };
}

/* ==========================================================================
   MODUL: TAB 1 — UJI 1 KOMENTAR, HEATMAP, GAUGE, RIWAYAT & BATCH CARD LIST
   ========================================================================== */
function computeDiceSimilarity(a, b) {
  const s1 = a.toLowerCase().trim(), s2 = b.toLowerCase().trim();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;
  if (s1.startsWith(s2) || s2.startsWith(s1)) return Math.min(s1.length, s2.length) / Math.max(s1.length, s2.length) >= 0.55 ? 0.9 : 0.6;
  const bigrams = (s) => { const m = new Map(); for (let i = 0; i < s.length - 1; i++) { const bg = s.slice(i, i + 2); m.set(bg, (m.get(bg) || 0) + 1); } return m; };
  const b1 = bigrams(s1), b2 = bigrams(s2);
  let inter = 0;
  b1.forEach((cnt, bg) => { if (b2.has(bg)) inter += Math.min(cnt, b2.get(bg)); });
  return (2 * inter) / Math.max(s1.length + s2.length - 2, 1);
}

function pushToHistory(data) {
  const now = Date.now();
  const entry = { ...data, _savedAt: now };

  if (analysisHistory.length > 0) {
    const top = analysisHistory[0];
    const within30s = now - (top._savedAt || 0) <= 30000;
    const sameModel = top.model_digunakan === entry.model_digunakan;
    const sim = computeDiceSimilarity(entry.teks_asli, top.teks_asli);
    if (sameModel && ((within30s && sim > 0.8) || entry.teks_asli.trim().toLowerCase() === top.teks_asli.trim().toLowerCase())) {
      analysisHistory[0] = entry;
      renderHistoryPanel();
      return;
    }
  }

  analysisHistory = analysisHistory.filter(
    (item) => !(item.teks_asli.trim().toLowerCase() === entry.teks_asli.trim().toLowerCase() && item.model_digunakan === entry.model_digunakan)
  );
  analysisHistory.unshift(entry);
  if (analysisHistory.length > 5) analysisHistory = analysisHistory.slice(0, 5);
  compareSelectedIdx.clear();
  document.getElementById("historyComparePanel").classList.add("hidden");
  renderHistoryPanel();
}

function renderHistoryPanel() {
  const listEl = document.getElementById("historyList");
  const countEl = document.getElementById("historyCount");
  const subLbl = document.getElementById("historySubLabel");
  const cmpBtn = document.getElementById("btnCompareHistory");

  countEl.textContent = `${analysisHistory.length} / 5`;
  subLbl.textContent = `Pilih 2 untuk dibandingkan (${compareSelectedIdx.size} dipilih)`;

  if (!analysisHistory.length) {
    listEl.innerHTML = `<div class="history-empty">Belum ada riwayat tersimpan. Klik Analisis atau selesai mengetik lalu pindah fokus.</div>`;
    cmpBtn.classList.add("hidden");
    return;
  }

  cmpBtn.classList.toggle("hidden", analysisHistory.length < 2);
  cmpBtn.disabled = compareSelectedIdx.size !== 2;
  cmpBtn.innerHTML = `<i data-lucide="columns-2"></i> Bandingkan (${compareSelectedIdx.size}/2)`;

  listEl.innerHTML = analysisHistory.map((item, idx) => {
    const checked = compareSelectedIdx.has(idx);
    const mdl = item.model_digunakan ? ` (${item.model_digunakan.split(" ")[0]})` : "";
    return `
      <div class="history-card-row ${checked ? "compare-picked" : ""}">
        <input type="checkbox" class="history-check" data-cmp-idx="${idx}" ${checked ? "checked" : ""} aria-label="Pilih komentar ini untuk dibandingkan" />
        <button type="button" class="history-main-btn" data-hist-load="${idx}">
          <span class="history-item-text">${escapeHtml(item.teks_asli)}<em style="color:var(--text-muted);font-size:0.74rem;">${escapeHtml(mdl)}</em></span>
          <span class="badge badge-${item.prediksi}">${item.prediksi} ${fmtPct(item.probabilitas[item.prediksi])}</span>
        </button>
        <button type="button" class="history-del-btn" data-hist-del="${idx}" aria-label="Hapus item riwayat"><i data-lucide="x"></i></button>
      </div>`;
  }).join("");

  listEl.querySelectorAll("[data-hist-load]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const item = analysisHistory[Number(btn.dataset.histLoad)];
      if (!item) return;
      document.getElementById("singleCommentInput").value = item.teks_asli;
      renderSingleResultView(item);
    });
  });
  listEl.querySelectorAll("[data-hist-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      analysisHistory.splice(Number(btn.dataset.histDel), 1);
      compareSelectedIdx.clear();
      document.getElementById("historyComparePanel").classList.add("hidden");
      renderHistoryPanel();
    });
  });
  listEl.querySelectorAll("[data-cmp-idx]").forEach((chk) => {
    chk.addEventListener("change", () => {
      const idx = Number(chk.dataset.cmpIdx);
      if (chk.checked) {
        if (compareSelectedIdx.size >= 2) compareSelectedIdx.delete([...compareSelectedIdx][0]);
        compareSelectedIdx.add(idx);
      } else {
        compareSelectedIdx.delete(idx);
      }
      renderHistoryPanel();
    });
  });
  refreshIcons();
}

document.getElementById("btnCompareHistory").addEventListener("click", () => {
  if (compareSelectedIdx.size !== 2) return;
  const [i1, i2] = [...compareSelectedIdx];
  const a = analysisHistory[i1], b = analysisHistory[i2];
  if (!a || !b) return;
  const panel = document.getElementById("historyComparePanel");
  panel.innerHTML = `
    <div class="sub-box-header" style="margin-bottom:4px;">
      <strong style="font-size:0.83rem;">Perbandingan 2 Hasil Terpilih</strong>
      <button type="button" class="btn-link-sm" id="btnCloseComparePanel">Tutup</button>
    </div>
    <div class="compare-2-grid">
      ${[a, b].map((x) => `
        <div class="compare-2-col">
          <div class="badge badge-${x.prediksi}" style="margin-bottom:5px;">${x.prediksi} ${fmtPct(x.probabilitas[x.prediksi])}</div>
          <div class="mono muted-sm" style="margin-bottom:4px;">${escapeHtml(x.model_digunakan || "Model Aktif")}</div>
          <div style="margin-bottom:6px;">"${escapeHtml(x.teks_asli.slice(0, 100))}${x.teks_asli.length > 100 ? "…" : ""}"</div>
          <div class="mono" style="font-size:0.75rem;">Pos ${fmtPct(x.probabilitas.Positif)} • Net ${fmtPct(x.probabilitas.Netral)} • Neg ${fmtPct(x.probabilitas.Negatif)}</div>
        </div>`).join("")}
    </div>
  `;
  panel.classList.remove("hidden");
  document.getElementById("btnCloseComparePanel").addEventListener("click", () => panel.classList.add("hidden"));
});

const singleInputEl = document.getElementById("singleCommentInput");
singleInputEl.addEventListener("input", (e) => {
  const val = e.target.value.trim();
  liveInputStableSince = Date.now();
  clearTimeout(livePredictTimer);
  if (!val) { resetSingleResultToEmpty(); return; }
  if (val.split(/\s+/).filter(Boolean).length >= 3) {
    livePredictTimer = setTimeout(() => executeSinglePrediction(val, { saveHistory: false, silent: true }), 500);
  }
});

singleInputEl.addEventListener("blur", () => {
  const val = singleInputEl.value.trim();
  if (!val || !lastSingleData) return;
  if (Date.now() - liveInputStableSince >= 2000 && lastSingleData.teks_asli.trim() === val) {
    pushToHistory(lastSingleData);
  }
});

singleInputEl.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    e.preventDefault();
    clearTimeout(livePredictTimer);
    executeSinglePrediction(singleInputEl.value.trim(), { saveHistory: true, silent: false });
  }
});

document.getElementById("btnPredictSingle").addEventListener("click", () => {
  clearTimeout(livePredictTimer);
  executeSinglePrediction(singleInputEl.value.trim(), { saveHistory: true, silent: false });
});

document.getElementById("btnRandomExample").addEventListener("click", () => {
  const cats = Object.keys(EXAMPLE_POOL);
  const cat = cats[Math.floor(Math.random() * cats.length)];
  const txt = EXAMPLE_POOL[cat][Math.floor(Math.random() * EXAMPLE_POOL[cat].length)];
  document.querySelectorAll("#tab-sentimen .quick-examples .btn-chip").forEach((b) => b.classList.toggle("active", b.dataset.cat === cat));
  const box = document.getElementById("examplePreviewBox");
  box.value = txt;
  autoSizeExampleBox();
  singleInputEl.value = txt;
  executeSinglePrediction(txt, { saveHistory: true, silent: true });
});

document.querySelectorAll("#tab-sentimen .quick-examples .btn-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#tab-sentimen .quick-examples .btn-chip").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const box = document.getElementById("examplePreviewBox");
    box.value = btn.dataset.example;
    autoSizeExampleBox();
    singleInputEl.value = btn.dataset.example;
    executeSinglePrediction(btn.dataset.example, { saveHistory: true, silent: true });
  });
});

document.getElementById("btnCopyExample").addEventListener("click", () => {
  const txt = document.getElementById("examplePreviewBox").value;
  singleInputEl.value = txt;
  executeSinglePrediction(txt, { saveHistory: true, silent: true });
});

function resetSingleResultToEmpty() {
  lastSingleData = null;
  lastProbValues = { Positif: 0, Netral: 0, Negatif: 0 };
  const heroCard = document.getElementById("verdictHeroCard");
  heroCard.classList.remove("verdict-Positif", "verdict-Negatif", "verdict-Netral");
  document.getElementById("singleResultInfo").innerHTML = "";
  document.getElementById("singleResultInfo").classList.add("hidden");
  document.getElementById("chartSinglePie").innerHTML = "";
  document.getElementById("chartSinglePie").classList.add("hidden");
  document.getElementById("verdictModePill").classList.add("hidden");
  document.getElementById("singleSkeleton").classList.add("hidden");
  document.getElementById("chartSingleEmpty").classList.remove("hidden");
}

document.getElementById("btnClearSingle").addEventListener("click", () => {
  const prevText = singleInputEl.value;
  const prevRes = lastSingleData;
  singleInputEl.value = "";
  resetSingleResultToEmpty();
  singleInputEl.focus();
  if (prevText.trim()) {
    showToast("Dibersihkan.", "info", () => { singleInputEl.value = prevText; if (prevRes) renderSingleResultView(prevRes); }, 5000);
  }
});

function buildWordHeatmapHtml(originalText, data) {
  const pred = data.prediksi;
  const weightMap = new Map();
  if (Array.isArray(data.kata_bobot) && data.kata_bobot.length) {
    data.kata_bobot.forEach((item) => {
      const cls = item.kelas || pred;
      String(item.kata).split(/[\s_]+/).forEach((tok) => {
        if (tok.length >= 2 && !["tandaseru", "tandatanya", "sarkasme", "negatif", "tolak"].includes(tok)) {
          weightMap.set(tok.toLowerCase(), { intensitas: item.intensitas || 0.5, skor: item.skor, kelas: cls });
        }
      });
    });
  } else if (Array.isArray(data.kata_kunci)) {
    data.kata_kunci.forEach((k) => {
      String(k).split(/[\s_]+/).forEach((tok) => { if (tok.length >= 2) weightMap.set(tok.toLowerCase(), { intensitas: 0.45, skor: null, kelas: pred }); });
    });
  }
  if (!weightMap.size) return escapeHtml(originalText);
  const keys = [...weightMap.keys()].sort((a, b) => b.length - a.length);
  const rx = new RegExp(`(${keys.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return String(originalText).split(rx).map((part) => {
    const info = weightMap.get(part.toLowerCase());
    if (!info) return escapeHtml(part);
    const alpha = (0.16 + info.intensitas * 0.36).toFixed(2);
    const tip = `Kata "${part}" mendorong ke ${info.kelas}${info.skor != null ? ` (bobot +${fmtDec(info.skor, 2)})` : ""}`;
    return `<mark class="kw-mark ${info.kelas}" style="--hm-alpha:${alpha}" tabindex="0" data-tip-text="${escapeHtml(tip)}">${escapeHtml(part)}</mark>`;
  }).join("");
}

function computeGaugeThresholdCoords(th) {
  const angle = Math.PI * (1 - Math.min(1, Math.max(0, th)));
  return {
    x1: (70 + 47 * Math.cos(angle)).toFixed(1), y1: (72 - 47 * Math.sin(angle)).toFixed(1),
    x2: (70 + 65 * Math.cos(angle)).toFixed(1), y2: (72 - 65 * Math.sin(angle)).toFixed(1),
  };
}

function updateGaugeThresholdVisual(th, confidence) {
  const line = document.getElementById("gaugeThreshLine");
  const statusTag = document.getElementById("verdictStatusTag");
  if (line) {
    const c = computeGaugeThresholdCoords(th);
    line.setAttribute("x1", c.x1); line.setAttribute("y1", c.y1);
    line.setAttribute("x2", c.x2); line.setAttribute("y2", c.y2);
  }
  if (statusTag) {
    const isLow = Number(confidence) < th;
    statusTag.className = `verdict-status-tag ${isLow ? "low-conf" : ""}`;
    statusTag.innerHTML = `<i data-lucide="${isLow ? "alert-circle" : "check-circle-2"}"></i><span>${isLow ? `Keyakinan Rendah (< ${fmtPct(th * 100)})` : "Keyakinan Memadai"}</span>`;
    refreshIcons();
  }
}

function renderSingleResultView(data) {
  const prevProbs = { ...lastProbValues };
  lastSingleData = data;
  tabDataReady["tab-sentimen"] = true;
  updateTabDoneIndicators();

  const heroCard = document.getElementById("verdictHeroCard");
  const resBox = document.getElementById("singleResultInfo");
  const probBox = document.getElementById("chartSinglePie");
  const modePill = document.getElementById("verdictModePill");

  document.getElementById("chartSingleEmpty").classList.add("hidden");
  document.getElementById("singleSkeleton").classList.add("hidden");

  const pred = data.prediksi;
  const probs = data.probabilitas;
  const th = getThreshold();
  const mainPct = Number(probs[pred] ?? data.confidence * 100);
  const isLow = Number(data.confidence) < th;

  heroCard.classList.remove("verdict-Positif", "verdict-Negatif", "verdict-Netral");
  heroCard.classList.add(`verdict-${pred}`);
  if (modePill) {
    modePill.textContent = data.model_digunakan ? `${data.model_digunakan} • ${data.catatan_analisis || ""}` : (data.catatan_analisis || "");
    modePill.classList.remove("hidden");
  }

  const arcLen = 175.93;
  const targetOffset = arcLen - (Math.min(100, Math.max(0, mainPct)) / 100) * arcLen;
  const thC = computeGaugeThresholdCoords(th);
  const icon = pred === "Positif" ? "thumbs-up" : pred === "Negatif" ? "alert-triangle" : "minus-circle";
  const snippet = data.teks_asli.length > 90 ? `${data.teks_asli.slice(0, 90)}…` : data.teks_asli;

  const kwHtml = data.kata_kunci?.length
    ? data.kata_kunci.map((k) => `<span class="kw-chip ${pred}">${escapeHtml(k)}</span>`).join("")
    : `<span class="muted-sm"><em>Tidak ada fitur kata kunci dominan</em></span>`;

  const clauseHtml = data.rincian_klausa?.length
    ? `<div class="clause-breakdown"><div class="clause-title">Rincian Analisis per Klausa (${data.rincian_klausa.length} segmen):</div>${data.rincian_klausa.map((c) => `<div class="clause-item"><span class="badge badge-${c.prediksi}">${c.prediksi} ${fmtPct(c.confidence_persen)}</span><span class="clause-role">[${escapeHtml(c.peran)}]</span><span class="clause-text">"${escapeHtml(c.teks)}"</span></div>`).join("")}</div>`
    : "";

  resBox.innerHTML = `
    <div class="verdict-headline-grid">
      <div>
        <div class="verdict-context-label">Hasil untuk: <strong>"${escapeHtml(snippet)}"</strong></div>
        <div class="verdict-label-big ${pred}"><i data-lucide="${icon}"></i><span>${escapeHtml(pred)}</span></div>
        <span id="verdictStatusTag" class="verdict-status-tag ${isLow ? "low-conf" : ""}">
          <i data-lucide="${isLow ? "alert-circle" : "check-circle-2"}"></i>
          <span>${isLow ? `Keyakinan Rendah (< ${fmtPct(th * 100)})` : "Keyakinan Memadai"}</span>
        </span>
      </div>
      <div class="gauge-box" aria-label="Tingkat keyakinan ${fmtPct(mainPct)}">
        <svg class="gauge-svg" viewBox="0 0 140 86">
          <path class="gauge-track" d="M 14 72 A 56 56 0 0 1 126 72" />
          <path id="verdictGaugeFill" class="gauge-fill ${pred}" d="M 14 72 A 56 56 0 0 1 126 72" stroke-dasharray="${arcLen}" stroke-dashoffset="${REDUCED_MOTION ? targetOffset : arcLen}" />
          <line id="gaugeThreshLine" class="gauge-thresh-line" x1="${thC.x1}" y1="${thC.y1}" x2="${thC.x2}" y2="${thC.y2}" />
          <text x="70" y="60" class="gauge-pct">${fmtPct(mainPct)}</text>
          <text x="70" y="75" class="gauge-caption">KEYAKINAN • BATAS ${fmtPct(th * 100)}</text>
        </svg>
      </div>
    </div>
    <div class="highlighted-quote-card">
      <div class="highlighted-quote-title">Heatmap Kontribusi Kata (Ketuk atau arahkan kursor pada sorotan)</div>
      <div>${buildWordHeatmapHtml(data.teks_asli, data)}</div>
    </div>
    <div class="kw-chips-wrap"><span class="muted-sm"><strong>Kata Kunci:</strong></span> ${kwHtml}</div>
    ${clauseHtml}
    <details class="prep-accordion"><summary><span>Hasil Preprocessing Teks</span><i data-lucide="chevron-down" style="width:15px;height:15px;"></i></summary><pre>${escapeHtml(data.teks_bersih || "(kosong)")}</pre></details>
  `;
  resBox.classList.remove("hidden");

  const ordered = [
    { key: "Positif", label: "Positif (Dukungan)", icon: "thumbs-up", val: Number(probs.Positif || 0) },
    { key: "Netral", label: "Netral (Informatif)", icon: "minus-circle", val: Number(probs.Netral || 0) },
    { key: "Negatif", label: "Negatif (Kritik / Sarkasme)", icon: "alert-triangle", val: Number(probs.Negatif || 0) },
  ];
  probBox.innerHTML = ordered.map((item) => `
    <div class="prob-bar-row" data-tip-text="${item.key}: ${fmtPct(item.val)}">
      <div class="prob-bar-head">
        <span class="prob-bar-name ${item.key}"><i data-lucide="${item.icon}"></i><span>${item.label}</span></span>
        <span class="mono" id="probNum_${item.key}">${fmtPct(prevProbs[item.key])}</span>
      </div>
      <div class="prob-bar-track" role="progressbar" aria-valuenow="${item.val}" aria-valuemin="0" aria-valuemax="100">
        <div class="prob-bar-fill ${item.key}" style="width:${REDUCED_MOTION ? item.val + "%" : prevProbs[item.key] + "%"}"></div>
      </div>
    </div>`).join("");
  probBox.classList.remove("hidden");
  refreshIcons();

  requestAnimationFrame(() => {
    const g = document.getElementById("verdictGaugeFill");
    if (g) g.style.strokeDashoffset = String(targetOffset);
    ordered.forEach((item) => {
      const b = probBox.querySelector(`.prob-bar-fill.${item.key}`);
      if (b) b.style.width = `${item.val}%`;
      animateNumberBetween(document.getElementById(`probNum_${item.key}`), prevProbs[item.key], item.val);
    });
  });
  lastProbValues = { Positif: Number(probs.Positif || 0), Netral: Number(probs.Netral || 0), Negatif: Number(probs.Negatif || 0) };
}

async function executeSinglePrediction(text, opts = { saveHistory: true, silent: false }) {
  if (!text) {
    resetSingleResultToEmpty();
    if (!opts.silent) showToast("Kotak input komentar masih kosong.", "error");
    return;
  }
  const livePill = document.getElementById("liveAnalyzeStatus");
  const btn = document.getElementById("btnPredictSingle");
  const skel = document.getElementById("singleSkeleton");

  if (opts.silent) livePill.classList.remove("hidden");
  else {
    btn.disabled = true;
    document.getElementById("chartSingleEmpty").classList.add("hidden");
    document.getElementById("singleResultInfo").classList.add("hidden");
    document.getElementById("chartSinglePie").classList.add("hidden");
    skel.classList.remove("hidden");
  }

  try {
    const res = await fetch("/api/predict/single", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, threshold: getThreshold(), model_name: selectedModelName }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Gagal memproses prediksi komentar.");
    renderSingleResultView(data);
    if (opts.saveHistory) pushToHistory(data);
    if (!opts.silent) showToast(`Prediksi: ${data.prediksi} (${fmtPct(data.probabilitas[data.prediksi])})`, "success", null, 2800);
  } catch (err) {
    if (!opts.silent) { resetSingleResultToEmpty(); showToast(err.message, "error"); }
  } finally {
    livePill.classList.add("hidden");
    if (!opts.silent) btn.disabled = false;
  }
}

// Batch Donut & Batch Table / Mobile Card List
function renderBatchDonut(meta) {
  lastBatchMeta = meta;
  const { Positif, Negatif, Netral } = meta.ringkasan;
  const total = meta.total;
  const tc = getThemeColors();
  const inst = getChartInstance("chartBatchSentPie");
  if (!inst) return;
  document.getElementById("chartBatchSentEmpty")?.classList.add("hidden");
  document.getElementById("btnToggleBatchChartTable")?.classList.remove("hidden");

  const narrow = isMobileViewport();
  inst.setOption({
    animationDuration: REDUCED_MOTION ? 0 : 450,
    tooltip: {
      ...getThemedTooltipBase(),
      trigger: "item",
      formatter: (p) => `<strong>${p.name}</strong><br/>Jumlah: <span class="mono">${fmtInt(p.value)}</span> (${fmtPct(p.percent)})`,
    },
    legend: { bottom: 0, textStyle: { color: tc.muted, fontSize: 12 } },
    series: [{
      type: "pie",
      radius: narrow ? ["42%", "66%"] : ["44%", "68%"],
      center: ["50%", "44%"],
      avoidLabelOverlap: true,
      itemStyle: { borderColor: tc.surface, borderWidth: 2 },
      label: {
        show: !narrow,
        color: tc.text,
        fontSize: 12,
        formatter: (p) => `${p.name}\n${fmtPct(p.percent)}`,
      },
      labelLine: { show: !narrow, length: 12, length2: 10 },
      data: [
        { name: "Positif", value: Positif, itemStyle: { color: SENTIMENT_COLORS.Positif } },
        { name: "Netral", value: Netral, itemStyle: { color: SENTIMENT_COLORS.Netral } },
        { name: "Negatif", value: Negatif, itemStyle: { color: SENTIMENT_COLORS.Negatif } },
      ],
    }],
  }, true);

  document.getElementById("batchChartAltTable").innerHTML = `
    <table><thead><tr><th>Sentimen</th><th>Jumlah</th><th>Proporsi</th></tr></thead>
    <tbody>
      ${["Positif", "Netral", "Negatif"].map((k) => {
        const v = meta.ringkasan[k] || 0;
        return `<tr><td><span class="badge badge-${k}">${k}</span></td><td class="mono">${fmtInt(v)}</td><td class="mono">${fmtPct(total ? (v / total) * 100 : 0)}</td></tr>`;
      }).join("")}
    </tbody></table>`;
}

document.getElementById("btnToggleBatchChartTable").addEventListener("click", (e) => {
  const btn = e.currentTarget;
  const showTbl = document.getElementById("batchChartAltTable").classList.contains("hidden");
  document.getElementById("batchChartAltTable").classList.toggle("hidden", !showTbl);
  document.getElementById("chartBatchSentPie").classList.toggle("hidden", showTbl);
  btn.setAttribute("aria-pressed", String(showTbl));
  btn.innerHTML = showTbl ? `<i data-lucide="pie-chart"></i> Lihat sebagai grafik` : `<i data-lucide="table"></i> Lihat sebagai tabel`;
  if (!showTbl) setTimeout(resizeAllCharts, 40);
  refreshIcons();
});

function renderBatchTable() {
  const emptyOutside = document.getElementById("batchDataEmptyState");
  const mobileCardsEl = document.getElementById("batchMobileCards");
  const tableWrapEl = document.getElementById("batchTableWrap");
  const pagBar = document.getElementById("batchPaginationBar");

  if (!lastBatchSentData.length) {
    emptyOutside.classList.remove("hidden");
    mobileCardsEl.classList.add("hidden");
    tableWrapEl.classList.add("hidden");
    pagBar.classList.add("hidden");
    return;
  }

  emptyOutside.classList.add("hidden");
  pagBar.classList.remove("hidden");

  let rows = lastBatchSentData;
  if (batchSentFilter !== "ALL") rows = rows.filter((r) => r.Prediksi_Sentimen === batchSentFilter);
  if (batchSearchQuery) {
    const q = batchSearchQuery.toLowerCase();
    rows = rows.filter((r) => String(r.Komentar).toLowerCase().includes(q) || String(r.Platform).toLowerCase().includes(q));
  }

  const { key, dir } = batchSortState;
  const mult = dir === "asc" ? 1 : -1;
  const sorted = [...rows].sort((a, b) => {
    const va = a[key], vb = b[key];
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * mult;
    return String(va ?? "").localeCompare(String(vb ?? ""), "id") * mult;
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length / BATCH_PAGE_SIZE));
  if (batchCurrentPage > totalPages) batchCurrentPage = totalPages;
  const start = (batchCurrentPage - 1) * BATCH_PAGE_SIZE;
  const pageItems = sorted.slice(start, start + BATCH_PAGE_SIZE);

  document.getElementById("batchPageInfo").textContent = sorted.length
    ? `Menampilkan ${fmtInt(start + 1)}–${fmtInt(start + pageItems.length)} dari ${fmtInt(sorted.length)} komentar`
    : "Tidak ada komentar yang cocok";
  document.getElementById("btnBatchPrev").disabled = batchCurrentPage <= 1;
  document.getElementById("btnBatchNext").disabled = batchCurrentPage >= totalPages;

  document.querySelectorAll("#tblBatchSent thead th[data-batch-sort]").forEach((th) => {
    const ind = th.querySelector(".sort-ind");
    if (ind) ind.textContent = th.dataset.batchSort === key ? (dir === "asc" ? "▲" : "▼") : "";
  });

  const th = getThreshold();
  const loadRowToSingle = (row) => {
    singleInputEl.value = row.Komentar;
    executeSinglePrediction(row.Komentar, { saveHistory: true, silent: false });
    document.getElementById("verdictHeroCard").scrollIntoView({ behavior: REDUCED_MOTION ? "auto" : "smooth", block: "nearest" });
  };

  if (isMobileViewport()) {
    tableWrapEl.classList.add("hidden");
    mobileCardsEl.classList.remove("hidden");
    if (!pageItems.length) {
      mobileCardsEl.innerHTML = `<div class="styled-empty-state"><p>Tidak ada komentar yang cocok dengan filter aktif.</p></div>`;
      return;
    }
    mobileCardsEl.innerHTML = pageItems.map((row, i) => {
      const isOk = row.Confidence >= th;
      const pct = row.Confidence * 100;
      const longTxt = row.Komentar.length > 110;
      return `
        <article class="m-data-card" tabindex="0" data-mb-idx="${i}">
          <div class="m-card-top">
            <span class="mono" style="font-size:0.78rem;font-weight:700;">${escapeHtml(row.Platform)}</span>
            <span class="badge badge-${row.Prediksi_Sentimen}">${row.Prediksi_Sentimen}</span>
          </div>
          <div>
            <div class="comment-clamp" id="mbc_${i}">${escapeHtml(row.Komentar)}</div>
            ${longTxt ? `<button type="button" class="expand-text-btn" data-expand-id="mbc_${i}">Selengkapnya</button>` : ""}
          </div>
          <div class="m-card-meta-row">
            <div style="flex:1;min-width:120px;">
              <div class="conf-mini-wrap">
                <span class="mono" style="font-size:0.76rem;">Keyakinan: ${fmtPct(pct)}</span>
                <div class="conf-mini-track"><div class="conf-mini-fill ${isOk ? "" : "low"}" style="width:${Math.min(100, pct).toFixed(1)}%"></div></div>
              </div>
            </div>
            <span class="status-icon-cell ${isOk ? "ok" : "low"}" style="width:auto;padding:4px 8px;gap:4px;font-size:0.75rem;font-weight:700;">
              <i data-lucide="${isOk ? "check-circle-2" : "alert-circle"}"></i>
              <span>${isOk ? "Memadai" : "Rendah"}</span>
            </span>
          </div>
        </article>`;
    }).join("");

    mobileCardsEl.querySelectorAll(".expand-text-btn").forEach((eb) => {
      eb.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const t = document.getElementById(eb.dataset.expandId);
        if (!t) return;
        const exp = t.classList.toggle("expanded");
        eb.textContent = exp ? "Ringkas" : "Selengkapnya";
      });
    });
    mobileCardsEl.querySelectorAll(".m-data-card").forEach((card) => {
      const row = pageItems[Number(card.dataset.mbIdx)];
      card.addEventListener("click", () => loadRowToSingle(row));
      card.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); loadRowToSingle(row); } });
    });
    refreshIcons();
    return;
  }

  // Desktop & Tablet Table
  mobileCardsEl.classList.add("hidden");
  tableWrapEl.classList.remove("hidden");
  const tbody = document.querySelector("#tblBatchSent tbody");
  if (!pageItems.length) {
    tbody.innerHTML = `<tr class="empty-row"><td colspan="5">Tidak ada komentar yang cocok.</td></tr>`;
    return;
  }

  tbody.innerHTML = pageItems.map((row, i) => {
    const isOk = row.Confidence >= th;
    const pct = row.Confidence * 100;
    const longTxt = row.Komentar.length > 110;
    const statusTip = isOk ? `Keyakinan Memadai (≥ ${fmtPct(th * 100)})` : `Keyakinan Rendah (< ${fmtPct(th * 100)}) — perlu tinjauan manual`;
    return `
      <tr class="clickable-row" tabindex="0" data-b-idx="${i}">
        <td>${escapeHtml(row.Platform)}</td>
        <td>
          <div class="comment-clamp" id="bc_${i}">${escapeHtml(row.Komentar)}</div>
          ${longTxt ? `<button type="button" class="expand-text-btn" data-expand-id="bc_${i}">Selengkapnya</button>` : ""}
        </td>
        <td><span class="badge badge-${row.Prediksi_Sentimen}">${row.Prediksi_Sentimen}</span></td>
        <td>
          <div class="conf-mini-wrap">
            <span class="mono" style="font-size:0.78rem;">${fmtPct(pct)}</span>
            <div class="conf-mini-track"><div class="conf-mini-fill ${isOk ? "" : "low"}" style="width:${Math.min(100, pct).toFixed(1)}%"></div></div>
          </div>
        </td>
        <td>
          <span class="status-icon-cell ${isOk ? "ok" : "low"}" tabindex="0" data-tip-text="${escapeHtml(statusTip)}" aria-label="${escapeHtml(statusTip)}">
            <i data-lucide="${isOk ? "check-circle-2" : "alert-circle"}"></i>
          </span>
        </td>
      </tr>`;
  }).join("");

  tbody.querySelectorAll(".expand-text-btn").forEach((eb) => {
    eb.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const target = document.getElementById(eb.dataset.expandId);
      if (!target) return;
      const expanded = target.classList.toggle("expanded");
      eb.textContent = expanded ? "Ringkas" : "Selengkapnya";
    });
  });

  tbody.querySelectorAll("tr.clickable-row").forEach((tr) => {
    const row = pageItems[Number(tr.dataset.bIdx)];
    tr.addEventListener("click", () => loadRowToSingle(row));
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); loadRowToSingle(row); } });
  });
  refreshIcons();
}

document.getElementById("batchSearchInput").addEventListener("input", (e) => { batchSearchQuery = e.target.value.trim(); batchCurrentPage = 1; renderBatchTable(); });
document.querySelectorAll("#batchSentFilterChips [data-batch-sent]").forEach((btn) => {
  btn.addEventListener("click", () => {
    batchSentFilter = btn.dataset.batchSent;
    batchCurrentPage = 1;
    document.querySelectorAll("#batchSentFilterChips [data-batch-sent]").forEach((b) => b.classList.toggle("active", b === btn));
    renderBatchTable();
  });
});
document.getElementById("batchMobileSortSelect").addEventListener("change", (e) => {
  const [k, d] = e.target.value.split(":");
  batchSortState = { key: k, dir: d };
  batchCurrentPage = 1;
  renderBatchTable();
});
document.querySelectorAll("#tblBatchSent thead th[data-batch-sort]").forEach((th) => {
  const act = () => {
    const k = th.dataset.batchSort;
    batchSortState = batchSortState.key === k ? { key: k, dir: batchSortState.dir === "asc" ? "desc" : "asc" } : { key: k, dir: "desc" };
    if (lastBatchSentData.length) renderBatchTable();
  };
  th.addEventListener("click", act);
  th.addEventListener("keydown", (e) => { if (e.key === "Enter") act(); });
});
document.getElementById("btnBatchPrev").addEventListener("click", () => { if (batchCurrentPage > 1) { batchCurrentPage--; renderBatchTable(); } });
document.getElementById("btnBatchNext").addEventListener("click", () => { batchCurrentPage++; renderBatchTable(); });

async function runBatchSentiment(useDemo, btnEl) {
  const cached = !useDemo ? parsedFilesCache.batch : null;
  if (!useDemo && !cached) { showToast("Unggah file CSV atau XLSX yang valid terlebih dahulu.", "error"); return; }

  const stages = ["Menyiapkan data", "Inferensi sentimen", "Agregasi ringkasan", "Selesai"];
  const job = createInlineJob("batchInlineProgress", "batch", "Memproses Analisis Sentimen Massal", stages, () => runBatchSentiment(useDemo, btnEl));
  if (btnEl) btnEl.disabled = true;

  try {
    let mergedRows = [];
    const ring = { Positif: 0, Negatif: 0, Netral: 0 };

    if (useDemo) {
      lastSharedSource = { kind: "demo" };
      job.update(null, 1, "Mengirim permintaan sampel demo proyek ke server...");
      const fd = new FormData();
      fd.append("threshold", getThreshold());
      fd.append("use_demo", "true");
      if (selectedModelName) fd.append("model_name", selectedModelName);
      const res = await fetch("/api/predict/batch", { method: "POST", body: fd, signal: job.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memproses demo sentimen.");
      mergedRows = data.data;
      Object.assign(ring, data.ringkasan);
    } else {
      lastSharedSource = { kind: "parsed", payload: cached };
      const allRows = cached.rows;
      const chunkSize = 1200;
      const totalChunks = Math.max(1, Math.ceil(allRows.length / chunkSize));

      for (let i = 0; i < totalChunks; i++) {
        const slice = allRows.slice(i * chunkSize, (i + 1) * chunkSize);
        const pct = Math.round((i / totalChunks) * 100);
        job.update(pct, 1, `Memproses batch ${i + 1} dari ${totalChunks} (${fmtInt(Math.min((i + 1) * chunkSize, allRows.length))} / ${fmtInt(allRows.length)} komentar)...`);
        const blob = new Blob([rowsToCsvString(slice)], { type: "text/csv;charset=utf-8" });
        const fd = new FormData();
        fd.append("threshold", getThreshold());
        fd.append("use_demo", "false");
        if (selectedModelName) fd.append("model_name", selectedModelName);
        fd.append("file", blob, "chunk.csv");
        const res = await fetch("/api/predict/batch", { method: "POST", body: fd, signal: job.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memproses chunk sentimen.");
        mergedRows.push(...data.data);
        ring.Positif += data.ringkasan.Positif || 0;
        ring.Negatif += data.ringkasan.Negatif || 0;
        ring.Netral += data.ringkasan.Netral || 0;
        await yieldToBrowser();
      }
    }

    job.update(100, 3, "Menyusun visualisasi dan daftar hasil...");
    lastBatchSentData = mergedRows;
    batchCurrentPage = 1;
    tabDataReady["tab-sentimen"] = true;
    updateTabDoneIndicators();
    document.getElementById("btnDownloadSentCsv").classList.remove("hidden");

    const sumEl = document.getElementById("batchSentSummary");
    sumEl.classList.remove("hidden");
    sumEl.innerHTML = `
      <div class="metric-card"><div class="metric-head"><span>Total Komentar</span><i data-lucide="messages-square"></i></div><div class="metric-value" data-cu="${mergedRows.length}">0</div></div>
      <div class="metric-card"><div class="metric-head"><span>Positif</span><i data-lucide="thumbs-up" style="color:var(--pos)"></i></div><div class="metric-value" style="color:var(--pos-text)" data-cu="${ring.Positif}">0</div></div>
      <div class="metric-card"><div class="metric-head"><span>Netral</span><i data-lucide="minus-circle" style="color:var(--net)"></i></div><div class="metric-value" style="color:var(--net-text)" data-cu="${ring.Netral}">0</div></div>
      <div class="metric-card"><div class="metric-head"><span>Negatif</span><i data-lucide="alert-triangle" style="color:var(--neg)"></i></div><div class="metric-value" style="color:var(--neg-text)" data-cu="${ring.Negatif}">0</div></div>
    `;
    sumEl.querySelectorAll("[data-cu]").forEach((el) => animateCountUp(el, Number(el.dataset.cu), 0));
    renderBatchDonut({ total: mergedRows.length, ringkasan: ring });
    renderBatchTable();
    syncLandingKpis();
    job.finish();
    showToast(`Selesai mengklasifikasikan ${fmtInt(mergedRows.length)} komentar.`, "success");
  } catch (err) {
    job.fail(err);
  } finally {
    if (btnEl) btnEl.disabled = !useDemo && !parsedFilesCache.batch;
  }
}

document.getElementById("btnBatchSentDemo").addEventListener("click", (e) => runBatchSentiment(true, e.currentTarget));
document.getElementById("btnBatchSentUpload").addEventListener("click", (e) => runBatchSentiment(false, e.currentTarget));
document.getElementById("btnDownloadSentCsv").addEventListener("click", () => downloadAsCsv(lastBatchSentData, "hasil_prediksi_sentimen.csv"));

/* ==========================================================================
   MODUL: TAB 2 — SCATTER (TOUCH-SAFE BRUSH), FUNNEL, CARD LIST & BOTTOM SHEET
   ========================================================================== */
function updateSimCounterAndLiveRisk() {
  const txt = document.getElementById("simComments").value;
  const lines = txt.split("\n").map((s) => s.trim()).filter(Boolean);
  document.getElementById("simCounterBadge").textContent = `${fmtInt(lines.length)} baris • ${fmtInt(txt.length)} karakter`;
  const lbl = document.getElementById("simRiskLabel");
  const bar = document.getElementById("simRiskFill");

  if (lines.length < 2) {
    lbl.textContent = "Tambahkan minimal 2 baris komentar";
    bar.style.width = "0%";
    bar.className = "prob-bar-fill Netral";
    return;
  }

  clearTimeout(simRiskTimer);
  lbl.textContent = "Mengevaluasi...";
  simRiskTimer = setTimeout(async () => {
    try {
      const res = await fetch("/api/accounts/screen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          platform: document.getElementById("simPlatform").value,
          username: document.getElementById("simUsername").value.trim() || "@akun_uji",
          interval_menit: parseInt(document.getElementById("simInterval").value || "1", 10),
          comments: lines,
          account_model_name: activeAccountModelName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.data?.length) return;
      const acc = data.data[0];
      const isBot = acc.Status_Akun === "Terindikasi Bot / Anomali";
      const score = acc.Skor_Anomali_IF ?? 0;
      const pct = Math.min(98, Math.max(10, Math.round(((score + 0.25) / 0.55) * 100)));
      lbl.textContent = `${isBot ? "Terindikasi Anomali" : "Aktif Normal"} (IF: ${fmtDec(score, 3)})`;
      bar.style.width = `${pct}%`;
      bar.className = `prob-bar-fill ${isBot ? "Negatif" : "Positif"}`;
    } catch (_) {}
  }, 500);
}

["simComments", "simInterval", "simPlatform", "simUsername"].forEach((id) => {
  document.getElementById(id).addEventListener("input", updateSimCounterAndLiveRisk);
});
document.getElementById("btnSimPresetBot").addEventListener("click", () => {
  document.getElementById("simPlatform").value = "YouTube";
  document.getElementById("simUsername").value = "@akun_repetitif_99";
  document.getElementById("simInterval").value = "1";
  document.getElementById("simComments").value = "Hoax ini berita tidak benar\nHoax ini berita tidak benar\nHoax ini berita tidak benar\nHoax ini berita tidak benar\nHoax ini berita tidak benar";
  updateSimCounterAndLiveRisk();
});
document.getElementById("btnSimPresetNormal").addEventListener("click", () => {
  document.getElementById("simPlatform").value = "YouTube";
  document.getElementById("simUsername").value = "@warga_diskusi";
  document.getElementById("simInterval").value = "180";
  document.getElementById("simComments").value = "Menarik sekali pembahasan podcast hari ini, perspektif hukumnya jelas.\nSetuju, semoga diskusi publik tetap fokus pada kinerja dan fakta ya.";
  updateSimCounterAndLiveRisk();
});

function renderAccountFunnel(summary) {
  if (!summary) return;
  const inst = getChartInstance("chartAccPie");
  if (!inst) return;
  const tc = getThemeColors();
  const total = summary.total_akun || 0;
  const single = summary["Data Tidak Cukup (1 Komentar)"] || 0;
  const norm = summary["Aktif Normal (>1 Komentar)"] || 0;
  const bot = summary["Terindikasi Bot / Anomali"] || 0;
  const multi = norm + bot;

  inst.setOption({
    animationDuration: REDUCED_MOTION ? 0 : 450,
    tooltip: {
      ...getThemedTooltipBase(),
      trigger: "axis",
      axisPointer: { type: "shadow" },
      formatter: (params) => {
        const lines = params
          .filter((p) => p.value > 0)
          .map((p) => `${p.marker} ${p.seriesName}: <strong>${fmtInt(p.value)}</strong> (${fmtPct(total ? (p.value / total) * 100 : 0)})`);
        return `<strong>${params[0]?.axisValue || ""}</strong><br/>${lines.join("<br/>")}`;
      },
    },
    grid: { top: 16, bottom: 78, left: 6, right: 16, containLabel: true },
    legend: {
      bottom: 2,
      left: "center",
      itemWidth: 11,
      itemHeight: 9,
      itemGap: 10,
      textStyle: { color: tc.muted, fontSize: 11 },
    },
    xAxis: {
      type: "value",
      minInterval: 1,
      splitNumber: 3,
      splitLine: { lineStyle: { color: tc.grid } },
      axisLabel: {
        color: tc.muted,
        fontSize: 11,
        margin: 10,
        hideOverlap: true,
        formatter: fmtAxisCompact,
      },
    },
    yAxis: {
      type: "category",
      inverse: true,
      data: ["1. Total Akun", "2. Kelayakan", "3. Hasil Filter"],
      axisLabel: { color: tc.text, fontSize: 12, fontWeight: 600 },
    },
    series: [
      { name: "Total", type: "bar", stack: "s", barMaxWidth: 26, itemStyle: { color: tc.accent, borderRadius: 4 }, data: [total, 0, 0] },
      { name: "1 Komen", type: "bar", stack: "s", barMaxWidth: 26, itemStyle: { color: ACCOUNT_COLORS["Data Tidak Cukup (1 Komentar)"] }, data: [0, single, 0] },
      { name: ">1 Komen", type: "bar", stack: "s", barMaxWidth: 26, itemStyle: { color: "#6B8CAE" }, data: [0, multi, 0] },
      { name: "Normal", type: "bar", stack: "s", barMaxWidth: 26, itemStyle: { color: ACCOUNT_COLORS["Aktif Normal (>1 Komentar)"] }, data: [0, 0, norm] },
      { name: "Anomali", type: "bar", stack: "s", barMaxWidth: 26, itemStyle: { color: ACCOUNT_COLORS["Terindikasi Bot / Anomali"] }, data: [0, 0, bot] },
    ],
  }, true);
}

function renderAccountsScatter() {
  const inst = getChartInstance("chartAccScatter");
  if (!inst || !lastAccountsData.length) return;
  const multi = lastAccountsData.filter((a) => a.Skor_Anomali_IF != null);
  const tc = getThemeColors();
  const threshOffset = (getThreshold() - 0.45) * 0.25;
  const narrow = isMobileViewport();

  const seenCoords = new Map();
  function makePoint(acc) {
    const cKey = `${acc.jumlah_komentar}|${acc.Skor_Anomali_IF.toFixed(3)}`;
    const count = seenCoords.get(cKey) || 0;
    seenCoords.set(cKey, count + 1);
    const jitterX = count === 0 ? 0 : (((count % 2 === 0 ? 1 : -1) * Math.min(0.24, Math.ceil(count / 2) * 0.06)));
    const isHov = acc.Account_ID === hoveredAccountId;
    const baseSize = Math.max(9, 9 + Math.round((acc.rasio_duplikasi || 0) * 13));
    return {
      value: [acc.jumlah_komentar + jitterX, acc.Skor_Anomali_IF, acc.rasio_duplikasi, acc.jumlah_komentar],
      accId: acc.Account_ID,
      username: acc.Username,
      platform: acc.Platform,
      status: acc.Status_Akun,
      symbolSize: isHov ? baseSize + 6 : baseSize,
      itemStyle: isHov ? { borderColor: tc.accent, borderWidth: 3 } : undefined,
    };
  }

  const botPts = multi.filter((a) => a.Status_Akun === "Terindikasi Bot / Anomali").map(makePoint);
  const normPts = multi.filter((a) => a.Status_Akun !== "Terindikasi Bot / Anomali").map(makePoint);

  inst.setOption({
    animationDuration: REDUCED_MOTION ? 0 : 400,
    tooltip: {
      ...getThemedTooltipBase(),
      trigger: "item",
      triggerOn: "mousemove|click",
      formatter: (p) => {
        const d = p.data;
        if (!d || !d.username) return "";
        return `<strong>${escapeHtml(d.username)}</strong> (${escapeHtml(d.platform)})<br/>Status: ${escapeHtml(d.status)}<br/>Jumlah Komentar: <span class="mono">${fmtInt(d.value[3])}</span><br/>Skor IF: <span class="mono">${fmtDec(d.value[1], 4)}</span><br/>Duplikasi: <span class="mono">${fmtPct(d.value[2] * 100)}</span>`;
      },
    },
    brush: { toolbox: ["rect"], xAxisIndex: 0, yAxisIndex: 0, brushStyle: { borderWidth: 1.5, color: "rgba(217,119,6,0.14)", borderColor: tc.accent } },
    toolbox: { show: false },
    grid: { top: 38, bottom: 48, left: narrow ? 58 : 76, right: 18 },
    legend: { top: 0, textStyle: { color: tc.muted, fontSize: 12 } },
    xAxis: {
      type: "value",
      name: "Jumlah Komentar",
      nameLocation: "middle",
      nameGap: 26,
      minInterval: 1,
      splitNumber: narrow ? 4 : 6,
      min: (v) => Math.max(1, Math.floor(v.min) - 0.5),
      axisLabel: { color: tc.muted, fontSize: 12, hideOverlap: true, formatter: (v) => (Number.isInteger(v) ? fmtInt(v) : "") },
      splitLine: { lineStyle: { color: tc.grid } },
    },
    yAxis: {
      type: "value",
      name: narrow ? "Skor IF (↑ janggal)" : "Skor IF (lebih tinggi = lebih janggal)",
      nameLocation: "middle",
      nameGap: narrow ? 42 : 56,
      axisLabel: { color: tc.muted, fontSize: 12, formatter: (v) => fmtDec(v, 2) },
      splitLine: { lineStyle: { color: tc.grid } },
    },
    series: [
      {
        name: "Terindikasi Anomali",
        type: "scatter",
        symbol: "diamond",
        itemStyle: { color: ACCOUNT_COLORS["Terindikasi Bot / Anomali"], opacity: 0.9 },
        data: botPts,
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { type: "dashed", color: tc.accent, width: 1.6 },
          label: { formatter: `Ambang (${fmtDec(threshOffset, 2)})`, color: tc.accent, fontSize: 12, position: "insideEndTop" },
          data: [{ yAxis: threshOffset }],
        },
      },
      {
        name: "Aktif Normal",
        type: "scatter",
        symbol: "circle",
        itemStyle: { color: ACCOUNT_COLORS["Aktif Normal (>1 Komentar)"], opacity: 0.85 },
        data: normPts,
      },
    ],
  }, true);

  // Di desktop aktifkan drag brush langsung; di mobile hanya aktif jika tombol "Pilih area" dinyalakan agar scroll halaman tidak terganggu
  const enableBrush = !narrow || mobileBrushActive;
  inst.dispatchAction({
    type: "takeGlobalCursor",
    key: enableBrush ? "brush" : undefined,
    brushOption: enableBrush ? { brushType: "rect", brushMode: "single" } : undefined,
  });

  inst.off("click");
  inst.on("click", (params) => {
    const accId = params.data?.accId;
    if (!accId) return;
    const acc = lastAccountsData.find((a) => a.Account_ID === accId);
    if (acc) { hoveredAccountId = accId; renderAccountsTable(); openAccountDrawer(acc); }
  });

  inst.off("brushEnd");
  inst.on("brushEnd", (params) => {
    const area = params.areas?.[0];
    if (!area || !area.coordRange) return;
    const [[xMin, xMax], [yMin, yMax]] = area.coordRange;
    const picked = new Set();
    multi.forEach((a) => {
      if (a.jumlah_komentar >= Math.floor(xMin) && a.jumlah_komentar <= Math.ceil(xMax) && a.Skor_Anomali_IF >= yMin && a.Skor_Anomali_IF <= yMax) {
        picked.add(a.Account_ID);
      }
    });
    if (picked.size) {
      accBrushSelectedIds = picked;
      document.getElementById("btnClearBrush").classList.remove("hidden");
      accCurrentPage = 1;
      renderAccountsTable();
      showToast(`${fmtInt(picked.size)} akun terpilih dari area scatter plot.`, "info", null, 2200);
    }
  });
}

document.getElementById("btnToggleMobileBrush").addEventListener("click", (e) => {
  mobileBrushActive = !mobileBrushActive;
  const btn = e.currentTarget;
  btn.setAttribute("aria-pressed", String(mobileBrushActive));
  btn.classList.toggle("active", mobileBrushActive);
  btn.innerHTML = mobileBrushActive ? `<i data-lucide="hand"></i> Selesai pilih` : `<i data-lucide="box-select"></i> Pilih area`;
  refreshIcons();
  renderAccountsScatter();
});

document.getElementById("btnClearBrush").addEventListener("click", () => {
  accBrushSelectedIds = null;
  mobileBrushActive = false;
  const mb = document.getElementById("btnToggleMobileBrush");
  if (mb) { mb.setAttribute("aria-pressed", "false"); mb.innerHTML = `<i data-lucide="box-select"></i> Pilih area`; }
  document.getElementById("btnClearBrush").classList.add("hidden");
  const inst = ECHARTS_MAP.get("chartAccScatter");
  if (inst && !inst.isDisposed()) inst.dispatchAction({ type: "brush", areas: [] });
  accCurrentPage = 1;
  renderAccountsTable();
  renderAccountsScatter();
  refreshIcons();
});

function setAccountStatusFilter(statusVal) {
  accFilterStatus = statusVal;
  accCurrentPage = 1;
  document.getElementById("chkOnlyFlagged").checked = statusVal === "Terindikasi Bot / Anomali";
  document.querySelectorAll("#accStatusChips [data-status-filter]").forEach((btn) => btn.classList.toggle("active", btn.dataset.statusFilter === statusVal));
  renderAccountsTable();
}

document.querySelectorAll("#accStatusChips [data-status-filter]").forEach((btn) => btn.addEventListener("click", () => setAccountStatusFilter(btn.dataset.statusFilter)));
document.getElementById("chkOnlyFlagged").addEventListener("change", (e) => setAccountStatusFilter(e.target.checked ? "Terindikasi Bot / Anomali" : "ALL"));
document.getElementById("accSearchInput").addEventListener("input", (e) => { accSearchQuery = e.target.value.trim().toLowerCase(); accCurrentPage = 1; renderAccountsTable(); });
document.getElementById("accPlatformFilter").addEventListener("change", (e) => { accFilterPlatform = e.target.value; accCurrentPage = 1; renderAccountsTable(); });
document.getElementById("accMobileSortSelect").addEventListener("change", (e) => {
  const [k, d] = e.target.value.split(":");
  accountSortState = { key: k, dir: d };
  accCurrentPage = 1;
  renderAccountsTable();
});
document.getElementById("btnAccPrevPage").addEventListener("click", () => { if (accCurrentPage > 1) { accCurrentPage--; renderAccountsTable(); } });
document.getElementById("btnAccNextPage").addEventListener("click", () => { accCurrentPage++; renderAccountsTable(); });

function renderAccountsTable() {
  let list = lastAccountsData;
  if (accBrushSelectedIds) list = list.filter((a) => accBrushSelectedIds.has(a.Account_ID));
  if (accFilterStatus !== "ALL") list = list.filter((a) => a.Status_Akun === accFilterStatus);
  if (accFilterPlatform !== "ALL") list = list.filter((a) => a.Platform === accFilterPlatform);
  if (accSearchQuery) list = list.filter((a) => String(a.Username).toLowerCase().includes(accSearchQuery));

  const { key, dir } = accountSortState;
  const mult = dir === "asc" ? 1 : -1;
  const sorted = [...list].sort((a, b) => {
    const va = a[key], vb = b[key];
    if (va == null) return 1; if (vb == null) return -1;
    if (typeof va === "number" && typeof vb === "number") return (va - vb) * mult;
    return String(va).localeCompare(String(vb), "id") * mult;
  });

  const totalPages = Math.max(1, Math.ceil(sorted.length / ACC_PAGE_SIZE));
  if (accCurrentPage > totalPages) accCurrentPage = totalPages;
  const start = (accCurrentPage - 1) * ACC_PAGE_SIZE;
  const pageItems = sorted.slice(start, start + ACC_PAGE_SIZE);

  document.getElementById("accPageInfo").textContent = sorted.length
    ? `Menampilkan ${fmtInt(start + 1)}–${fmtInt(start + pageItems.length)} dari ${fmtInt(sorted.length)} akun`
    : "Tidak ada akun yang cocok";
  document.getElementById("btnAccPrevPage").disabled = accCurrentPage <= 1;
  document.getElementById("btnAccNextPage").disabled = accCurrentPage >= totalPages;

  document.querySelectorAll("#tblAccounts thead th[data-sort]").forEach((th) => {
    const ind = th.querySelector(".sort-ind");
    if (ind) ind.textContent = th.dataset.sort === key ? (dir === "asc" ? "▲" : "▼") : "";
  });

  const scores = lastAccountsData.map((x) => x.Skor_Anomali_IF).filter((v) => v != null);
  const minS = scores.length ? Math.min(...scores) : -0.3, spanS = Math.max((scores.length ? Math.max(...scores) : 0.3) - minS, 0.05);

  const mobileCardsEl = document.getElementById("accountsMobileCards");
  const tableSecEl = document.getElementById("accountsTableSection");

  if (isMobileViewport()) {
    tableSecEl.classList.add("hidden");
    mobileCardsEl.classList.remove("hidden");
    if (!pageItems.length) {
      mobileCardsEl.innerHTML = `<div class="styled-empty-state"><p>Tidak ada akun yang cocok dengan filter aktif.</p></div>`;
      return;
    }
    mobileCardsEl.innerHTML = pageItems.map((a, i) => {
      const isBot = a.Status_Akun === "Terindikasi Bot / Anomali";
      const isNorm = a.Status_Akun === "Aktif Normal (>1 Komentar)";
      const badgeCls = isBot ? "badge-bot" : isNorm ? "badge-normal" : "badge-single";
      const pct = a.Skor_Anomali_IF != null ? Math.max(8, Math.min(100, ((a.Skor_Anomali_IF - minS) / spanS) * 100)) : 0;
      return `
        <article class="m-data-card" tabindex="0" data-macc-i="${i}">
          <div class="m-card-top">
            <span class="mono" style="font-weight:700;font-size:0.88rem;">${escapeHtml(a.Username)}${auditFlaggedAccounts.has(a.Account_ID) ? '<span class="audit-star">★</span>' : ""}</span>
            <span class="badge ${badgeCls}">${escapeHtml(a.Status_Akun)}</span>
          </div>
          <div class="m-card-meta-row">
            <span>${escapeHtml(a.Platform)} • <strong>${fmtInt(a.jumlah_komentar)}</strong> komen</span>
            <span>Duplikasi: <strong class="mono">${fmtPct(a.rasio_duplikasi * 100)}</strong></span>
          </div>
          <div class="m-card-meta-row">
            <div style="flex:1;min-width:130px;">
              <div class="if-spark-wrap">
                <span class="mono" style="font-size:0.78rem;">IF: ${a.Skor_Anomali_IF != null ? fmtDec(a.Skor_Anomali_IF, 4) : "-"}</span>
                ${a.Skor_Anomali_IF != null ? `<div class="if-spark-track"><div class="if-spark-fill ${isBot ? "anom" : ""}" style="width:${pct.toFixed(0)}%"></div></div>` : ""}
              </div>
            </div>
            <span style="font-size:0.76rem;">${escapeHtml(a.Sub_Profil_Perilaku)}</span>
          </div>
        </article>`;
    }).join("");

    mobileCardsEl.querySelectorAll(".m-data-card").forEach((card) => {
      const acc = pageItems[Number(card.dataset.maccI)];
      card.addEventListener("click", () => openAccountDrawer(acc));
      card.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); openAccountDrawer(acc); } });
    });
    return;
  }

  // Desktop & Tablet Table
  mobileCardsEl.classList.add("hidden");
  tableSecEl.classList.remove("hidden");
  const tbody = document.querySelector("#tblAccounts tbody");
  if (!pageItems.length) { tbody.innerHTML = `<tr class="empty-row"><td colspan="7">Tidak ada akun yang cocok dengan filter aktif.</td></tr>`; return; }

  tbody.innerHTML = pageItems.map((a, i) => {
    const isBot = a.Status_Akun === "Terindikasi Bot / Anomali";
    const isNorm = a.Status_Akun === "Aktif Normal (>1 Komentar)";
    const badgeCls = isBot ? "badge-bot" : isNorm ? "badge-normal" : "badge-single";
    const badgeIcon = isBot ? "alert-octagon" : isNorm ? "check-circle" : "help-circle";
    const scoreCell = a.Skor_Anomali_IF != null
      ? `<div class="if-spark-wrap"><span class="mono" style="min-width:56px;">${fmtDec(a.Skor_Anomali_IF, 4)}</span><div class="if-spark-track"><div class="if-spark-fill ${isBot ? "anom" : ""}" style="width:${Math.max(8, Math.min(100, ((a.Skor_Anomali_IF - minS) / spanS) * 100)).toFixed(0)}%"></div></div></div>`
      : `<span class="mono" style="color:var(--text-muted)">-</span>`;
    return `
      <tr class="clickable-row ${a.Account_ID === hoveredAccountId ? "row-highlighted" : ""}" tabindex="0" data-acc-i="${i}">
        <td>${escapeHtml(a.Platform)}</td>
        <td class="mono">${escapeHtml(a.Username)}${auditFlaggedAccounts.has(a.Account_ID) ? '<span class="audit-star" title="Ditandai audit manual">★</span>' : ""}</td>
        <td class="mono">${fmtInt(a.jumlah_komentar)}</td>
        <td class="mono">${fmtPct(a.rasio_duplikasi * 100)}</td>
        <td>${scoreCell}</td>
        <td><span class="badge ${badgeCls}"><i data-lucide="${badgeIcon}" style="width:13px;height:13px;"></i>${escapeHtml(a.Status_Akun)}</span></td>
        <td>${escapeHtml(a.Sub_Profil_Perilaku)}</td>
      </tr>`;
  }).join("");

  tbody.querySelectorAll("tr.clickable-row").forEach((tr) => {
    const acc = pageItems[Number(tr.dataset.accI)];
    tr.addEventListener("click", () => openAccountDrawer(acc));
    tr.addEventListener("mouseenter", () => { if (hoveredAccountId !== acc.Account_ID) { hoveredAccountId = acc.Account_ID; renderAccountsScatter(); } });
    tr.addEventListener("mouseleave", () => { if (hoveredAccountId === acc.Account_ID) { hoveredAccountId = null; renderAccountsScatter(); } });
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openAccountDrawer(acc); } });
  });
  refreshIcons();
}

document.querySelectorAll("#tblAccounts thead th[data-sort]").forEach((th) => {
  const act = () => {
    const k = th.dataset.sort;
    accountSortState = accountSortState.key === k ? { key: k, dir: accountSortState.dir === "asc" ? "desc" : "asc" } : { key: k, dir: "desc" };
    if (lastAccountsData.length) renderAccountsTable();
  };
  th.addEventListener("click", act);
  th.addEventListener("keydown", (e) => { if (e.key === "Enter") act(); });
});

function openAccountDrawer(acc) {
  document.getElementById("drawerPlatform").textContent = acc.Platform || "PLATFORM";
  document.getElementById("drawerAccountName").textContent = acc.Username || acc.Account_ID;
  const isFlagged = auditFlaggedAccounts.has(acc.Account_ID);
  const badgeCls = acc.Status_Akun === "Terindikasi Bot / Anomali" ? "badge-bot" : acc.Status_Akun === "Aktif Normal (>1 Komentar)" ? "badge-normal" : "badge-single";
  const dupPct = (acc.rasio_duplikasi || 0) * 100;
  const comments = acc.sampel_komentar || [];
  const explain = acc.Status_Akun === "Data Tidak Cukup (1 Komentar)"
    ? "Akun ini hanya menulis 1 komentar sehingga tidak memiliki pola pengulangan maupun jeda waktu untuk dievaluasi sebagai bot."
    : acc.Sub_Profil_Perilaku.includes("Repetitif")
    ? "Akun mengirim teks dengan tingkat kemiripan tinggi (pola copy-paste). Prioritaskan untuk audit manual."
    : acc.Status_Akun === "Terindikasi Bot / Anomali"
    ? "Aktivitas akun menyimpang secara statistik (volume tinggi, lintas thread, atau jeda sangat rapat) menurut Isolation Forest."
    : "Ritme komentar dan keragaman kosakata berada dalam rentang wajar pengguna organik.";

  document.getElementById("drawerBodyContent").innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
      <div><span class="badge ${badgeCls}">${escapeHtml(acc.Status_Akun)}</span> <span class="badge badge-Netral">${escapeHtml(acc.Sub_Profil_Perilaku)}</span></div>
      <button type="button" id="btnToggleAuditMark" class="${isFlagged ? "btn-primary" : "btn-outline"} btn-sm">
        <i data-lucide="${isFlagged ? "bookmark-check" : "bookmark"}"></i>
        <span>${isFlagged ? "Ditandai untuk audit" : "Tandai untuk audit manual"}</span>
      </button>
    </div>
    <div class="highlighted-quote-card" style="margin:0;"><div class="highlighted-quote-title">Penjelasan Profil (Bahasa Awam)</div><div style="font-size:0.86rem;">${escapeHtml(explain)}</div></div>
    <div><div class="prob-bar-head" style="margin-bottom:5px;"><span>Tingkat Duplikasi</span><span class="mono">${fmtPct(dupPct)}</span></div><div class="prob-bar-track"><div class="prob-bar-fill Negatif" style="width:${Math.min(100, dupPct).toFixed(1)}%"></div></div></div>
    <div class="drawer-stat-grid">
      <div class="drawer-stat"><div class="drawer-stat-lbl">Jumlah Komentar</div><div class="drawer-stat-val">${fmtInt(acc.jumlah_komentar)}</div></div>
      <div class="drawer-stat"><div class="drawer-stat-lbl">Skor Anomali IF</div><div class="drawer-stat-val">${acc.Skor_Anomali_IF != null ? fmtDec(acc.Skor_Anomali_IF, 4) : "-"}</div></div>
      <div class="drawer-stat"><div class="drawer-stat-lbl">Thread Unik</div><div class="drawer-stat-val">${fmtInt(acc.jumlah_source_unik)}</div></div>
      <div class="drawer-stat"><div class="drawer-stat-lbl">Frekuensi / Jam</div><div class="drawer-stat-val">${fmtDec(acc.frekuensi_per_jam, 2)}</div></div>
      <div class="drawer-stat"><div class="drawer-stat-lbl">Interval Rata-rata (Jam)</div><div class="drawer-stat-val">${fmtDec(acc.rata_interval_jam, 2)}</div></div>
      <div class="drawer-stat"><div class="drawer-stat-lbl">Keragaman Teks</div><div class="drawer-stat-val">${fmtPct((acc.keragaman_teks || 0) * 100)}</div></div>
    </div>
    <div><div class="highlighted-quote-title" style="margin-bottom:8px;">Daftar Komentar Akun (${fmtInt(comments.length)} sampel)</div>${comments.length ? `<div class="drawer-comment-list">${comments.map((c) => `<div class="drawer-comment-item">"${escapeHtml(c)}"</div>`).join("")}</div>` : `<p class="muted-sm">Tidak ada sampel komentar mentah.</p>`}</div>
  `;
  document.getElementById("btnToggleAuditMark").addEventListener("click", () => {
    if (auditFlaggedAccounts.has(acc.Account_ID)) auditFlaggedAccounts.delete(acc.Account_ID);
    else auditFlaggedAccounts.add(acc.Account_ID);
    document.getElementById("auditCounterVal").textContent = fmtInt(auditFlaggedAccounts.size);
    renderAccountsTable();
    openAccountDrawer(acc);
  });
  document.getElementById("accountDrawerBackdrop").classList.remove("hidden");
  document.getElementById("accountDrawer").classList.remove("hidden");
  setBodyScrollLocked(true);
  document.getElementById("btnCloseDrawer").focus();
  refreshIcons();
}

function closeAccountDrawer() {
  if (document.getElementById("accountDrawer").classList.contains("hidden")) return;
  document.getElementById("accountDrawer").classList.add("hidden");
  document.getElementById("accountDrawerBackdrop").classList.add("hidden");
  setBodyScrollLocked(false);
}
document.getElementById("btnCloseDrawer").addEventListener("click", closeAccountDrawer);
document.getElementById("accountDrawerBackdrop").addEventListener("click", closeAccountDrawer);

function handleAccountResponse(data) {
  lastAccountsData = data.data;
  lastAccountsSummary = data.ringkasan;
  accBrushSelectedIds = null;
  mobileBrushActive = false;
  accCurrentPage = 1;
  tabDataReady["tab-bot"] = true;
  updateTabDoneIndicators();

  document.getElementById("btnDownloadAccCsv").classList.remove("hidden");
  document.getElementById("accGlobalEmpty").classList.add("hidden");
  document.getElementById("accResultsArea").classList.remove("hidden");
  document.getElementById("btnClearBrush").classList.add("hidden");

  const r = data.ringkasan;
  const botCount = r["Terindikasi Bot / Anomali"] || 0;
  const normCount = r["Aktif Normal (>1 Komentar)"] || 0;
  const singleCount = r["Data Tidak Cukup (1 Komentar)"] || 0;

  document.getElementById("zeroAnomalyBanner").classList.toggle("hidden", botCount > 0);
  const noteEl = document.getElementById("unplottedSingleNote");
  if (singleCount > 0) {
    noteEl.innerHTML = `${fmtInt(singleCount)} akun 1 komentar tidak diplot <button type="button" class="btn-link-sm" id="btnFilterSingleQuick">Lihat daftar</button>`;
    noteEl.classList.remove("hidden");
    document.getElementById("btnFilterSingleQuick").addEventListener("click", () => setAccountStatusFilter("Data Tidak Cukup (1 Komentar)"));
  } else {
    noteEl.classList.add("hidden");
  }

  document.getElementById("cntStatusAll").textContent = fmtInt(r.total_akun);
  document.getElementById("cntStatusBot").textContent = fmtInt(botCount);
  document.getElementById("cntStatusNorm").textContent = fmtInt(normCount);
  document.getElementById("cntStatusSingle").textContent = fmtInt(singleCount);

  const platforms = [...new Set(lastAccountsData.map((a) => a.Platform))].sort();
  document.getElementById("accPlatformFilter").innerHTML = `<option value="ALL">Semua Platform</option>` + platforms.map((p) => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join("");
  accFilterPlatform = "ALL";

  const mRow = document.getElementById("accMetricsRow");
  mRow.classList.remove("hidden");
  mRow.innerHTML = `
    <div class="metric-card col-3"><div class="metric-head"><span>Total Akun Unik</span><i data-lucide="users"></i></div><div class="metric-value" data-cu="${r.total_akun}">0</div></div>
    <div class="metric-card col-3"><div class="metric-head"><span>Terindikasi Bot</span><i data-lucide="bot" style="color:var(--neg)"></i></div><div class="metric-value" style="color:var(--neg-text)" data-cu="${botCount}">0</div></div>
    <div class="metric-card col-3"><div class="metric-head"><span>Aktif Normal</span><i data-lucide="user-check" style="color:var(--pos)"></i></div><div class="metric-value" style="color:var(--pos-text)" data-cu="${normCount}">0</div></div>
    <div class="metric-card col-3"><div class="metric-head"><span>Data Tidak Cukup</span><i data-lucide="user-minus" style="color:var(--single-gray)"></i></div><div class="metric-value" style="color:var(--text-muted)" data-cu="${singleCount}">0</div></div>
  `;
  mRow.querySelectorAll("[data-cu]").forEach((el) => animateCountUp(el, Number(el.dataset.cu), 0));

  renderAccountsScatter();
  renderAccountFunnel(r);
  renderAccountsTable();
  syncLandingKpis();
}

async function runAccountScreening(mode, btnEl) {
  lastAccountRunMode = mode;
  const cached = mode === "upload" ? parsedFilesCache.bot : null;
  if (mode === "upload" && !cached) { showToast("Unggah file CSV atau XLSX yang valid terlebih dahulu.", "error"); return; }

  const stages = ["Membaca data", "Ekstraksi 8 fitur", "Isolation Forest", "K-Means", "Selesai"];
  const job = createInlineJob("botInlineProgress", "bot", "Menyaring Perilaku Akun (Jalur A)", stages, () => runAccountScreening(mode, btnEl));
  if (btnEl) btnEl.disabled = true;

  try {
    let accountsOut = [];
    const ring = { total_akun: 0, "Data Tidak Cukup (1 Komentar)": 0, "Aktif Normal (>1 Komentar)": 0, "Terindikasi Bot / Anomali": 0 };

    if (mode === "sim") {
      const comments = document.getElementById("simComments").value.split("\n").map((s) => s.trim()).filter(Boolean);
      if (comments.length < 2) throw new Error("Masukkan minimal 2 baris komentar untuk evaluasi simulasi.");
      job.update(null, 2, "Mengevaluasi akun simulasi dengan Isolation Forest...");
      const res = await fetch("/api/accounts/screen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: job.signal,
        body: JSON.stringify({
          platform: document.getElementById("simPlatform").value,
          username: document.getElementById("simUsername").value.trim() || "@akun_uji_coba",
          interval_menit: parseInt(document.getElementById("simInterval").value || "1", 10),
          comments,
          account_model_name: activeAccountModelName,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal mengevaluasi akun simulasi.");
      accountsOut = data.data;
      Object.assign(ring, data.ringkasan);
    } else if (mode === "demo") {
      lastSharedSource = { kind: "demo" };
      job.update(null, 2, "Menjalankan Isolation Forest + K-Means pada sampel demo proyek...");
      const fd = new FormData(); fd.append("use_demo", "true"); fd.append("account_model_name", activeAccountModelName);
      const res = await fetch("/api/accounts/screen", { method: "POST", body: fd, signal: job.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memproses demo akun.");
      accountsOut = data.data;
      Object.assign(ring, data.ringkasan);
    } else {
      lastSharedSource = { kind: "parsed", payload: cached };
      const chunks = chunkRowsByWholeAccount(cached.rows, 1500);
      for (let i = 0; i < chunks.length; i++) {
        job.update(Math.round((i / chunks.length) * 100), i === 0 ? 1 : 2, `Mengevaluasi grup akun batch ${i + 1} dari ${chunks.length}...`);
        const fd = new FormData();
        fd.append("use_demo", "false");
        fd.append("account_model_name", activeAccountModelName);
        fd.append("file", new Blob([rowsToCsvString(chunks[i])], { type: "text/csv;charset=utf-8" }), "acc_chunk.csv");
        const res = await fetch("/api/accounts/screen", { method: "POST", body: fd, signal: job.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memproses batch penyaringan akun.");
        accountsOut.push(...data.data);
        ring.total_akun += data.ringkasan.total_akun || 0;
        ring["Data Tidak Cukup (1 Komentar)"] += data.ringkasan["Data Tidak Cukup (1 Komentar)"] || 0;
        ring["Aktif Normal (>1 Komentar)"] += data.ringkasan["Aktif Normal (>1 Komentar)"] || 0;
        ring["Terindikasi Bot / Anomali"] += data.ringkasan["Terindikasi Bot / Anomali"] || 0;
        await yieldToBrowser();
      }
      accountsOut.sort((a, b) => (b.Skor_Anomali_IF ?? -999) - (a.Skor_Anomali_IF ?? -999));
    }

    job.update(100, 4, "Menyusun scatter plot dan daftar akun...");
    handleAccountResponse({ ringkasan: ring, data: accountsOut });
    job.finish();
    showToast(`Evaluasi selesai: ${fmtInt(ring["Terindikasi Bot / Anomali"])} akun terindikasi bot dari ${fmtInt(ring.total_akun)} akun.`, "success");
  } catch (err) {
    job.fail(err);
  } finally {
    if (btnEl) btnEl.disabled = mode === "upload" && !parsedFilesCache.bot;
  }
}

document.getElementById("btnAccDemo").addEventListener("click", (e) => runAccountScreening("demo", e.currentTarget));
document.getElementById("btnAccUpload").addEventListener("click", (e) => runAccountScreening("upload", e.currentTarget));
document.getElementById("btnAccSim").addEventListener("click", (e) => runAccountScreening("sim", e.currentTarget));
document.getElementById("btnDownloadAccCsv").addEventListener("click", () => downloadAsCsv(lastAccountsData, "hasil_penyaringan_akun.csv"));

/* ==========================================================================
   MODUL: TAB 3 — PAIRED 100% BAR, SLIDER, SANKEY/BAR & TREN (+ / - / RESET)
   ========================================================================== */
function renderPairedStackedBars(data) {
  const root = document.getElementById("pairedBarsRoot");
  if (!root) return;
  const classes = ["Positif", "Netral", "Negatif"];
  const totB = Math.max(data.total_sebelum, 1);
  const totA = Math.max(data.total_sesudah, 1);

  const pctB = classes.map((c) => ((data.sebelum[c] || 0) / totB) * 100);
  const pctA = classes.map((c) => ((data.sesudah[c] || 0) / totA) * 100);

  const W = 900, barX = 115, barW = 765;
  const yTop = 26, barH = 42, yBot = 128;

  let xB = barX, xA = barX;
  const segsB = [], segsA = [], ribbons = [];

  classes.forEach((cls, idx) => {
    const wB = (pctB[idx] / 100) * barW;
    const wA = (pctA[idx] / 100) * barW;
    const col = SENTIMENT_COLORS[cls];

    const dPath = `M ${xB.toFixed(1)} ${yTop + barH} L ${(xB + wB).toFixed(1)} ${yTop + barH} C ${(xB + wB).toFixed(1)} ${(yTop + barH + yBot) / 2}, ${(xA + wA).toFixed(1)} ${(yTop + barH + yBot) / 2}, ${(xA + wA).toFixed(1)} ${yBot} L ${xA.toFixed(1)} ${yBot} C ${xA.toFixed(1)} ${(yTop + barH + yBot) / 2}, ${xB.toFixed(1)} ${(yTop + barH + yBot) / 2}, ${xB.toFixed(1)} ${yTop + barH} Z`;
    ribbons.push(`<path d="${dPath}" fill="${col}" fill-opacity="0.20" stroke="${col}" stroke-opacity="0.45" stroke-width="1" />`);

    const tipB = `Sebelum • ${cls}: ${fmtInt(data.sebelum[cls])} (${fmtPct(pctB[idx])})`;
    const tipA = `Sesudah • ${cls}: ${fmtInt(data.sesudah[cls])} (${fmtPct(pctA[idx])})`;

    segsB.push(`<g data-tip-text="${escapeHtml(tipB)}"><rect x="${xB.toFixed(1)}" y="${yTop}" width="${Math.max(0, wB).toFixed(1)}" height="${barH}" fill="${col}" rx="3" />${wB > 58 ? `<text x="${(xB + wB / 2).toFixed(1)}" y="${yTop + 26}" text-anchor="middle" fill="#FFFFFF" font-size="13" font-weight="700" font-family="JetBrains Mono, monospace">${fmtPct(pctB[idx])}</text>` : ""}</g>`);
    segsA.push(`<g data-tip-text="${escapeHtml(tipA)}"><rect x="${xA.toFixed(1)}" y="${yBot}" width="${Math.max(0, wA).toFixed(1)}" height="${barH}" fill="${col}" rx="3" />${wA > 58 ? `<text x="${(xA + wA / 2).toFixed(1)}" y="${yBot + 26}" text-anchor="middle" fill="#FFFFFF" font-size="13" font-weight="700" font-family="JetBrains Mono, monospace">${fmtPct(pctA[idx])}</text>` : ""}</g>`);

    xB += wB; xA += wA;
  });

  const tc = getThemeColors();
  root.innerHTML = `
    <svg viewBox="0 0 ${W} 190" style="width:100%;height:auto;display:block;" role="img" aria-label="Perbandingan bar 100 persen sebelum dan sesudah penyaringan bot">
      <text x="4" y="${yTop + 18}" fill="${tc.text}" font-size="13" font-weight="700" font-family="Inter, sans-serif">Sebelum</text>
      <text x="4" y="${yTop + 34}" fill="${tc.muted}" font-size="11" font-family="JetBrains Mono, monospace">n = ${fmtInt(data.total_sebelum)}</text>
      <text x="4" y="${yBot + 18}" fill="${tc.text}" font-size="13" font-weight="700" font-family="Inter, sans-serif">Sesudah</text>
      <text x="4" y="${yBot + 34}" fill="${tc.muted}" font-size="11" font-family="JetBrains Mono, monospace">n = ${fmtInt(data.total_sesudah)}</text>
      ${ribbons.join("")}
      ${segsB.join("")}
      ${segsA.join("")}
    </svg>
    <div class="paired-legend">
      ${classes.map((c, idx) => `<span class="paired-legend-item"><span class="paired-swatch" style="background:${SENTIMENT_COLORS[c]}"></span><span>${c}: <span class="mono">${fmtPct(pctB[idx])} → ${fmtPct(pctA[idx])}</span></span></span>`).join("")}
    </div>
  `;
}

function renderSolidDonutECharts(domId, countsObj) {
  const inst = getChartInstance(domId);
  if (!inst) return;
  const tc = getThemeColors();
  const narrow = isMobileViewport();
  inst.setOption({
    animationDuration: REDUCED_MOTION ? 0 : 420,
    tooltip: {
      ...getThemedTooltipBase(),
      trigger: "item",
      formatter: (p) => `<strong>${p.name}</strong><br/>Jumlah: <span class="mono">${fmtInt(p.value)}</span> (${fmtPct(p.percent)})`,
    },
    legend: { bottom: 0, textStyle: { color: tc.muted, fontSize: 12 } },
    series: [{
      type: "pie",
      radius: ["44%", "68%"],
      center: ["50%", "44%"],
      itemStyle: { borderColor: tc.surface, borderWidth: 2 },
      label: { show: !narrow, color: tc.text, fontSize: 12, formatter: (p) => `${p.name}: ${fmtPct(p.percent)}` },
      labelLine: { show: !narrow, length: 12, length2: 10 },
      data: [
        { name: "Positif", value: countsObj.Positif || 0, itemStyle: { color: SENTIMENT_COLORS.Positif } },
        { name: "Netral", value: countsObj.Netral || 0, itemStyle: { color: SENTIMENT_COLORS.Netral } },
        { name: "Negatif", value: countsObj.Negatif || 0, itemStyle: { color: SENTIMENT_COLORS.Negatif } },
      ],
    }],
  }, true);
}

const compareRangeInput = document.getElementById("compareRangeInput");
const compareSliderHandle = document.getElementById("compareSliderHandle");
function updateBeforeAfterSplit(val) {
  const pct = Math.min(95, Math.max(5, Number(val)));
  compareRangeInput.value = String(pct);
  document.getElementById("comparePaneAfter").style.clipPath = `inset(0 0 0 ${pct}%)`;
  document.getElementById("compareDivider").style.left = `${pct}%`;
  compareSliderHandle.style.left = `${pct}%`;
  compareSliderHandle.setAttribute("aria-valuenow", String(Math.round(pct)));
}
compareRangeInput.addEventListener("input", (e) => updateBeforeAfterSplit(e.target.value));
compareSliderHandle.addEventListener("keydown", (e) => {
  const cur = Number(compareRangeInput.value);
  if (e.key === "ArrowLeft") { e.preventDefault(); updateBeforeAfterSplit(cur - 5); }
  else if (e.key === "ArrowRight") { e.preventDefault(); updateBeforeAfterSplit(cur + 5); }
  else if (e.key === "Home") { e.preventDefault(); updateBeforeAfterSplit(5); }
  else if (e.key === "End") { e.preventDefault(); updateBeforeAfterSplit(95); }
});

function setHybridViewMode(mode) {
  hybridViewMode = mode;
  document.getElementById("btnModeCompare").classList.toggle("active", mode === "compare");
  document.getElementById("btnModeSlider").classList.toggle("active", mode === "slider");
  document.getElementById("btnModeBefore").classList.toggle("active", mode === "before");
  document.getElementById("btnModeAfter").classList.toggle("active", mode === "after");

  document.getElementById("hybridPairedStage").classList.toggle("hidden", mode !== "compare");
  document.getElementById("hybridCompareStage").classList.toggle("hidden", mode !== "slider");
  document.getElementById("hybridMorphStage").classList.toggle("hidden", mode !== "before" && mode !== "after");
  document.getElementById("hybridChartAltTable").classList.add("hidden");
  document.getElementById("btnToggleHybridChartTable").setAttribute("aria-pressed", "false");

  if (lastHybridData) {
    if (mode === "compare") renderPairedStackedBars(lastHybridData);
    else if (mode === "slider") {
      renderSolidDonutECharts("chartHybridBefore", lastHybridData.sebelum);
      renderSolidDonutECharts("chartHybridAfter", lastHybridData.sesudah);
      updateBeforeAfterSplit(compareRangeInput.value);
    } else if (mode === "before") renderSolidDonutECharts("chartHybridMorph", lastHybridData.sebelum);
    else renderSolidDonutECharts("chartHybridMorph", lastHybridData.sesudah);
  }
  setTimeout(resizeAllCharts, 60);
}

document.getElementById("btnModeCompare").addEventListener("click", () => setHybridViewMode("compare"));
document.getElementById("btnModeSlider").addEventListener("click", () => setHybridViewMode("slider"));
document.getElementById("btnModeBefore").addEventListener("click", () => setHybridViewMode("before"));
document.getElementById("btnModeAfter").addEventListener("click", () => setHybridViewMode("after"));

document.getElementById("btnToggleHybridChartTable").addEventListener("click", (e) => {
  const tbl = document.getElementById("hybridChartAltTable");
  const show = tbl.classList.contains("hidden");
  tbl.classList.toggle("hidden", !show);
  e.currentTarget.setAttribute("aria-pressed", String(show));
  e.currentTarget.innerHTML = show ? `<i data-lucide="bar-chart-2"></i> Sembunyikan tabel` : `<i data-lucide="table"></i> Lihat sebagai tabel`;
  refreshIcons();
});

function renderHybridFlow(data) {
  const inst = getChartInstance("chartHybridFlow");
  if (!inst) return;
  const tc = getThemeColors();
  const tot = Math.max(data.total_sebelum, 1);
  const pctOf = (v) => fmtPct((v / tot) * 100);
  const isNarrow = window.innerWidth < 720;

  document.getElementById("sankeyModeHint").textContent = isNarrow
    ? "Tampilan bar bertingkat responsif"
    : "Arahkan kursor untuk menyorot satu alur penyaringan";

  if (isNarrow) {
    inst.setOption({
      animationDuration: REDUCED_MOTION ? 0 : 450,
      tooltip: {
        ...getThemedTooltipBase(),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params) => {
          const items = params.filter((p) => p.value > 0).map((p) => `${p.marker} ${p.seriesName}: <strong>${fmtInt(p.value)}</strong> (${pctOf(p.value)})`);
          return `<strong>${params[0]?.axisValue}</strong><br/>${items.join("<br/>")}`;
        },
      },
      grid: { top: 14, bottom: 78, left: 6, right: 16, containLabel: true },
      legend: { bottom: 2, left: "center", itemWidth: 11, itemHeight: 9, itemGap: 8, textStyle: { color: tc.muted, fontSize: 11 } },
      xAxis: { type: "value", minInterval: 1, splitNumber: 3, splitLine: { lineStyle: { color: tc.grid } }, axisLabel: { color: tc.muted, fontSize: 11, margin: 10, hideOverlap: true, formatter: fmtAxisCompact } },
      yAxis: { type: "category", inverse: true, data: ["1. Total", "2. Filter", "3. Bersih"], axisLabel: { color: tc.text, fontSize: 12, fontWeight: 600 } },
      series: [
        { name: "Total Komentar", type: "bar", stack: "f", barMaxWidth: 28, itemStyle: { color: tc.accent, borderRadius: 4 }, data: [data.total_sebelum, 0, 0] },
        { name: "Akun bot dikeluarkan", type: "bar", stack: "f", barMaxWidth: 28, itemStyle: { color: SENTIMENT_COLORS.Negatif }, data: [0, data.komentar_bot_disaring, 0] },
        { name: "Dianalisis", type: "bar", stack: "f", barMaxWidth: 28, itemStyle: { color: SENTIMENT_COLORS.Positif }, data: [0, data.total_sesudah, 0] },
        { name: "Positif", type: "bar", stack: "f", barMaxWidth: 28, itemStyle: { color: SENTIMENT_COLORS.Positif }, data: [0, 0, data.sesudah.Positif] },
        { name: "Netral", type: "bar", stack: "f", barMaxWidth: 28, itemStyle: { color: SENTIMENT_COLORS.Netral }, data: [0, 0, data.sesudah.Netral] },
        { name: "Negatif", type: "bar", stack: "f", barMaxWidth: 28, itemStyle: { color: SENTIMENT_COLORS.Negatif }, data: [0, 0, data.sesudah.Negatif] },
      ],
    }, true);
    return;
  }

  const nodeCounts = {
    "Total Komentar": data.total_sebelum,
    "Komentar Dianalisis": data.total_sesudah,
    "Akun bot dikeluarkan": data.komentar_bot_disaring,
    "Netral": data.sesudah.Netral,
    "Negatif": data.sesudah.Negatif,
    "Positif": data.sesudah.Positif,
  };

  const sankeyNodes = [
    { name: "Total Komentar", itemStyle: { color: tc.accent }, label: { position: "right" } },
    { name: "Komentar Dianalisis", itemStyle: { color: SENTIMENT_COLORS.Positif }, label: { position: "right" } },
    { name: "Akun bot dikeluarkan", itemStyle: { color: SENTIMENT_COLORS.Negatif }, label: { position: "left" } },
    { name: "Netral", itemStyle: { color: SENTIMENT_COLORS.Netral }, label: { position: "left" } },
    { name: "Negatif", itemStyle: { color: SENTIMENT_COLORS.Negatif }, label: { position: "left" } },
    { name: "Positif", itemStyle: { color: SENTIMENT_COLORS.Positif }, label: { position: "left" } },
  ];

  const minVisual = Math.max(1, Math.round(tot * 0.015));
  const rawLinks = [
    { source: "Total Komentar", target: "Komentar Dianalisis", real: data.total_sesudah },
    { source: "Total Komentar", target: "Akun bot dikeluarkan", real: data.komentar_bot_disaring },
    { source: "Komentar Dianalisis", target: "Netral", real: data.sesudah.Netral },
    { source: "Komentar Dianalisis", target: "Negatif", real: data.sesudah.Negatif },
    { source: "Komentar Dianalisis", target: "Positif", real: data.sesudah.Positif },
  ].filter((l) => l.real > 0).map((l) => ({
    source: l.source,
    target: l.target,
    value: Math.max(l.real, minVisual),
    realValue: l.real,
  }));

  inst.setOption({
    animationDuration: REDUCED_MOTION ? 0 : 500,
    tooltip: {
      ...getThemedTooltipBase(),
      trigger: "item",
      formatter: (p) => {
        if (p.dataType === "edge") {
          const rv = p.data.realValue ?? p.data.value;
          return `<strong>${p.data.source} → ${p.data.target}</strong><br/>Jumlah: <span class="mono">${fmtInt(rv)}</span> komentar (${pctOf(rv)})`;
        }
        const nv = nodeCounts[p.name] ?? p.value;
        return `<strong>${p.name}</strong><br/>Jumlah: <span class="mono">${fmtInt(nv)}</span> komentar (${pctOf(nv)})`;
      },
    },
    series: [{
      type: "sankey",
      left: 16, right: 16, top: 18, bottom: 18,
      nodeWidth: 14, nodeGap: 26, layoutIterations: 0, draggable: false,
      emphasis: { focus: "adjacency" },
      lineStyle: { color: "gradient", curveness: 0.5, opacity: 0.35 },
      label: {
        show: true, color: tc.text, fontSize: 12, fontWeight: 600, lineHeight: 16,
        textBorderColor: tc.halo, textBorderWidth: 3.5,
        formatter: (p) => `${p.name}\n${fmtInt(nodeCounts[p.name] ?? 0)} (${pctOf(nodeCounts[p.name] ?? 0)})`,
      },
      data: sankeyNodes,
      links: rawLinks,
    }],
  }, true);
}

function formatBucketLabel(key, gran) {
  const [y, m, d] = key.split("-");
  const mName = MONTHS_ID[Math.max(0, parseInt(m, 10) - 1)] || m;
  const yy = `'${String(y).slice(-2)}`;
  if (gran === "month") return `${mName} ${yy}`;
  return `${parseInt(d, 10)} ${mName} ${yy}`;
}

function getWeekStartKey(dateStr) {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  const day = dt.getUTCDay();
  dt.setUTCDate(dt.getUTCDate() + (day === 0 ? -6 : 1 - day));
  return dt.toISOString().slice(0, 10);
}

function buildTrendBuckets(data, requestedGran) {
  const rawDaily = data.tren_tanggal || [];
  if (!rawDaily.length) return { gran: "day", buckets: [] };

  let gran = requestedGran;
  if (gran === "auto") {
    const first = new Date(`${rawDaily[0].tanggal}T00:00:00Z`);
    const last = new Date(`${rawDaily[rawDaily.length - 1].tanggal}T00:00:00Z`);
    const spanDays = Math.max(1, (last - first) / 86400000);
    if (spanDays > 180) gran = "month";
    else if (spanDays > 45) gran = "week";
    else gran = "day";
  }

  const agg = new Map();
  const useCompact = Array.isArray(data.per_komentar_ringkas) && data.per_komentar_ringkas.some((r) => r.t);

  if (useCompact) {
    for (const r of data.per_komentar_ringkas) {
      if (!r.t) continue;
      const k = gran === "month" ? `${r.t.slice(0, 7)}-01` : gran === "week" ? getWeekStartKey(r.t) : r.t;
      if (!agg.has(k)) agg.set(k, { key: k, bTot: 0, bNeg: 0, aTot: 0, aNeg: 0 });
      const b = agg.get(k);
      b.bTot++;
      if (r.s === "Negatif") b.bNeg++;
      if (!r.b) { b.aTot++; if (r.s === "Negatif") b.aNeg++; }
    }
  } else {
    for (const r of rawDaily) {
      const k = gran === "month" ? `${r.tanggal.slice(0, 7)}-01` : gran === "week" ? getWeekStartKey(r.tanggal) : r.tanggal;
      if (!agg.has(k)) agg.set(k, { key: k, bTot: 0, bNeg: 0, aTot: 0, aNeg: 0 });
      const b = agg.get(k);
      b.bTot += r.sebelum_total;
      b.bNeg += Math.round((r.sebelum_neg_pct / 100) * r.sebelum_total);
      b.aTot += r.sesudah_total;
      b.aNeg += Math.round((r.sesudah_neg_pct / 100) * r.sesudah_total);
    }
  }

  const buckets = [...agg.values()]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((b) => ({
      key: b.key,
      label: formatBucketLabel(b.key, gran),
      nBefore: b.bTot,
      nAfter: b.aTot,
      beforePct: b.bTot ? (b.bNeg / b.bTot) * 100 : null,
      afterPct: b.aTot ? (b.aNeg / b.aTot) * 100 : null,
      smallSample: b.bTot < 10 || b.aTot < 10,
    }));

  return { gran, buckets };
}

function renderHybridTrend(data) {
  const emptyEl = document.getElementById("hybridTrendEmpty");
  const domEl = document.getElementById("chartHybridTrend");
  const { gran, buckets } = buildTrendBuckets(data, trendGranularity);

  if (buckets.length < 2) {
    emptyEl.classList.remove("hidden");
    domEl.classList.add("hidden");
    return;
  }
  emptyEl.classList.add("hidden");
  domEl.classList.remove("hidden");

  const inst = getChartInstance("chartHybridTrend");
  if (!inst) return;
  activeTrendInstance = inst;
  const tc = getThemeColors();
  const narrow = isMobileViewport();

  const labels = buckets.map((b) => b.label);
  const solidBefore = buckets.map((b) => (b.smallSample ? null : Number(b.beforePct.toFixed(1))));
  const solidAfter = buckets.map((b) => (b.smallSample ? null : Number(b.afterPct.toFixed(1))));
  const smallPts = buckets.map((b) => (b.smallSample ? Number((b.afterPct ?? b.beforePct ?? 0).toFixed(1)) : null));
  const volumes = buckets.map((b) => b.nBefore);

  const ma3 = buckets.map((_, idx) => {
    const win = [];
    for (let j = Math.max(0, idx - 2); j <= idx; j++) {
      if (!buckets[j].smallSample && buckets[j].afterPct != null) win.push(buckets[j].afterPct);
    }
    return win.length ? Number((win.reduce((s, x) => s + x, 0) / win.length).toFixed(1)) : null;
  });

  let zoomStart = 0;
  if (buckets.length > 6) {
    const denseIdx = buckets.findIndex((b) => !b.smallSample);
    if (denseIdx > 0 && denseIdx < buckets.length - 2) {
      zoomStart = Math.max(0, Math.floor(((denseIdx - 0.5) / buckets.length) * 100));
    }
  }
  trendZoomRange = { start: zoomStart, end: 100 };

  inst.setOption({
    animationDuration: REDUCED_MOTION ? 0 : 480,
    tooltip: {
      ...getThemedTooltipBase(),
      trigger: "axis",
      triggerOn: "mousemove|click",
      axisPointer: { type: "cross", lineStyle: { color: tc.accent, type: "dashed" } },
      formatter: (params) => {
        const idx = params[0]?.dataIndex;
        const b = buckets[idx];
        if (!b) return "";
        const diff = (b.afterPct ?? 0) - (b.beforePct ?? 0);
        const diffStr = `${diff > 0 ? "+" : ""}${fmtDec(diff, 1)} poin`;
        const warn = b.smallSample ? `<br/><span style="color:#E5604D;font-weight:700;">⚠ Sampel terlalu kecil (n &lt; 10)</span>` : "";
        return `<strong>${escapeHtml(b.label)}</strong> (${gran === "month" ? "Bulanan" : gran === "week" ? "Mingguan" : "Harian"})<br/>Sebelum: <span class="mono">${fmtPct(b.beforePct)}</span> (n = ${fmtInt(b.nBefore)})<br/>Sesudah: <span class="mono">${fmtPct(b.afterPct)}</span> (n = ${fmtInt(b.nAfter)})<br/>Selisih: <span class="mono">${diffStr}</span>${warn}`;
      },
    },
    legend: { top: 0, textStyle: { color: tc.muted, fontSize: 12 } },
    grid: { top: narrow ? 66 : 48, bottom: 58, left: narrow ? 44 : 52, right: narrow ? 44 : 54 },
    dataZoom: [
      { type: "inside", start: zoomStart, end: 100 },
      { type: "slider", height: 18, bottom: 6, start: zoomStart, end: 100, borderColor: tc.border, fillerColor: "rgba(217,119,6,0.16)", textStyle: { color: tc.muted, fontSize: 12 } },
    ],
    xAxis: {
      type: "category",
      data: labels,
      axisLabel: { color: tc.muted, fontSize: 12, hideOverlap: true, rotate: narrow || labels.length > 8 ? 28 : 0 },
      axisLine: { lineStyle: { color: tc.border } },
    },
    yAxis: [
      {
        type: "value", name: "% Negatif", min: 0, max: 100, interval: 20,
        axisLabel: { color: tc.muted, fontSize: 12, formatter: "{value}%" },
        splitLine: { lineStyle: { color: tc.grid } },
      },
      {
        type: "value", name: "Vol", minInterval: 1,
        axisLabel: { color: tc.muted, fontSize: 12, formatter: (v) => fmtInt(v) },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: "Volume", type: "bar", yAxisIndex: 1, barMaxWidth: 16,
        itemStyle: { color: tc.dark ? "rgba(148,163,184,0.22)" : "rgba(107,140,174,0.22)", borderRadius: [3, 3, 0, 0] },
        data: volumes,
      },
      {
        name: "Sebelum", type: "line", yAxisIndex: 0, connectNulls: false, symbol: "diamond", symbolSize: 7,
        lineStyle: { color: SENTIMENT_COLORS.Negatif, width: 2.2, type: "dashed" },
        itemStyle: { color: SENTIMENT_COLORS.Negatif }, data: solidBefore,
      },
      {
        name: "Sesudah", type: "line", yAxisIndex: 0, connectNulls: false, symbol: "circle", symbolSize: 7,
        lineStyle: { color: SENTIMENT_COLORS.Positif, width: 2.6 },
        itemStyle: { color: SENTIMENT_COLORS.Positif }, data: solidAfter,
      },
      {
        name: "MA-3", type: "line", yAxisIndex: 0, smooth: true, symbol: "none",
        lineStyle: { color: tc.accent, width: 1.8, opacity: 0.78 }, data: ma3,
      },
      {
        name: "n < 10", type: "line", yAxisIndex: 0, connectNulls: true, symbol: "emptyCircle", symbolSize: 7,
        lineStyle: { color: "#94A3B8", width: 1.5, type: "dotted" },
        itemStyle: { color: "#94A3B8" }, data: smallPts,
      },
    ],
  }, true);

  inst.off("dataZoom");
  inst.on("dataZoom", (ev) => {
    const b = ev.batch?.[0] || ev;
    if (b.start != null && b.end != null) trendZoomRange = { start: b.start, end: b.end };
  });
}

document.querySelectorAll("#trendGranularityGroup [data-gran]").forEach((btn) => {
  btn.addEventListener("click", () => {
    trendGranularity = btn.dataset.gran;
    document.querySelectorAll("#trendGranularityGroup [data-gran]").forEach((b) => b.classList.toggle("active", b === btn));
    if (lastHybridData) renderHybridTrend(lastHybridData);
  });
});
document.getElementById("btnTrendZoomIn").addEventListener("click", () => {
  if (!activeTrendInstance || activeTrendInstance.isDisposed()) return;
  const span = trendZoomRange.end - trendZoomRange.start;
  const nextStart = Math.min(trendZoomRange.end - 12, trendZoomRange.start + span * 0.25);
  trendZoomRange.start = nextStart;
  activeTrendInstance.dispatchAction({ type: "dataZoom", start: nextStart, end: trendZoomRange.end });
});
document.getElementById("btnTrendZoomOut").addEventListener("click", () => {
  if (!activeTrendInstance || activeTrendInstance.isDisposed()) return;
  const nextStart = Math.max(0, trendZoomRange.start - 20);
  const nextEnd = Math.min(100, trendZoomRange.end + 10);
  trendZoomRange = { start: nextStart, end: nextEnd };
  activeTrendInstance.dispatchAction({ type: "dataZoom", start: nextStart, end: nextEnd });
});
document.getElementById("btnResetTrendZoom").addEventListener("click", () => {
  if (activeTrendInstance && !activeTrendInstance.isDisposed()) {
    trendZoomRange = { start: 0, end: 100 };
    activeTrendInstance.dispatchAction({ type: "dataZoom", start: 0, end: 100 });
  }
});

function buildInsightPlainText(data) {
  const neg = data.tabel_pergeseran.find((r) => r.kelas === "Negatif");
  const pos = data.tabel_pergeseran.find((r) => r.kelas === "Positif");
  if (!neg || !pos) return "";
  const ns = neg.pergeseran_poin > 0 ? "+" : "";
  const ps = pos.pergeseran_poin > 0 ? "+" : "";
  return `Setelah penyaringan ${fmtInt(data.akun_bot_terdeteksi)} akun terindikasi bot (${fmtInt(data.komentar_bot_disaring)} komentar), proporsi sentimen Negatif berubah ${ns}${fmtDec(neg.pergeseran_poin, 1)} poin (dari ${fmtPct(neg.sebelum_persen)} menjadi ${fmtPct(neg.sesudah_persen)}), sedangkan sentimen Positif berubah ${ps}${fmtDec(pos.pergeseran_poin, 1)} poin (dari ${fmtPct(pos.sebelum_persen)} menjadi ${fmtPct(pos.sesudah_persen)}).`;
}

function getDeltaSemanticClass(kelas, delta) {
  if (Math.abs(delta) < 0.05 || kelas === "Netral") return "neutral";
  if (kelas === "Positif") return delta > 0 ? "good" : "warn";
  if (kelas === "Negatif") return delta < 0 ? "good" : "warn";
  return "neutral";
}

function renderHybridAllCharts(data) {
  lastHybridData = data;
  document.getElementById("lblCompareBefore").textContent = `Sebelum Filter Bot (n = ${fmtInt(data.total_sebelum)})`;
  document.getElementById("lblCompareAfter").textContent = `Sesudah Filter Bot (n = ${fmtInt(data.total_sesudah)})`;

  setHybridViewMode(hybridViewMode);
  renderHybridFlow(data);
  renderHybridTrend(data);

  document.getElementById("hybridChartAltTable").innerHTML = `
    <table><thead><tr><th>Kelas</th><th>Sebelum (n = ${fmtInt(data.total_sebelum)})</th><th>Sesudah (n = ${fmtInt(data.total_sesudah)})</th></tr></thead>
    <tbody>${data.tabel_pergeseran.map((r) => `<tr><td><span class="badge badge-${r.kelas}">${r.kelas}</span></td><td class="mono">${fmtInt(r.sebelum_jumlah)} (${fmtPct(r.sebelum_persen)})</td><td class="mono">${fmtInt(r.sesudah_jumlah)} (${fmtPct(r.sesudah_persen)})</td></tr>`).join("")}</tbody></table>`;

  const insightTxt = buildInsightPlainText(data);
  document.getElementById("hybridInsightBanner").innerHTML = `<i data-lucide="lightbulb"></i><div><strong>Ringkasan Pergeseran Otomatis:</strong> ${escapeHtml(insightTxt)}</div>`;

  const maxAbs = Math.max(...data.tabel_pergeseran.map((r) => Math.abs(r.pergeseran_poin)), 1.0);
  document.querySelector("#tblHybridShift tbody").innerHTML = data.tabel_pergeseran.map((r) => {
    const d = r.pergeseran_poin;
    const semCls = getDeltaSemanticClass(r.kelas, d);
    const arrow = d > 0 ? "▲" : d < 0 ? "▼" : "•";
    const sign = d > 0 ? "+" : "";
    const barW = Math.max(6, Math.round((Math.abs(d) / maxAbs) * 100));
    return `
      <tr>
        <td><span class="badge badge-${r.kelas}">${r.kelas}</span></td>
        <td class="mono">${fmtInt(r.sebelum_jumlah)}</td>
        <td class="mono">${fmtPct(r.sebelum_persen)}</td>
        <td class="mono">${fmtInt(r.sesudah_jumlah)}</td>
        <td class="mono">${fmtPct(r.sesudah_persen)}</td>
        <td><div class="delta-cell"><span class="delta-num ${semCls}">${arrow} ${sign}${fmtDec(d, 1)}%</span><div class="delta-bar-track" aria-hidden="true"><div class="delta-bar-fill ${semCls}" style="width:${barW}%"></div></div></div></td>
      </tr>`;
  }).join("");
  refreshIcons();
}

function recomputeHybridWithThreshold(th) {
  if (!lastHybridBase?.per_komentar_ringkas?.length) return;
  const qual = lastHybridBase.per_komentar_ringkas.filter((r) => r.c >= th);
  const dropped = lastHybridBase.total_sebelum - qual.length;
  showThresholdDeltaChip(dropped > 0 ? `ambang ${fmtDec(th, 2)}: ${fmtInt(dropped)} disisihkan` : "");
  if (!qual.length) return;

  const before = { Positif: 0, Negatif: 0, Netral: 0 }, after = { Positif: 0, Negatif: 0, Netral: 0 };
  let botRemoved = 0;
  qual.forEach((r) => {
    before[r.s] = (before[r.s] || 0) + 1;
    if (r.b) botRemoved++; else after[r.s] = (after[r.s] || 0) + 1;
  });
  const totB = qual.length, totA = Math.max(totB - botRemoved, 1);
  const shift = ["Positif", "Negatif", "Netral"].map((k) => {
    const bp = (before[k] / totB) * 100, ap = (after[k] / totA) * 100;
    return { kelas: k, sebelum_jumlah: before[k], sebelum_persen: bp, sesudah_jumlah: after[k], sesudah_persen: ap, pergeseran_poin: ap - bp };
  });
  renderHybridAllCharts({ ...lastHybridBase, total_sebelum: totB, total_sesudah: totB - botRemoved, komentar_bot_disaring: botRemoved, sebelum: before, sesudah: after, tabel_pergeseran: shift, per_komentar_ringkas: qual });
}

async function runHybrid(useDemo, btnEl, overrideParsed = null) {
  const cached = !useDemo ? (overrideParsed || parsedFilesCache.hybrid) : null;
  if (!useDemo && !cached) { showToast("Unggah file CSV atau XLSX yang valid terlebih dahulu.", "error"); return; }

  const stages = ["Menyiapkan data", "Filter Bot (Jalur A)", "Sentimen (Jalur B)", "Agregasi & Tren", "Selesai"];
  const job = createInlineJob("hybridInlineProgress", "hybrid", "Menjalankan Pipeline Integrasi", stages, () => runHybrid(useDemo, btnEl, overrideParsed));
  if (btnEl) btnEl.disabled = true;

  try {
    let finalData = null;

    if (useDemo) {
      job.update(null, 2, "Menjalankan Jalur A × Jalur B pada sampel demo proyek...");
      const fd = new FormData();
      fd.append("threshold", getThreshold());
      fd.append("use_demo", "true");
      if (selectedModelName) fd.append("model_name", selectedModelName);
      fd.append("account_model_name", activeAccountModelName);
      const res = await fetch("/api/hybrid", { method: "POST", body: fd, signal: job.signal });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menjalankan demo integrasi.");
      finalData = data;
    } else {
      const chunks = chunkRowsByWholeAccount(cached.rows, 1400);
      const before = { Positif: 0, Negatif: 0, Netral: 0 }, after = { Positif: 0, Negatif: 0, Netral: 0 };
      let totBefore = 0, totRemoved = 0, botAccounts = 0;
      const compactAll = [];
      const trendMap = new Map();

      for (let i = 0; i < chunks.length; i++) {
        job.update(Math.round((i / chunks.length) * 100), i === 0 ? 1 : 2, `Memproses batch ${i + 1} dari ${chunks.length} (${fmtInt(chunks[i].length)} baris)...`);
        const fd = new FormData();
        fd.append("threshold", getThreshold());
        fd.append("use_demo", "false");
        if (selectedModelName) fd.append("model_name", selectedModelName);
        fd.append("account_model_name", activeAccountModelName);
        fd.append("file", new Blob([rowsToCsvString(chunks[i])], { type: "text/csv;charset=utf-8" }), "hyb_chunk.csv");
        const res = await fetch("/api/hybrid", { method: "POST", body: fd, signal: job.signal });
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || "Gagal memproses batch integrasi.");

        totBefore += d.total_sebelum || 0;
        totRemoved += d.komentar_bot_disaring || 0;
        botAccounts += d.akun_bot_terdeteksi || 0;
        ["Positif", "Negatif", "Netral"].forEach((k) => { before[k] += d.sebelum[k] || 0; after[k] += d.sesudah[k] || 0; });
        if (Array.isArray(d.per_komentar_ringkas) && compactAll.length < 15000) compactAll.push(...d.per_komentar_ringkas);
        (d.tren_tanggal || []).forEach((tr) => {
          if (!trendMap.has(tr.tanggal)) trendMap.set(tr.tanggal, { tanggal: tr.tanggal, sebelum_total: 0, sesudah_total: 0, bNegCnt: 0, aNegCnt: 0 });
          const t = trendMap.get(tr.tanggal);
          t.sebelum_total += tr.sebelum_total;
          t.sesudah_total += tr.sesudah_total;
          t.bNegCnt += Math.round((tr.sebelum_neg_pct / 100) * tr.sebelum_total);
          t.aNegCnt += Math.round((tr.sesudah_neg_pct / 100) * tr.sesudah_total);
        });
        await yieldToBrowser();
      }

      const totAfter = Math.max(totBefore - totRemoved, 0);
      const shift = ["Positif", "Negatif", "Netral"].map((k) => {
        const bp = totBefore ? (before[k] / totBefore) * 100 : 0;
        const ap = totAfter ? (after[k] / totAfter) * 100 : 0;
        return { kelas: k, sebelum_jumlah: before[k], sebelum_persen: bp, sesudah_jumlah: after[k], sesudah_persen: ap, pergeseran_poin: ap - bp };
      });
      const mergedTrend = [...trendMap.values()].sort((a, b) => a.tanggal.localeCompare(b.tanggal)).map((t) => ({
        tanggal: t.tanggal,
        sebelum_total: t.sebelum_total,
        sesudah_total: t.sesudah_total,
        sebelum_neg_pct: t.sebelum_total ? (t.bNegCnt / t.sebelum_total) * 100 : 0,
        sesudah_neg_pct: t.sesudah_total ? (t.aNegCnt / t.sesudah_total) * 100 : 0,
      }));
      finalData = {
        total_sebelum: totBefore,
        komentar_bot_disaring: totRemoved,
        akun_bot_terdeteksi: botAccounts,
        total_sesudah: totAfter,
        sebelum: before,
        sesudah: after,
        tabel_pergeseran: shift,
        tren_tanggal: mergedTrend,
        per_komentar_ringkas: compactAll,
      };
    }

    job.update(100, 4, "Menampilkan visualisasi perbandingan, alur, dan tren...");
    lastHybridBase = finalData;
    tabDataReady["tab-hybrid"] = true;
    document.getElementById("hybridGlobalEmpty").classList.add("hidden");
    document.getElementById("hybridResultsArea").classList.remove("hidden");
    updateTabDoneIndicators();

    const mRow = document.getElementById("hybridMetricsRow");
    mRow.classList.remove("hidden");
    mRow.innerHTML = `
      <div class="metric-card"><div class="metric-head"><span>Total Komentar Awal</span><i data-lucide="layers"></i></div><div class="metric-value" data-cu="${finalData.total_sebelum}">0</div></div>
      <div class="metric-card"><div class="metric-head"><span>Akun Bot Dikeluarkan (${fmtInt(finalData.akun_bot_terdeteksi)} akun)</span><i data-lucide="shield-x" style="color:var(--neg)"></i></div><div class="metric-value" style="color:var(--neg-text)" data-cu="${finalData.komentar_bot_disaring}">0</div></div>
      <div class="metric-card"><div class="metric-head"><span>Komentar Bersih Dianalisis</span><i data-lucide="shield-check" style="color:var(--pos)"></i></div><div class="metric-value" style="color:var(--pos-text)" data-cu="${finalData.total_sesudah}">0</div></div>
    `;
    mRow.querySelectorAll("[data-cu]").forEach((el) => animateCountUp(el, Number(el.dataset.cu), 0));

    renderHybridAllCharts(finalData);
    syncLandingKpis();
    job.finish();
    showToast(`Integrasi selesai: ${fmtInt(finalData.komentar_bot_disaring)} komentar dari ${fmtInt(finalData.akun_bot_terdeteksi)} akun bot dikeluarkan.`, "success");
  } catch (err) {
    job.fail(err);
  } finally {
    if (btnEl) btnEl.disabled = !useDemo && !parsedFilesCache.hybrid;
  }
}

document.getElementById("btnHybridDemo").addEventListener("click", (e) => runHybrid(true, e.currentTarget));
document.getElementById("btnHybridUpload").addEventListener("click", (e) => runHybrid(false, e.currentTarget));
document.getElementById("btnReuseTab2").addEventListener("click", () => {
  if (!lastSharedSource) return;
  if (lastSharedSource.kind === "demo") runHybrid(true, document.getElementById("btnHybridDemo"));
  else if (lastSharedSource.payload) runHybrid(false, document.getElementById("btnHybridUpload"), lastSharedSource.payload);
});

document.getElementById("btnCopyInsight").addEventListener("click", async () => {
  if (!lastHybridData) return;
  try { await navigator.clipboard.writeText(buildInsightPlainText(lastHybridData)); showToast("Ringkasan disalin ke clipboard.", "success", null, 2400); }
  catch { showToast("Gagal menyalin otomatis.", "error"); }
});
document.getElementById("btnExportHybridCsv").addEventListener("click", () => {
  if (lastHybridData?.tabel_pergeseran) downloadAsCsv(lastHybridData.tabel_pergeseran, "pergeseran_sentimen_integrasi.csv");
});

document.querySelectorAll("[data-trigger-click]").forEach((btn) => {
  btn.addEventListener("click", () => document.getElementById(btn.dataset.triggerClick)?.click());
});

function downloadAsCsv(rows, filename) {
  if (!rows || !rows.length) return;
  const headers = Object.keys(rows[0]).filter((h) => h !== "sampel_komentar");
  const lines = [headers.join(",")];
  for (const row of rows) lines.push(headers.map((h) => `"${String(row[h] ?? "").replace(/"/g, '""')}"`).join(","));
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* ==========================================================================
   MODUL: TUR 4 LANGKAH & PINTASAN KEYBOARD
   ========================================================================== */
const TOUR_STEPS = [
  { title: "1. Uji Sentimen Real-Time dan Batch", body: "Ketik komentar untuk prediksi live atau unggah file CSV/XLSX. Pilih salah satu item pada daftar batch untuk memuat ulang dan membedah heatmap katanya." },
  { title: "2. Scatter Plot dan Segmentasi Akun Bot", body: "Di Tab 2, pilih titik pada scatter plot (atau aktifkan Pilih area di HP) untuk menyaring akun, dan buka detail akun untuk menandai prioritas audit manual." },
  { title: "3. Perbandingan 100%, Alur Filter, dan Tren", body: "Tab 3 menyandingkan bar 100% bertingkat, diagram alir penyaringan, serta grafik tren dengan agregasi Harian/Mingguan/Bulanan dan kontrol zoom." },
  { title: "4. Ganti 5 Model dan Pintasan Cepat", body: "Gunakan pemilih model di header (atau menu titik tiga di HP) untuk membandingkan 5 algoritma dari notebook serta slider Ambang." },
];

function openTourModal(step = 0) {
  tourStepIdx = step; tourShownOnce = true;
  const s = TOUR_STEPS[tourStepIdx];
  document.getElementById("tourStepLabel").textContent = `LANGKAH ${tourStepIdx + 1} DARI ${TOUR_STEPS.length}`;
  document.getElementById("tourTitle").textContent = s.title;
  document.getElementById("tourBody").textContent = s.body;
  document.getElementById("tourShortcutsBox").classList.toggle("hidden", tourStepIdx !== TOUR_STEPS.length - 1);
  document.getElementById("btnTourPrev").disabled = tourStepIdx === 0;
  document.getElementById("btnTourNext").textContent = tourStepIdx === TOUR_STEPS.length - 1 ? "Mulai Eksplorasi ✓" : "Lanjut →";
  document.getElementById("tourModal").classList.remove("hidden");
  document.getElementById("btnTourNext").focus();
}
const closeTourModal = () => document.getElementById("tourModal").classList.add("hidden");

document.getElementById("btnHelpTour").addEventListener("click", () => openTourModal(0));
document.getElementById("btnSkipTour").addEventListener("click", closeTourModal);
document.getElementById("tourModal").addEventListener("click", (e) => { if (e.target.id === "tourModal") closeTourModal(); });
document.getElementById("btnTourPrev").addEventListener("click", () => { if (tourStepIdx > 0) openTourModal(tourStepIdx - 1); });
document.getElementById("btnTourNext").addEventListener("click", () => { if (tourStepIdx < TOUR_STEPS.length - 1) openTourModal(tourStepIdx + 1); else closeTourModal(); });

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closePopup(); closeAccountDrawer(); closeModelDropdown(); closeThresholdPopover(); closeMobileMoreSheet(); closeTourModal(); window.__DS_COMPARE_HOOKS__?.onEscape?.();
    return;
  }
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === "1") showView("dashboard", "tab-1");
  else if (e.key === "2") showView("dashboard", "tab-2");
  else if (e.key === "3") showView("dashboard", "tab-3");
  else if (e.key === "4") showView("dashboard", "tab-4");
  else if (e.key === "t" || e.key === "T") applyTheme(currentTheme === "light" ? "dark" : "light");
  else if (e.key === "?") openTourModal(TOUR_STEPS.length - 1);
});

/* ==========================================================================
   INISIALISASI APLIKASI
   ========================================================================== */
if (isMobileViewport()) {
  document.getElementById("botMethodCallout")?.removeAttribute("open");
}
autoSizeExampleBox();
refreshIcons();
initHealth();
handleHashRoute();
setTimeout(updateTabPill, 80);

/* ==========================================================================
   ADAPTER TIPIS UNTUK MODUL TAB 4 (compare.js) — READ-ONLY & HOOK BRIDGE
   ========================================================================== */
function initDropzoneCustom(dzId, onParsed) {
  const dz = document.getElementById(dzId);
  if (!dz) return;
  const inp = document.getElementById(dz.dataset.fileInput);
  const actionBtn = document.getElementById(dz.dataset.actionBtn);
  const promptEl = dz.querySelector(".dz-prompt");
  const prevEl = dz.querySelector(".dz-preview");

  async function handleFileSelect(file) {
    if (!file) return;
    promptEl.innerHTML = `<span class="mini-spinner"></span> <span>Membaca <strong>${escapeHtml(file.name)}</strong> (${fmtBytes(file.size)})...</span>`;
    prevEl.classList.add("hidden");
    promptEl.classList.remove("hidden");
    if (actionBtn) actionBtn.disabled = true;

    try {
      const { headers, rows } = await parseFileInWorker(file);
      const colMap = detectColumnMappingClient(headers);
      const validKom = Boolean(colMap.Komentar);
      const normRows = validKom ? await normalizeParsedRowsYielded(rows, colMap) : [];
      const payload = validKom ? { file, headers, colMap, rows: normRows } : null;
      if (typeof onParsed === "function") onParsed(payload);
      if (actionBtn) actionBtn.disabled = !validKom || !normRows.length;

      const pillsHtml = ["Komentar", "Username", "Platform", "Tanggal", "Source_ID"]
        .map((c) => colMap[c] ? `<span class="col-pill ok">✓ ${c} (${escapeHtml(colMap[c])})</span>` : (c === "Komentar" ? `<span class="col-pill err">✕ ${c} (wajib)</span>` : `<span class="col-pill miss">• ${c} (opsional)</span>`))
        .join("");

      const previewSlice = normRows.slice(0, 5);
      const previewTableHtml = validKom && previewSlice.length
        ? `<div class="dz-mini-table-wrap"><table class="dz-mini-table">
            <thead><tr><th>Platform</th><th>Username</th><th>Tanggal</th><th>Komentar (Pratinjau 5 Baris)</th></tr></thead>
            <tbody>${previewSlice.map((r) => `<tr><td>${escapeHtml(r.Platform)}</td><td class="mono">${escapeHtml(r.Username)}</td><td class="mono">${escapeHtml(r.Tanggal || "-")}</td><td>${escapeHtml(r.Komentar)}</td></tr>`).join("")}</tbody>
          </table></div>`
        : `<p class="muted-sm" style="color:var(--neg-text)">Kolom teks komentar tidak ditemukan.</p>`;

      prevEl.innerHTML = `
        <div class="dz-meta-bar">
          <span class="dz-file-badge"><i data-lucide="file-check-2"></i> ${escapeHtml(file.name)} • ${fmtBytes(file.size)} • ${fmtInt(normRows.length)} baris</span>
          <button type="button" class="btn-mini dz-change-btn">Ganti file</button>
        </div>
        <div class="dz-col-checks">${pillsHtml}</div>
        ${previewTableHtml}
      `;
      promptEl.classList.add("hidden");
      prevEl.classList.remove("hidden");
      prevEl.querySelector(".dz-change-btn").addEventListener("click", (ev) => { ev.stopPropagation(); inp.value = ""; inp.click(); });
      refreshIcons();
    } catch (err) {
      promptEl.innerHTML = `<i data-lucide="alert-circle" class="dz-icon" style="color:var(--neg)"></i><div><strong>Gagal membaca berkas:</strong> ${escapeHtml(err.message)}</div>`;
      refreshIcons();
    }
  }

  dz.addEventListener("click", (e) => { if (!e.target.closest(".dz-preview")) inp.click(); });
  dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inp.click(); } });
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("drag-over"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("drag-over"));
  dz.addEventListener("drop", (e) => { e.preventDefault(); dz.classList.remove("drag-over"); if (e.dataTransfer.files?.length) handleFileSelect(e.dataTransfer.files[0]); });
  inp.addEventListener("change", () => { if (inp.files?.length) handleFileSelect(inp.files[0]); });
}

window.__DS_COMPARE_HOOKS__ = null;
window.__DS_APP__ = {
  GLOSSARY_TERMS,
  SENTIMENT_COLORS,
  EXAMPLE_POOL,
  REDUCED_MOTION,
  fmtInt,
  fmtPct,
  fmtDec,
  escapeHtml,
  getThreshold,
  getTheme: () => currentTheme,
  getModelsList: () => availableModelsList,
  getSharedSource: () => lastSharedSource,
  setBodyScrollLocked,
  yieldToBrowser,
  computeDiceSimilarity,
  showToast,
  showView,
  refreshIcons,
  resizeAllCharts,
  getThemeColors,
  getThemedTooltipBase,
  getChartInstance,
  rowsToCsvString,
  chunkRowsByWholeAccount,
  downloadAsCsv,
  createInlineJob,
  initDropzoneCustom,
  closeAllOverlays: () => { closeModelDropdown(); closeMobileMoreSheet(); closeThresholdPopover(); },
  registerCompareHooks(hooks) {
    window.__DS_COMPARE_HOOKS__ = hooks;
    if (availableModelsList.length) hooks.onModelsLoaded?.(availableModelsList, {});
  },
};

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
