import sys
import traceback
from datetime import datetime, timedelta
from pathlib import Path
from flask import Flask, jsonify, request

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from src.preprocessing import parse_csv_rows, parse_uploaded_file_bytes
from src.predictor import (
    get_artifacts,
    get_available_models,
    load_demo_csv_text,
    predict_single,
    predict_batch_from_rows,
    screen_accounts_from_rows,
    run_hybrid_from_rows,
)

app = Flask(__name__, static_folder=str(ROOT_DIR / "public"), static_url_path="")


@app.errorhandler(404)
def handle_404(err):
    return jsonify({
        "status": "error",
        "error": f"Endpoint tidak ditemukan: {request.path}",
    }), 404


@app.errorhandler(Exception)
def handle_exception(exc):
    return jsonify({
        "status": "error",
        "error": str(exc),
        "detail": traceback.format_exc().splitlines()[-3:],
    }), 500


@app.route("/")
def serve_frontend():
    return app.send_static_file("index.html")


@app.route("/api/health", methods=["GET"])
@app.route("/health", methods=["GET"])
def api_health():
    try:
        sent_art, acc_art, metrics = get_artifacts()
        return jsonify({
            "status": "ok",
            "model_sentimen": sent_art.get("model_name", "Linear SVM (Calibrated)"),
            "model_akun": acc_art.get("model_name", "Isolation Forest + K-Means (k=3)"),
            "available_models": get_available_models(),
            "metrics": metrics,
        })
    except Exception as exc:
        return jsonify({"status": "error", "error": str(exc)}), 500


@app.route("/api/predict/single", methods=["POST"])
@app.route("/predict/single", methods=["POST"])
def api_predict_single():
    try:
        payload = request.get_json(silent=True) or {}
        text = str(payload.get("text", "")).strip()
        threshold = float(payload.get("threshold", 0.45))
        model_name = payload.get("model_name") or None
        if not text:
            return jsonify({"error": "Teks komentar tidak boleh kosong."}), 400
        return jsonify(predict_single(text, threshold=threshold, model_name=model_name))
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


@app.route("/api/predict/batch", methods=["POST"])
@app.route("/predict/batch", methods=["POST"])
def api_predict_batch():
    try:
        threshold = float(request.form.get("threshold", 0.45))
        use_demo = request.form.get("use_demo", "false").lower() == "true"
        model_name = request.form.get("model_name") or None

        if use_demo:
            rows = parse_csv_rows(load_demo_csv_text())
        else:
            if "file" not in request.files:
                return jsonify({"error": "File CSV atau XLSX belum diunggah."}), 400
            f_obj = request.files["file"]
            rows = parse_uploaded_file_bytes(f_obj.read(), f_obj.filename or "")

        return jsonify(predict_batch_from_rows(rows, threshold=threshold, model_name=model_name))
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/accounts/screen", methods=["POST"])
@app.route("/accounts/screen", methods=["POST"])
def api_screen_accounts():
    try:
        use_demo = request.form.get("use_demo", "false").lower() == "true"
        if use_demo:
            rows = parse_csv_rows(load_demo_csv_text())
        elif "file" in request.files:
            f_obj = request.files["file"]
            rows = parse_uploaded_file_bytes(f_obj.read(), f_obj.filename or "")
        else:
            payload = request.get_json(silent=True) or {}
            platform = str(payload.get("platform", "YouTube")).strip()
            username = str(payload.get("username", "@akun_uji")).strip()
            interval_min = int(payload.get("interval_menit", 1))
            comments = [c.strip() for c in payload.get("comments", []) if str(c).strip()]

            if len(comments) < 2:
                return jsonify({"error": "Masukkan minimal 2 komentar untuk evaluasi perilaku akun."}), 400

            base_dt = datetime(2026, 11, 15, 10, 0, 0)
            csv_lines = ["Platform,Source_ID,Tanggal,Username,Komentar"]
            for idx, txt in enumerate(comments):
                dt_str = (base_dt + timedelta(minutes=idx * interval_min)).strftime("%Y-%m-%d %H:%M:%S")
                safe_txt = txt.replace('"', '""')
                csv_lines.append(f'{platform},vid_simulasi,{dt_str},{username},"{safe_txt}"')
            rows = parse_csv_rows("\n".join(csv_lines))

        accounts, summary = screen_accounts_from_rows(rows)
        return jsonify({"ringkasan": summary, "data": accounts})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/hybrid", methods=["POST"])
@app.route("/hybrid", methods=["POST"])
def api_hybrid():
    try:
        threshold = float(request.form.get("threshold", 0.45))
        use_demo = request.form.get("use_demo", "false").lower() == "true"
        model_name = request.form.get("model_name") or None
        if use_demo:
            rows = parse_csv_rows(load_demo_csv_text())
        else:
            if "file" not in request.files:
                return jsonify({"error": "File CSV atau XLSX belum diunggah."}), 400
            f_obj = request.files["file"]
            rows = parse_uploaded_file_bytes(f_obj.read(), f_obj.filename or "")

        return jsonify(run_hybrid_from_rows(rows, threshold=threshold, model_name=model_name))
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)
