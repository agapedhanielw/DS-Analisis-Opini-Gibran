"""
Adapter Multi-Model Jalur A (Khusus Algoritma yang Mendukung .predict() Out-of-Sample):
1. Isolation Forest + K-Means (k=3)  [Utama / Default]
2. K-Means (k=3)                     [Clustering Euclidean]
3. BIRCH (k=2)                       [Clustering CF-Tree]
4. GMM (k=3)                         [Gaussian Mixture Model]

Model yang tidak mendukung .predict() pada data baru (DBSCAN, Agglomerative, LOF)
sengaja tidak disertakan di lingkungan produksi web.
"""
from __future__ import annotations

import numpy as np
from src.predictor import (
    get_artifacts,
    screen_accounts_from_rows,
    predict_batch_from_rows,
)

DEFAULT_ACCOUNT_MODEL = "Isolation Forest + K-Means (k=3)"

AVAILABLE_ACCOUNT_MODELS_DEFAULT = [
    {
        "name": "Isolation Forest + K-Means (k=3)",
        "short_label": "Isolation Forest + K-Means",
        "category": "Anomali + 3 Klaster",
        "silhouette": 0.4833,
        "dbi": 0.8117,
        "ari": 0.9426,
        "is_best": True,
        "description": "Deteksi anomali utama (IF) + profil 3 klaster perilaku (K-Means)",
    },
    {
        "name": "K-Means (k=3)",
        "short_label": "K-Means (k=3)",
        "category": "Clustering (3 Klaster)",
        "silhouette": 0.4833,
        "dbi": 0.8117,
        "ari": 0.9982,
        "is_best": False,
        "description": "Jarak centroid ke klaster organik (ambang persentil ke-95)",
    },
    {
        "name": "BIRCH (k=2)",
        "short_label": "BIRCH (k=2)",
        "category": "Clustering (2 Klaster)",
        "silhouette": 0.6743,
        "dbi": 0.6608,
        "ari": 0.9659,
        "is_best": False,
        "description": "CF-Tree 2 klaster: memisahkan kelompok normal vs ekstrem",
    },
    {
        "name": "GMM (k=3)",
        "short_label": "GMM (k=3)",
        "category": "Probabilistik (3 Komponen)",
        "silhouette": 0.4604,
        "dbi": 1.7815,
        "ari": 0.9978,
        "is_best": False,
        "description": "Negative log-likelihood densitas Gaussian (5% paling janggal)",
    },
]

FEAT_COLS_FALLBACK = [
    "jumlah_komentar",
    "jumlah_source_unik",
    "rentang_aktivitas_jam",
    "rata_interval_jam",
    "frekuensi_per_jam",
    "rasio_duplikasi",
    "rata_panjang_karakter",
    "keragaman_teks",
]


def get_available_account_models() -> list[dict]:
    _, acc_art, _ = get_artifacts()
    saved = acc_art.get("available_account_models")
    if isinstance(saved, list) and saved:
        return saved
    return AVAILABLE_ACCOUNT_MODELS_DEFAULT


def _find_scaler(acc_art: dict):
    for v in acc_art.values():
        if v is not None and hasattr(v, "transform") and hasattr(v, "mean_"):
            return v
    return None


def _find_kmeans(acc_art: dict):
    for k in ("kmeans", "kmeans_model", "km"):
        v = acc_art.get(k)
        if v is not None and hasattr(v, "cluster_centers_") and hasattr(v, "predict"):
            return v
    for v in acc_art.values():
        if v is not None and hasattr(v, "cluster_centers_") and hasattr(v, "predict"):
            return v
    return None


def _build_feature_matrix(multi_accounts: list[dict], acc_art: dict) -> np.ndarray:
    feat_cols = list(
        next(
            (v for k, v in acc_art.items() if "feat" in str(k).lower() or "col" in str(k).lower()),
            FEAT_COLS_FALLBACK,
        )
    )
    skewed_idx = list(acc_art.get("skewed_idx", [0, 1, 2, 3, 4, 5]))
    X_raw = np.array(
        [[float(a.get(c, 0.0) or 0.0) for c in feat_cols] for a in multi_accounts],
        dtype=float,
    )
    if len(X_raw) == 0:
        return X_raw
    X_raw[:, skewed_idx] = np.log1p(np.maximum(X_raw[:, skewed_idx], 0.0))
    scaler = _find_scaler(acc_art)
    return scaler.transform(X_raw) if scaler is not None else X_raw


def _summarize_accounts(accounts: list[dict]) -> dict:
    s = {
        "total_akun": len(accounts),
        "Data Tidak Cukup (1 Komentar)": 0,
        "Aktif Normal (>1 Komentar)": 0,
        "Terindikasi Bot / Anomali": 0,
    }
    for a in accounts:
        st = a.get("Status_Akun", "Aktif Normal (>1 Komentar)")
        s[st] = s.get(st, 0) + 1
    return s


def screen_accounts_with_model(rows: list[dict], account_model_name: str | None = None):
    """
    Menjalankan penyaringan akun Jalur A menggunakan salah satu dari 4 model
    yang mendukung .predict() secara langsung.
    """
    chosen = (account_model_name or DEFAULT_ACCOUNT_MODEL).strip()
    accounts, summary = screen_accounts_from_rows(rows)

    # Jalur default tetap 100% menggunakan fungsi asli src/predictor.py
    if not chosen or chosen == DEFAULT_ACCOUNT_MODEL:
        return accounts, summary

    _, acc_art, _ = get_artifacts()
    multi = [a for a in accounts if int(a.get("jumlah_komentar", 0)) > 1]
    if not multi:
        return accounts, summary

    X_sc = _build_feature_matrix(multi, acc_art)

    if chosen == "K-Means (k=3)":
        km = _find_kmeans(acc_art)
        if km is None:
            return accounts, summary
        preds = km.predict(X_sc)
        centers = km.cluster_centers_
        meta = acc_art.get("kmeans_meta") or {}
        org_cid = int(meta.get("organic_cluster", int(np.argmin(np.linalg.norm(centers, axis=1)))))
        dist_th = float(meta.get("dist_threshold", 2.65))
        scale_div = max(float(meta.get("score_scale", 8.0)), 1.0)
        labels_map = meta.get("cluster_labels") or {
            org_cid: "Interaksi Organik Wajar",
        }
        dists = np.linalg.norm(X_sc - centers[org_cid], axis=1)
        for idx, acc in enumerate(multi):
            cid = int(preds[idx])
            score = float(np.tanh((dists[idx] - dist_th) / scale_div) * 0.32)
            is_anom = score > 0.0
            acc["Skor_Anomali_IF"] = round(score, 4)
            acc["Status_Akun"] = "Terindikasi Bot / Anomali" if is_anom else "Aktif Normal (>1 Komentar)"
            default_lbl = (
                "Interaksi Organik Wajar"
                if cid == org_cid
                else ("Komentar Repetitif / Copy-Paste" if acc.get("rasio_duplikasi", 0) >= 0.35 else "Aktivitas Intensif / Lintas Thread")
            )
            acc["Sub_Profil_Perilaku"] = str(labels_map.get(cid, labels_map.get(str(cid), default_lbl)))

    elif chosen == "BIRCH (k=2)":
        birch = acc_art.get("birch_model")
        meta = acc_art.get("birch_meta") or {}
        if birch is None:
            raise ValueError("Model BIRCH (k=2) belum tersedia di artifacts/account_model.joblib. Jalankan patch terlebih dahulu.")
        preds = birch.predict(X_sc)
        norm_cid = int(meta.get("normal_cluster", 0))
        norm_center = np.asarray(meta.get("normal_center", np.zeros(X_sc.shape[1])), dtype=float)
        dist_th = float(meta.get("dist_threshold", 2.8))
        scale_div = max(float(meta.get("score_scale", 8.0)), 1.0)
        dists = np.linalg.norm(X_sc - norm_center, axis=1)
        for idx, acc in enumerate(multi):
            cid = int(preds[idx])
            is_anom = cid != norm_cid
            raw_score = float(np.tanh((dists[idx] - dist_th) / scale_div) * 0.32)
            # Pastikan tanda skor konsisten dengan keputusan klaster BIRCH
            score = max(0.01, raw_score) if is_anom else min(-0.01, raw_score)
            acc["Skor_Anomali_IF"] = round(score, 4)
            acc["Status_Akun"] = "Terindikasi Bot / Anomali" if is_anom else "Aktif Normal (>1 Komentar)"
            acc["Sub_Profil_Perilaku"] = "BIRCH Klaster Ekstrem (Anomali)" if is_anom else "BIRCH Klaster Normal"

    elif chosen == "GMM (k=3)":
        gmm = acc_art.get("gmm_model")
        meta = acc_art.get("gmm_meta") or {}
        if gmm is None:
            raise ValueError("Model GMM (k=3) belum tersedia di artifacts/account_model.joblib. Jalankan patch terlebih dahulu.")
        preds = gmm.predict(X_sc)
        nll = -gmm.score_samples(X_sc)
        nll_th = float(meta.get("nll_threshold", float(np.percentile(nll, 95)) if len(nll) >= 5 else 10.0))
        scale_div = max(float(meta.get("score_scale", 25.0)), 1.0)
        labels_map = meta.get("component_labels") or {}
        for idx, acc in enumerate(multi):
            cid = int(preds[idx])
            score = float(np.tanh((nll[idx] - nll_th) / scale_div) * 0.32)
            is_anom = score > 0.0
            acc["Skor_Anomali_IF"] = round(score, 4)
            acc["Status_Akun"] = "Terindikasi Bot / Anomali" if is_anom else "Aktif Normal (>1 Komentar)"
            fallback_lbl = f"GMM Komponen {cid}"
            acc["Sub_Profil_Perilaku"] = str(labels_map.get(cid, labels_map.get(str(cid), fallback_lbl)))

    else:
        return accounts, summary

    accounts.sort(key=lambda x: (x["Skor_Anomali_IF"] is not None, x["Skor_Anomali_IF"] or -999.0), reverse=True)
    return accounts, _summarize_accounts(accounts)


def run_hybrid_with_account_model(
    rows: list[dict],
    threshold: float = 0.45,
    model_name: str | None = None,
    account_model_name: str | None = None,
) -> dict:
    """
    Pipeline integrasi Jalur A x Jalur B yang mendukung pemilihan model Jalur A
    (IF+KMeans, K-Means, BIRCH, atau GMM) sekaligus model Jalur B (5 algoritma).
    """
    accounts, acc_summary = screen_accounts_with_model(rows, account_model_name=account_model_name)
    bot_ids = {
        a["Account_ID"]
        for a in accounts
        if a.get("Status_Akun") == "Terindikasi Bot / Anomali"
    }

    batch_res = predict_batch_from_rows(rows, threshold=threshold, model_name=model_name)
    pred_rows = batch_res.get("data", [])

    before = {"Positif": 0, "Negatif": 0, "Netral": 0}
    after = {"Positif": 0, "Negatif": 0, "Netral": 0}
    removed_comments = 0
    trend_map: dict[str, dict] = {}
    compact_list = []

    for idx, pr in enumerate(pred_rows):
        orig = rows[idx] if idx < len(rows) else {}
        plat = str(pr.get("Platform") or orig.get("Platform") or "Umum").strip()
        user = str(pr.get("Username") or orig.get("Username") or "").strip()
        if plat == "Kaskus":
            user = user.lstrip("@")
        acc_id = f"{plat} | {user}"
        is_bot = acc_id in bot_ids

        sent = str(pr.get("Prediksi_Sentimen", "Netral"))
        conf = float(pr.get("Confidence", 0.0) or 0.0)
        before[sent] = before.get(sent, 0) + 1
        if is_bot:
            removed_comments += 1
        else:
            after[sent] = after.get(sent, 0) + 1

        raw_tgl = str(orig.get("Tanggal") or pr.get("Tanggal") or "").strip()
        day_key = raw_tgl[:10] if len(raw_tgl) >= 10 and raw_tgl[4] == "-" and raw_tgl[7] == "-" else ""
        if day_key:
            bucket = trend_map.setdefault(day_key, {"b_tot": 0, "b_neg": 0, "a_tot": 0, "a_neg": 0})
            bucket["b_tot"] += 1
            if sent == "Negatif":
                bucket["b_neg"] += 1
            if not is_bot:
                bucket["a_tot"] += 1
                if sent == "Negatif":
                    bucket["a_neg"] += 1

        if len(compact_list) < 15000:
            compact_list.append({"s": sent, "c": round(conf, 4), "b": bool(is_bot), "t": day_key})

    tot_before = len(pred_rows)
    tot_after = max(tot_before - removed_comments, 0)

    tabel_pergeseran = []
    for cls in ("Positif", "Negatif", "Netral"):
        bp = (before[cls] / tot_before * 100.0) if tot_before else 0.0
        ap = (after[cls] / tot_after * 100.0) if tot_after else 0.0
        tabel_pergeseran.append({
            "kelas": cls,
            "sebelum_jumlah": before[cls],
            "sebelum_persen": round(bp, 2),
            "sesudah_jumlah": after[cls],
            "sesudah_persen": round(ap, 2),
            "pergeseran_poin": round(ap - bp, 2),
        })

    tren_tanggal = []
    for tgl in sorted(trend_map.keys()):
        b = trend_map[tgl]
        tren_tanggal.append({
            "tanggal": tgl,
            "sebelum_total": b["b_tot"],
            "sesudah_total": b["a_tot"],
            "sebelum_neg_pct": round((b["b_neg"] / b["b_tot"] * 100.0) if b["b_tot"] else 0.0, 2),
            "sesudah_neg_pct": round((b["a_neg"] / b["a_tot"] * 100.0) if b["a_tot"] else 0.0, 2),
        })

    return {
        "total_sebelum": tot_before,
        "komentar_bot_disaring": removed_comments,
        "akun_bot_terdeteksi": len(bot_ids),
        "total_sesudah": tot_after,
        "sebelum": before,
        "sesudah": after,
        "tabel_pergeseran": tabel_pergeseran,
        "tren_tanggal": tren_tanggal,
        "per_komentar_ringkas": compact_list,
        "model_akun_digunakan": account_model_name or DEFAULT_ACCOUNT_MODEL,
        "ringkasan_akun": acc_summary,
    }
