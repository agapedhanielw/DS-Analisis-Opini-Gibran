import json
import re
from collections import Counter, defaultdict
from functools import lru_cache
from pathlib import Path
import joblib
import numpy as np

from src.preprocessing import (
    preprocess_indonesian_text,
    parse_csv_rows,
    parse_uploaded_file_bytes,
    extract_account_features_from_rows,
)

ROOT_DIR = Path(__file__).resolve().parent.parent
ARTIFACTS_DIR = ROOT_DIR / "artifacts"
DEMO_CSV_PATH = ROOT_DIR / "data" / "demo_sample_komentar.csv"

CONTRAST_RE = re.compile(r"\b(tapi|tetapi|namun|padahal|melainkan)\b", re.IGNORECASE)
OTHER_FIGURES = {
    "mahfud", "mahmud", "listyo", "deddy", "om ded", "felix",
    "giring", "purbaya", "rocky", "deny", "denny", "ferry",
    "feri", "pandji", "ahy", "puan", "kpu"
}
GIBRAN_CUES = {
    "gibran", "wapres", "walpres", "wakil presiden", "fufufafa",
    "samsul", "walikota", "solo", "bocil", "mas gib", "cawapres", "paman"
}
INSULT_RE = re.compile(
    r"\b(?:goblok|gblk|tolol|bego|bodoh|dungu|anjing|bangsat|bajingan|"
    r"bacot|sampah|munafik|pengecut|mampus|brengsek|curang|penipu|"
    r"pembohong|fufufafa|plonga)\b",
    re.IGNORECASE,
)


def _patch_sklearn_estimator(est):
    if est is not None and not hasattr(est, "multi_class"):
        est.multi_class = "auto"


@lru_cache(maxsize=1)
def get_artifacts():
    sent_path = ARTIFACTS_DIR / "sentiment_model.joblib"
    acc_path = ARTIFACTS_DIR / "account_model.joblib"
    metrics_path = ARTIFACTS_DIR / "metrics.json"

    if not sent_path.exists() or not acc_path.exists():
        raise FileNotFoundError("File .joblib tidak ditemukan di folder 'artifacts/'.")

    sent_art = joblib.load(sent_path)
    acc_art = joblib.load(acc_path)

    _patch_sklearn_estimator(sent_art.get("classifier"))
    for est in (sent_art.get("classifiers") or {}).values():
        _patch_sklearn_estimator(est)

    metrics = {}
    if metrics_path.exists():
        with open(metrics_path, "r", encoding="utf-8") as f:
            metrics = json.load(f)

    return sent_art, acc_art, metrics


def get_available_models() -> list[dict]:
    sent_art, _, metrics = get_artifacts()
    default_name = sent_art.get("model_name", "Linear SVM (Calibrated)")
    classifiers = sent_art.get("classifiers") or {default_name: sent_art["classifier"]}
    bench_rows = sent_art.get("benchmark_80_20") or []
    bench_by_name = {r.get("Model"): r for r in bench_rows if isinstance(r, dict)}

    models_meta = sent_art.get("models_meta")
    if models_meta:
        return [m for m in models_meta if m.get("name") in classifiers]

    out = []
    for name in classifiers.keys():
        row = bench_by_name.get(name, {})
        macro_f1 = row.get("Test_Macro_F1")
        cv_f1 = row.get("CV_Macro_F1")
        acc = row.get("Test_Accuracy")
        if name == default_name and macro_f1 is None:
            macro_f1 = metrics.get("jalur_b_test_macro_f1_80_20")
            cv_f1 = metrics.get("jalur_b_cv_macro_f1_80_20")
            acc = metrics.get("jalur_b_test_accuracy_80_20")
        out.append({
            "name": name,
            "test_macro_f1": round(float(macro_f1), 4) if macro_f1 is not None else None,
            "cv_macro_f1": round(float(cv_f1), 4) if cv_f1 is not None else None,
            "test_accuracy": round(float(acc), 4) if acc is not None else None,
            "is_best": name == default_name,
        })

    out.sort(key=lambda m: (m["is_best"], m["cv_macro_f1"] or -1.0), reverse=True)
    return out


def _resolve_classifier(sent_art: dict, model_name: str | None):
    default_name = sent_art.get("model_name", "Linear SVM (Calibrated)")
    classifiers = sent_art.get("classifiers") or {}
    if model_name and model_name in classifiers:
        return model_name, classifiers[model_name]
    if default_name in classifiers:
        return default_name, classifiers[default_name]
    return default_name, sent_art["classifier"]


def load_demo_csv_text() -> str:
    if not DEMO_CSV_PATH.exists():
        raise FileNotFoundError("File demo 'data/demo_sample_komentar.csv' tidak ditemukan.")
    return DEMO_CSV_PATH.read_text(encoding="utf-8-sig")


def _extract_top_terms_with_weights(clf, vec, X_vec, pred_label: str) -> list[dict]:
    out = []
    classes = list(clf.classes_)
    if X_vec.nnz == 0 or pred_label not in classes:
        return out

    cls_idx = classes.index(pred_label)
    feat_names = np.array(vec.get_feature_names_out())
    nz_cols = X_vec.nonzero()[1]

    coef = getattr(clf, "coef_", None)
    if coef is None and hasattr(clf, "calibrated_classifiers_"):
        inner = clf.calibrated_classifiers_[0].estimator
        coef = getattr(inner, "coef_", None)

    scores = None
    if coef is not None:
        scores = coef[cls_idx, nz_cols] * X_vec.data
    else:
        flp = getattr(clf, "feature_log_prob_", None)
        if flp is not None:
            other_mask = np.arange(len(classes)) != cls_idx
            if clf.__class__.__name__ == "ComplementNB":
                scores = (flp[other_mask][:, nz_cols].mean(axis=0) - flp[cls_idx, nz_cols]) * X_vec.data
            else:
                scores = (flp[cls_idx, nz_cols] - flp[other_mask][:, nz_cols].mean(axis=0)) * X_vec.data

    if scores is not None and len(scores) > 0:
        pos_scores = [float(scores[p]) for p in range(len(scores)) if scores[p] > 0]
        max_w = max(pos_scores) if pos_scores else 1.0
        for pos in np.argsort(scores)[::-1][:10]:
            val = float(scores[pos])
            if val > 0:
                out.append({
                    "kata": str(feat_names[nz_cols[pos]]),
                    "skor": round(val, 4),
                    "intensitas": round(min(1.0, max(0.25, val / max(max_w, 1e-6))), 2),
                })
    return out


def _extract_top_terms(clf, vec, X_vec, pred_label: str) -> list[str]:
    return [x["kata"] for x in _extract_top_terms_with_weights(clf, vec, X_vec, pred_label)[:6]]


def _split_clauses(text: str) -> list[tuple[str, bool, str]]:
    parts = CONTRAST_RE.split(text)
    if len(parts) > 1:
        clauses = []
        after_contrast = False
        for p in parts:
            p_s = p.strip(" ,.;:-\n")
            if not p_s:
                continue
            if CONTRAST_RE.fullmatch(p_s):
                after_contrast = True
                continue
            role = "Klausa Kesimpulan (Setelah Pertentangan)" if after_contrast else "Klausa Pembuka"
            clauses.append((p_s, after_contrast, role))
        if clauses:
            return clauses

    raw_sents = [s.strip() for s in re.split(r"[.!?\n;]+", text) if len(s.strip().split()) >= 2]
    if len(raw_sents) > 1:
        return [(s, False, f"Kalimat {idx + 1}") for idx, s in enumerate(raw_sents)]

    return [(text.strip(), False, "Teks Penuh")]


def predict_single(text: str, threshold: float = 0.45, model_name: str | None = None) -> dict:
    sent_art, _, _ = get_artifacts()
    vec = sent_art["vectorizer"]
    active_model_name, clf = _resolve_classifier(sent_art, model_name)
    classes = list(clf.classes_)

    rm_sw = sent_art.get("remove_stopwords", True)
    norm_sl = sent_art.get("normalize_slang", True)
    s_map = sent_art.get("slang_map")
    sw_set = sent_art.get("stopwords")

    t_low = text.lower().strip()
    cleaned_full = preprocess_indonesian_text(
        text, remove_stopwords=rm_sw, normalize_slang=norm_sl, slang_map=s_map, stopwords_set=sw_set
    )

    has_other = any(o in t_low for o in OTHER_FIGURES)
    has_gibran = any(g in t_low for g in GIBRAN_CUES)
    if has_other and not has_gibran:
        return {
            "teks_asli": text,
            "teks_bersih": cleaned_full,
            "prediksi": "Netral",
            "confidence": 0.90,
            "probabilitas": {"Positif": 5.0, "Negatif": 5.0, "Netral": 90.0},
            "status_operasional": "Keyakinan Memadai",
            "kata_kunci": [],
            "kata_bobot": [],
            "model_digunakan": active_model_name,
            "catatan_analisis": "Subjek mengarah ke tokoh lain di luar target utama (Off-Target -> Netral).",
            "rincian_klausa": [],
        }

    if (
        re.search(r"^(?:apakah|apa\s+benar|siapa|kapan|berapa|gimana|bagaimana)\b.*\?$", t_low)
        and not INSULT_RE.search(t_low)
    ):
        return {
            "teks_asli": text,
            "teks_bersih": cleaned_full,
            "prediksi": "Netral",
            "confidence": 0.85,
            "probabilitas": {"Positif": 4.0, "Negatif": 11.0, "Netral": 85.0},
            "status_operasional": "Keyakinan Memadai",
            "kata_kunci": ["tandatanya"],
            "kata_bobot": [{"kata": "tandatanya", "skor": 0.85, "intensitas": 0.85}],
            "model_digunakan": active_model_name,
            "catatan_analisis": "Terdeteksi sebagai kalimat tanya informatif murni (Netral).",
            "rincian_klausa": [],
        }

    clauses = _split_clauses(text)
    weighted_probs = np.zeros(len(classes), dtype=float)
    total_w = 0.0
    clause_details = []
    term_weights_map = {}

    for c_text, is_after_contrast, role in clauses:
        cl = preprocess_indonesian_text(
            c_text, remove_stopwords=rm_sw, normalize_slang=norm_sl, slang_map=s_map, stopwords_set=sw_set
        )
        X_c = vec.transform([cl])
        pr_arr = clf.predict_proba(X_c)[0]
        c_pred = str(classes[int(np.argmax(pr_arr))])
        c_conf = float(np.max(pr_arr))

        if is_after_contrast:
            w = 2.8 if c_pred != "Netral" else 0.55
        else:
            w = 1.25 if c_pred != "Netral" else 0.70

        weighted_probs += w * pr_arr
        total_w += w

        for tw in _extract_top_terms_with_weights(clf, vec, X_c, c_pred):
            k = tw["kata"]
            if k not in term_weights_map or tw["skor"] > term_weights_map[k]["skor"]:
                term_weights_map[k] = {**tw, "kelas": c_pred}

        clause_details.append({
            "peran": role,
            "teks": c_text,
            "prediksi": c_pred,
            "confidence_persen": round(c_conf * 100, 1),
            "bobot": w,
        })

    final_arr = weighted_probs / max(total_w, 1e-9)
    pred_label = str(classes[int(np.argmax(final_arr))])
    max_conf = float(np.max(final_arr))
    probs_pct = {cls: round(float(p) * 100, 2) for cls, p in zip(classes, final_arr)}

    kata_bobot_sorted = sorted(term_weights_map.values(), key=lambda x: x["skor"], reverse=True)[:10]
    all_terms = [x["kata"] for x in kata_bobot_sorted[:6]]

    status_op = (
        "Keyakinan Memadai"
        if max_conf >= threshold
        else f"Keyakinan Rendah (Confidence < {threshold:.2f})"
    )

    note = "Analisis Klausa Tunggal"
    if len(clauses) > 1:
        has_contrast = any(is_ac for _, is_ac, _ in clauses)
        note = (
            f"Analisis Multi-Klausa dengan Prioritas Pertentangan ({len(clauses)} klausa)"
            if has_contrast
            else f"Analisis Multi-Kalimat ({len(clauses)} segmen)"
        )
    elif "sarkasme_negatif" in cleaned_full:
        note = "Terdeteksi interaksi pola sarkasme/sindiran"

    return {
        "teks_asli": text,
        "teks_bersih": cleaned_full,
        "prediksi": pred_label,
        "confidence": round(max_conf, 4),
        "probabilitas": {
            "Positif": probs_pct.get("Positif", 0.0),
            "Negatif": probs_pct.get("Negatif", 0.0),
            "Netral": probs_pct.get("Netral", 0.0),
        },
        "status_operasional": status_op,
        "kata_kunci": all_terms,
        "kata_bobot": kata_bobot_sorted,
        "model_digunakan": active_model_name,
        "catatan_analisis": note,
        "rincian_klausa": clause_details if len(clauses) > 1 else [],
    }


def predict_batch_from_rows(rows: list[dict], threshold: float = 0.45, model_name: str | None = None) -> dict:
    sent_art, _, _ = get_artifacts()
    if not rows:
        raise ValueError("Tidak ada komentar valid untuk diproses.")

    cleaned_texts = [
        preprocess_indonesian_text(
            r["Komentar"],
            remove_stopwords=sent_art.get("remove_stopwords", True),
            normalize_slang=sent_art.get("normalize_slang", True),
            slang_map=sent_art.get("slang_map"),
            stopwords_set=sent_art.get("stopwords"),
        )
        for r in rows
    ]

    X_vec = sent_art["vectorizer"].transform(cleaned_texts)
    active_model_name, clf = _resolve_classifier(sent_art, model_name)
    classes = list(clf.classes_)

    preds = clf.predict(X_vec)
    probas = clf.predict_proba(X_vec)
    max_confs = probas.max(axis=1)

    results = []
    for r, pred, conf, prob_row in zip(rows, preds, max_confs, probas):
        p_map = {c: round(float(v) * 100, 2) for c, v in zip(classes, prob_row)}
        results.append({
            "Platform": r["Platform"],
            "Username": r["Username"],
            "Tanggal": r["Tanggal_dt"].strftime("%Y-%m-%d") if r.get("Tanggal_dt") else (r.get("Tanggal") or ""),
            "Komentar": r["Komentar"],
            "Prediksi_Sentimen": str(pred),
            "Confidence": round(float(conf), 4),
            "Prob_Positif": p_map.get("Positif", 0.0),
            "Prob_Negatif": p_map.get("Negatif", 0.0),
            "Prob_Netral": p_map.get("Netral", 0.0),
            "Status_Keyakinan": "Keyakinan Memadai" if conf >= threshold else "Keyakinan Rendah",
        })

    counts = Counter(x["Prediksi_Sentimen"] for x in results)
    return {
        "total": len(results),
        "model_digunakan": active_model_name,
        "ringkasan": {
            "Positif": counts.get("Positif", 0),
            "Negatif": counts.get("Negatif", 0),
            "Netral": counts.get("Netral", 0),
        },
        "data": results,
    }


def predict_batch_from_csv(csv_text: str, threshold: float = 0.45, model_name: str | None = None) -> dict:
    return predict_batch_from_rows(parse_csv_rows(csv_text), threshold=threshold, model_name=model_name)


def screen_accounts_from_rows(rows: list[dict]) -> tuple[list[dict], dict]:
    _, acc_art, _ = get_artifacts()
    accounts = extract_account_features_from_rows(rows)

    multi_indices = [i for i, a in enumerate(accounts) if a["jumlah_komentar"] > 1]
    for a in accounts:
        a["Status_Akun"] = "Data Tidak Cukup (1 Komentar)"
        a["Sub_Profil_Perilaku"] = "Komentar Tunggal"
        a["Skor_Anomali_IF"] = None

    if multi_indices:
        feat_cols = acc_art["feature_cols"]
        skewed_idx = acc_art["skewed_idx"]
        X_raw = np.array(
            [[accounts[i][c] for c in feat_cols] for i in multi_indices],
            dtype=float,
        )
        X_raw[:, skewed_idx] = np.log1p(np.maximum(X_raw[:, skewed_idx], 0.0))
        X_scaled = acc_art["scaler"].transform(X_raw)

        iso_preds = acc_art["iso_model"].predict(X_scaled)
        iso_scores = -acc_art["iso_model"].decision_function(X_scaled)
        km_preds = acc_art["kmeans_model"].predict(X_scaled)
        rep_cluster = acc_art["km_repetitive_cluster"]

        for idx_arr, acc_idx in enumerate(multi_indices):
            is_anom = int(iso_preds[idx_arr]) == -1
            cid = int(km_preds[idx_arr])
            accounts[acc_idx]["Status_Akun"] = (
                "Terindikasi Bot / Anomali" if is_anom else "Aktif Normal (>1 Komentar)"
            )
            if cid == rep_cluster:
                accounts[acc_idx]["Sub_Profil_Perilaku"] = "Komentar Repetitif / Copy-Paste"
            elif is_anom:
                accounts[acc_idx]["Sub_Profil_Perilaku"] = "Aktivitas Intensif / Lintas Thread"
            else:
                accounts[acc_idx]["Sub_Profil_Perilaku"] = "Interaksi Organik Wajar"
            accounts[acc_idx]["Skor_Anomali_IF"] = round(float(iso_scores[idx_arr]), 4)

    accounts.sort(
        key=lambda x: (
            x["Skor_Anomali_IF"] is not None,
            x["Skor_Anomali_IF"] if x["Skor_Anomali_IF"] is not None else -999.0,
            x["jumlah_komentar"],
        ),
        reverse=True,
    )

    counts = Counter(a["Status_Akun"] for a in accounts)
    summary = {
        "total_akun": len(accounts),
        "Data Tidak Cukup (1 Komentar)": counts.get("Data Tidak Cukup (1 Komentar)", 0),
        "Aktif Normal (>1 Komentar)": counts.get("Aktif Normal (>1 Komentar)", 0),
        "Terindikasi Bot / Anomali": counts.get("Terindikasi Bot / Anomali", 0),
    }
    return accounts, summary


def run_hybrid_from_rows(rows: list[dict], threshold: float = 0.45, model_name: str | None = None) -> dict:
    if not rows:
        raise ValueError("Tidak ada komentar valid dalam dataset.")

    accounts, acc_summary = screen_accounts_from_rows(rows)
    status_by_acc = {a["Account_ID"]: a["Status_Akun"] for a in accounts}

    batch_out = predict_batch_from_rows(rows, threshold=threshold, model_name=model_name)
    comments_all = batch_out["data"]

    before_counts = Counter()
    after_counts = Counter()
    removed_comments = 0

    trend_buckets = defaultdict(lambda: {
        "before_total": 0, "before_neg": 0, "before_pos": 0, "before_net": 0,
        "after_total": 0, "after_neg": 0, "after_pos": 0, "after_net": 0,
    })
    compact_rows = []

    for r_raw, c_item in zip(rows, comments_all):
        acc_status = status_by_acc.get(r_raw["Account_ID"], "Data Tidak Cukup (1 Komentar)")
        c_item["Status_Akun"] = acc_status
        lbl = c_item["Prediksi_Sentimen"]
        is_bot = acc_status == "Terindikasi Bot / Anomali"

        before_counts[lbl] += 1
        if is_bot:
            removed_comments += 1
        else:
            after_counts[lbl] += 1

        dt_obj = r_raw.get("Tanggal_dt")
        date_key = dt_obj.strftime("%Y-%m-%d") if dt_obj else ""
        if date_key:
            tb = trend_buckets[date_key]
            tb["before_total"] += 1
            if lbl == "Negatif":
                tb["before_neg"] += 1
            elif lbl == "Positif":
                tb["before_pos"] += 1
            else:
                tb["before_net"] += 1
            if not is_bot:
                tb["after_total"] += 1
                if lbl == "Negatif":
                    tb["after_neg"] += 1
                elif lbl == "Positif":
                    tb["after_pos"] += 1
                else:
                    tb["after_net"] += 1

        compact_rows.append({
            "t": date_key,
            "s": lbl,
            "c": c_item["Confidence"],
            "b": 1 if is_bot else 0,
        })

    total_before = len(comments_all)
    total_after = total_before - removed_comments

    shift_table = []
    for cls in ["Positif", "Negatif", "Netral"]:
        b_cnt = before_counts.get(cls, 0)
        a_cnt = after_counts.get(cls, 0)
        b_pct = round((b_cnt / total_before * 100), 2) if total_before else 0.0
        a_pct = round((a_cnt / total_after * 100), 2) if total_after else 0.0
        shift_table.append({
            "kelas": cls,
            "sebelum_jumlah": b_cnt,
            "sebelum_persen": b_pct,
            "sesudah_jumlah": a_cnt,
            "sesudah_persen": a_pct,
            "pergeseran_poin": round(a_pct - b_pct, 2),
        })

    tren_tanggal = []
    for d_key in sorted(trend_buckets.keys()):
        tb = trend_buckets[d_key]
        bt = max(tb["before_total"], 1)
        at = max(tb["after_total"], 1)
        tren_tanggal.append({
            "tanggal": d_key,
            "sebelum_total": tb["before_total"],
            "sesudah_total": tb["after_total"],
            "sebelum_neg_pct": round(tb["before_neg"] / bt * 100, 2),
            "sesudah_neg_pct": round(tb["after_neg"] / at * 100, 2) if tb["after_total"] else 0.0,
            "sebelum_pos_pct": round(tb["before_pos"] / bt * 100, 2),
            "sesudah_pos_pct": round(tb["after_pos"] / at * 100, 2) if tb["after_total"] else 0.0,
        })

    return {
        "model_digunakan": batch_out.get("model_digunakan"),
        "total_sebelum": total_before,
        "komentar_bot_disaring": removed_comments,
        "akun_bot_terdeteksi": acc_summary["Terindikasi Bot / Anomali"],
        "total_sesudah": total_after,
        "sebelum": {
            "Positif": before_counts.get("Positif", 0),
            "Negatif": before_counts.get("Negatif", 0),
            "Netral": before_counts.get("Netral", 0),
        },
        "sesudah": {
            "Positif": after_counts.get("Positif", 0),
            "Negatif": after_counts.get("Negatif", 0),
            "Netral": after_counts.get("Netral", 0),
        },
        "tabel_pergeseran": shift_table,
        "tren_tanggal": tren_tanggal,
        "per_komentar_ringkas": compact_rows[:5000],
    }


def run_hybrid_from_csv(csv_text: str, threshold: float = 0.45, model_name: str | None = None) -> dict:
    return run_hybrid_from_rows(parse_csv_rows(csv_text), threshold=threshold, model_name=model_name)
