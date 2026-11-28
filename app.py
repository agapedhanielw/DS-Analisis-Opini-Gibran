"""
Local 1-Click Launcher untuk Aplikasi Web (VS Code)
Jalankan file ini dengan klik tombol Run di VS Code:
1. Otomatis memeriksa & menginstal library yang belum ada (Flask, NumPy, Scikit-Learn, Joblib).
2. Menerapkan patch kompatibilitas lintas versi scikit-learn untuk model LogisticRegression.
3. Menjalankan backend Flask (api/index.py) + frontend (public/) dan membuka browser otomatis.
"""

import importlib.util
import subprocess
import sys
import threading
import webbrowser
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

REQUIRED_PACKAGES = {
    "flask": "flask>=3.0.0",
    "numpy": "numpy>=1.26.0",
    "sklearn": "scikit-learn",
    "joblib": "joblib>=1.4.0",
}


def ensure_dependencies():
    """Otomatis menginstal dependensi yang belum terpasang pada interpreter Python aktif."""
    missing = [
        pkg_spec
        for module_name, pkg_spec in REQUIRED_PACKAGES.items()
        if importlib.util.find_spec(module_name) is None
    ]
    if missing:
        print(f"[SETUP] Menginstal library yang belum tersedia: {', '.join(missing)} ...")
        subprocess.check_call([sys.executable, "-m", "pip", "install", *missing])
        print("[SETUP] Instalasi selesai.\n")


def open_browser(url: str):
    webbrowser.open(url)


def main():
    ensure_dependencies()

    # Validasi artefak & patch kompatibilitas lintas versi scikit-learn
    from src.predictor import get_artifacts

    sent_art, _, _ = get_artifacts()
    clf = sent_art.get("classifier")
    if clf is not None and not hasattr(clf, "multi_class"):
        clf.multi_class = "auto"

    from api.index import app

    host = "127.0.0.1"
    port = 5000
    url = f"http://{host}:{port}"

    print("=" * 60)
    print(f"Aplikasi Web Aktif di: {url}")
    print("Tekan Ctrl + C di terminal untuk menghentikan server.")
    print("=" * 60)

    # Buka browser otomatis 1,2 detik setelah server siap
    threading.Timer(1.2, open_browser, args=(url,)).start()
    app.run(debug=False, host=host, port=port, use_reloader=False)


if __name__ == "__main__":
    main()