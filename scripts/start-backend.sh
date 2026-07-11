#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"

if [[ ! -f "$BACKEND_DIR/.env" ]]; then
  echo "Backend error: missing backend/.env. Copy backend/.env.example and add your values." >&2
  exit 1
fi
if [[ ! -x "$BACKEND_DIR/.venv/bin/python" ]]; then
  echo "Backend error: backend/.venv is missing. Run 'bash scripts/setup.sh' first." >&2
  exit 1
fi

cd "$BACKEND_DIR"
exec "$BACKEND_DIR/.venv/bin/python" -m uvicorn server:app --reload --host 127.0.0.1 --port 8000
