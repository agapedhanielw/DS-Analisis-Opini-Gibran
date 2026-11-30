import sys
import traceback
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import parse_qsl, urlencode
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
    run_hybrid_from_rows,
)
from src.account_alt_models import (
    DEFAULT_ACCOUNT_MODEL,
    get_available_account_models,
    screen_accounts_with_model,
    run_hybrid_with_account_model,
)


class VercelPathRestoreMiddleware:
    def __init__(self, wsgi_app):
        self.wsgi_app = wsgi_app

    def __call__(self, environ, start_response):
        qs = environ.get("QUERY_STRING", "")
        if "__vpath=" in qs:
            pairs = parse_qsl(qs, keep_blank_values=True)
            new_pairs = []
            restored_path = None
            for k, v in pairs:
                if k == "__vpath":
                    restored_path = v
                else:
                    new_pairs.append((k, v))
            if restored_path:
                environ["PATH_INFO"] = restored_path
                environ["QUERY_STRING"] = urlencode(new_pairs)
        return self.wsgi_app(environ, start_response)


app = Flask(__name__, static_folder=str(ROOT_DIR / "public"), static_url_path="")
app.wsgi_app = VercelPathRestoreMiddleware(app.wsgi_app)


@app.errorhandler(404)
def handle_404(err):
    return jsonify({
        "status": "error",
        "error": f"Endpoint tidak ditemukan: {request.method} {request.path}",
    }), 404


@app.errorhandler(Exception)
def handle_exception(exc):
    return jsonify({
        "status": "error",
        "error": str(exc),
        "path": request.path,
        "method": request.method,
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
            "model_akun": DEFAULT_ACCOUNT_MODEL,
            "available_models": get_available_models(),
            "available_account_models": get_available_account_models(),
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
        account_model_name = None
        use_demo = request.form.get("use_demo", "false").lower() == "true"
        if use_demo:
            account_model_name = request.form.get("account_model_name") or None
            rows = parse_csv_rows(load_demo_csv_text())
        elif "file" in request.files:
            account_model_name = request.form.get("account_model_name") or None
            f_obj = request.files["file"]
            rows = parse_uploaded_file_bytes(f_obj.read(), f_obj.filename or "")
        else:
            payload = request.get_json(silent=True) or {}
            account_model_name = payload.get("account_model_name") or None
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

        accounts, summary = screen_accounts_with_model(rows, account_model_name=account_model_name)
        return jsonify({
            "ringkasan": summary,
            "data": accounts,
            "model_akun_digunakan": account_model_name or DEFAULT_ACCOUNT_MODEL,
        })
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


@app.route("/api/hybrid", methods=["POST"])
@app.route("/hybrid", methods=["POST"])
def api_hybrid():
    try:
        threshold = float(request.form.get("threshold", 0.45))
        use_demo = request.form.get("use_demo", "false").lower() == "true"
        model_name = request.form.get("model_name") or None
        account_model_name = request.form.get("account_model_name") or None

        if use_demo:
            rows = parse_csv_rows(load_demo_csv_text())
        else:
            if "file" not in request.files:
                return jsonify({"error": "File CSV atau XLSX belum diunggah."}), 400
            f_obj = request.files["file"]
            rows = parse_uploaded_file_bytes(f_obj.read(), f_obj.filename or "")

        if not account_model_name or account_model_name == DEFAULT_ACCOUNT_MODEL:
            return jsonify(run_hybrid_from_rows(rows, threshold=threshold, model_name=model_name))
        return jsonify(
            run_hybrid_with_account_model(
                rows,
                threshold=threshold,
                model_name=model_name,
                account_model_name=account_model_name,
            )
        )
    except Exception as exc:
        return jsonify({"error": str(exc)}), 400


if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)
