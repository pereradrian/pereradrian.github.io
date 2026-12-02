"""Build the downloadable CV PDF (assets/cv/Adrian_Munoz_Perera_CV.pdf) from cv.json.

    python tools/build_cv_pdf.py

Serves the site locally, prints the CV page (?pdf mode: absolute links to the live site) with headless Chrome/Edge
and with the browser's own header/footer turned off, so the file has no URL, page numbers or date in the margins.
Re-run it whenever cv.json (or the print stylesheet) changes, then commit the PDF.
"""
import functools
import http.server
import os
import shutil
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets" / "cv" / "Adrian_Munoz_Perera_CV.pdf"
PORT = 8799

CANDIDATES = [
    os.environ.get("CHROME", ""),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
]
chrome = next((c for c in CANDIDATES if c and Path(c).exists()), None) or shutil.which("chrome") or shutil.which("chromium")
if not chrome:
    sys.exit("No Chrome/Chromium/Edge found. Set the CHROME environment variable to its path.")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", PORT), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()

OUT.parent.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory() as prof:
    cmd = [chrome, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", f"--user-data-dir={prof}",
           "--virtual-time-budget=10000", f"--print-to-pdf={OUT}", f"http://127.0.0.1:{PORT}/?pdf=1"]
    subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120)
server.shutdown()
print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB)")
