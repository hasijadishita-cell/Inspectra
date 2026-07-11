#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(CDPATH= cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(CDPATH= cd -- "$SCRIPT_DIR/.." && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"

for example in "$BACKEND_DIR/.env.example" "$FRONTEND_DIR/.env.example"; do
  if [[ ! -f "$example" ]]; then
    echo "Setup error: required example file is missing: $example" >&2
    exit 1
  fi
done

missing_env=0
for env_file in "$BACKEND_DIR/.env" "$FRONTEND_DIR/.env"; do
  if [[ ! -f "$env_file" ]]; then
    echo "Setup error: missing $env_file" >&2
    missing_env=1
  fi
done
if [[ "$missing_env" -ne 0 ]]; then
  echo "Copy each .env.example to .env, add your Supabase values, and rerun setup." >&2
  exit 1
fi

command -v python3 >/dev/null || { echo "Setup error: python3 is required." >&2; exit 1; }
command -v node >/dev/null || { echo "Setup error: Node.js 22.20.0 is required." >&2; exit 1; }

node_version="$(node --version)"
if [[ "$node_version" != "v22.20.0" ]]; then
  echo "Setup error: expected Node.js v22.20.0 from frontend/.nvmrc, found $node_version." >&2
  echo "Run 'cd frontend && nvm use', then rerun setup." >&2
  exit 1
fi

if [[ ! -x "$BACKEND_DIR/.venv/bin/python" ]]; then
  echo "Creating backend virtual environment..."
  python3 -m venv "$BACKEND_DIR/.venv"
fi

echo "Installing backend dependencies..."
"$BACKEND_DIR/.venv/bin/python" -m pip install -r "$BACKEND_DIR/requirements.txt"

echo "Installing frontend dependencies with Yarn Classic..."
cd "$FRONTEND_DIR"
if command -v yarn >/dev/null; then
  yarn_version="$(yarn --version)"
  [[ "$yarn_version" == 1.22.* ]] || { echo "Setup error: Yarn Classic 1.22.x is required; found $yarn_version." >&2; exit 1; }
  yarn install --frozen-lockfile
elif command -v corepack >/dev/null; then
  corepack yarn install --frozen-lockfile
else
  echo "Setup error: Yarn Classic or Corepack is required." >&2
  exit 1
fi

echo "Setup complete. Start both services with: bash scripts/dev.sh"
