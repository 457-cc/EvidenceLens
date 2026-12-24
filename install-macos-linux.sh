#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"

PY="${DSH_EVIDENCE_LENS_PYTHON:-}"
if [ -z "$PY" ]; then
  for candidate in \
    "$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/bin/python3" \
    "$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/python/bin/python"
  do
    if [ -x "$candidate" ]; then PY="$candidate"; break; fi
  done
fi
if [ -z "$PY" ]; then
  if command -v python3 >/dev/null 2>&1; then PY="$(command -v python3)"; elif command -v python >/dev/null 2>&1; then PY="$(command -v python)"; fi
fi

if [ -z "$PY" ]; then
  echo "[EvidenceLens] Python 3.10+ was not found. Install Python or set DSH_EVIDENCE_LENS_PYTHON."
  exit 1
fi

echo "[EvidenceLens] Using Python: $PY"
if ! "$PY" -c "import pypdf, pptx, docx" >/dev/null 2>&1; then
  echo "[EvidenceLens] Installing dependencies pypdf, python-pptx and python-docx..."
  "$PY" -m pip install -r requirements.txt
fi

"$PY" -c "import pypdf,pptx,docx,sys; print('[EvidenceLens] Python + pypdf + python-pptx + python-docx ready:', sys.executable)"
echo
echo "Next: open DeepSeek Harness -> Plugins -> Add plugin -> select this folder:"
echo "  $(pwd)"
echo "Then start a new session. No Python path editing is needed in normal installations."
