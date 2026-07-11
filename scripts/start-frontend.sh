#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
FRONTEND_DIR="$ROOT_DIR/frontend"

if [[ ! -f "$FRONTEND_DIR/.env" ]]; then
  echo "Frontend error: missing frontend/.env. Copy frontend/.env.example and add your values." >&2
  exit 1
fi
if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
  echo "Frontend error: dependencies are missing. Run 'bash scripts/setup.sh' first." >&2
  exit 1
fi

cd "$FRONTEND_DIR"
export BROWSER="${BROWSER:-none}"
export PORT=3000
if command -v yarn >/dev/null; then
  exec yarn start
elif command -v corepack >/dev/null; then
  exec corepack yarn start
else
  echo "Frontend error: Yarn Classic or Corepack is required." >&2
  exit 1
fi
