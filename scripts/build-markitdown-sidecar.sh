#!/usr/bin/env bash
# Baut markitdown als eigenständigen Tauri-Sidecar (kein Runtime-Python nötig).
# Nutzung: scripts/build-markitdown-sidecar.sh   (optional: PYTHON=python3.12)
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/.." && pwd)"
TRIPLE="$(rustc -vV | sed -n 's/host: //p')"
OUT="$ROOT/src-tauri/binaries"
PYTHON="${PYTHON:-python3.12}"

echo "→ Target-Triple: $TRIPLE"
echo "→ Python:        $($PYTHON --version)"

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

"$PYTHON" -m venv "$WORK/venv"
# shellcheck disable=SC1091
source "$WORK/venv/bin/activate"
pip install --quiet --upgrade pip
# PDF- und PPTX-Unterstützung + PyInstaller
pip install --quiet "markitdown[pdf,pptx]" pyinstaller

mkdir -p "$OUT"
# --collect-all zieht Daten-/Modelldateien mit (magika-Modelle für die
# Dateityp-Erkennung, markitdown-Konverter, PDF/PPTX-Parser).
pyinstaller --onefile --name markitdown \
  --collect-all magika \
  --collect-all markitdown \
  --collect-all pdfminer \
  --collect-all pptx \
  --distpath "$WORK/dist" --workpath "$WORK/build" --specpath "$WORK" \
  "$HERE/markitdown_cli.py"

cp "$WORK/dist/markitdown" "$OUT/markitdown-$TRIPLE"
chmod +x "$OUT/markitdown-$TRIPLE"
echo "✓ Sidecar gebaut: $OUT/markitdown-$TRIPLE"
