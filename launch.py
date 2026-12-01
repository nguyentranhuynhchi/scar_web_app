"""Unified 1-choice Web / Desktop App launcher for SCAR Clinical CMR Workstation.

Usage:
  python launch.py                # Interactive choice: [1] Web Browser  [2] Desktop App  [3] Dev Mode
  python launch.py --mode web     # Start FastAPI (serving built frontend) and open default Web browser
  python launch.py --mode app     # Start FastAPI and open standalone native Desktop App window
  python launch.py --mode dev     # Start FastAPI (:8000) + Vite HMR dev server (:5173)
"""
from __future__ import annotations

import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

ROOT = Path(__file__).resolve().parent
BACKEND_DIR = ROOT / "backend"
FRONTEND_DIR = ROOT / "frontend"
DIST_DIR = FRONTEND_DIR / "dist"


def _wait_for_server(url: str, timeout_s: float = 20.0) -> bool:
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.25)
    return False


def _ensure_frontend_built() -> None:
    if (DIST_DIR / "index.html").is_file():
        return
    print("[SCAR] frontend/dist not found. Building React + PWA frontend once...")
    npm = shutil.which("npm") or shutil.which("npm.cmd")
    if not npm:
        raise RuntimeError("npm was not found on PATH. Please install Node.js or run 'npm run build' in frontend/.")
    if not (FRONTEND_DIR / "node_modules").is_dir():
        subprocess.run([npm, "install"], cwd=str(FRONTEND_DIR), check=True)
    subprocess.run([npm, "run", "build"], cwd=str(FRONTEND_DIR), check=True)


def _find_chromium_for_app_window() -> str | None:
    candidates = [
        shutil.which("msedge"),
        shutil.which("chrome"),
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
        r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    ]
    for c in candidates:
        if c and Path(c).is_file():
            return str(c)
    return None


def _run_uvicorn_thread(host: str, port: int) -> None:
    if str(BACKEND_DIR) not in sys.path:
        sys.path.insert(0, str(BACKEND_DIR))
    import uvicorn

    uvicorn.run("main:app", host=host, port=port, log_level="info")


def run_web_mode(host: str, port: int) -> None:
    _ensure_frontend_built()
    url = f"http://{host}:{port}"
    print(f"[SCAR] Starting Web Workstation at {url} ...")

    def _open_when_ready() -> None:
        if _wait_for_server(f"{url}/api/health"):
            webbrowser.open(url)

    threading.Thread(target=_open_when_ready, daemon=True).start()
    _run_uvicorn_thread(host, port)


def run_app_mode(host: str, port: int) -> None:
    _ensure_frontend_built()
    url = f"http://{host}:{port}"
    print(f"[SCAR] Starting Desktop App Workstation at {url} ...")

    server_thread = threading.Thread(target=_run_uvicorn_thread, args=(host, port), daemon=True)
    server_thread.start()

    if not _wait_for_server(f"{url}/api/health", timeout_s=25.0):
        raise RuntimeError("Backend API failed to start within timeout.")

    # Priority 1: Native pywebview window (if installed)
    try:
        import webview  # type: ignore

        webview.create_window(
            title="SCAR — Clinical CMR Segmentation Workstation",
            url=url,
            width=1480,
            height=920,
            min_size=(1120, 700),
            background_color="#0A0D12",
        )
        webview.start()
        return
    except ImportError:
        pass

    # Priority 2: Standalone frameless Chromium/Edge --app window (built-in on Windows, 0 extra installs)
    browser_exe = _find_chromium_for_app_window()
    if browser_exe:
        print(f"[SCAR] Opening standalone Desktop App window via {Path(browser_exe).name} --app")
        proc = subprocess.Popen(
            [
                browser_exe,
                f"--app={url}",
                "--window-size=1480,920",
                "--new-window",
            ]
        )
        try:
            proc.wait()
        except KeyboardInterrupt:
            proc.terminate()
        return

    # Fallback: system browser
    print("[SCAR] Neither pywebview nor Edge/Chrome found; falling back to default browser.")
    webbrowser.open(url)
    try:
        while True:
            time.sleep(1.0)
    except KeyboardInterrupt:
        pass


def run_dev_mode(host: str, port: int) -> None:
    print(f"[SCAR] Dev Mode: Backend -> http://{host}:{port} | Frontend Vite -> http://127.0.0.1:5173")
    npm = shutil.which("npm") or shutil.which("npm.cmd")
    if not npm:
        raise RuntimeError("npm not found on PATH.")

    backend_proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "main:app", "--host", host, "--port", str(port), "--reload"],
        cwd=str(BACKEND_DIR),
    )
    frontend_proc = subprocess.Popen([npm, "run", "dev"], cwd=str(FRONTEND_DIR))

    try:
        backend_proc.wait()
    except KeyboardInterrupt:
        pass
    finally:
        frontend_proc.terminate()
        backend_proc.terminate()


def main() -> None:
    parser = argparse.ArgumentParser(description="SCAR Clinical CMR Workstation Launcher (Web / Desktop App)")
    parser.add_argument(
        "--mode",
        choices=["web", "app", "dev"],
        default=None,
        help="Launch mode: 'web' (browser), 'app' (standalone desktop window), or 'dev' (hot reload)",
    )
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    mode = args.mode
    if mode is None:
        print("=" * 60)
        print("  SCAR Clinical CMR Segmentation Workstation")
        print("  MyoPS380 & MyoPS++ | mmFormer & SAMed | 2D + 3D Virtual Heart")
        print("=" * 60)
        print("  [1] Web Mode         (Open in Browser + 1-click PWA Install)")
        print("  [2] Desktop App Mode (Standalone Frameless Desktop Window)")
        print("  [3] Developer Mode   (FastAPI :8000 + Vite HMR :5173)")
        print("-" * 60)
        choice = input("Select launch mode [1/2/3] (default 1): ").strip() or "1"
        mode = {"1": "web", "2": "app", "3": "dev"}.get(choice, "web")

    if mode == "web":
        run_web_mode(args.host, args.port)
    elif mode == "app":
        run_app_mode(args.host, args.port)
    else:
        run_dev_mode(args.host, args.port)


if __name__ == "__main__":
    main()
