#!/bin/bash
set -eu

cd "$(dirname "$0")"
if [[ $# -gt 1 || ( $# -eq 1 && $1 != --with-model ) ]]; then
    echo "Usage: ./start-app.sh [--with-model]" >&2
    exit 2
fi
if ! command -v npm >/dev/null || ! node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 22 ? 0 : 1)'; then
    echo "Tryp Transit requires Node.js 22+ and npm." >&2
    exit 1
fi

# Only the launcher signals its own children. The stop script requests shutdown in this worktree.
mkdir -p pids
if ! mkdir pids/launcher; then
    echo "A launcher already owns this checkout. If it crashed, check for running services before removing pids/launcher." >&2
    exit 1
fi
web_pid=
model_pid=
cleanup() {
    for pid in "$web_pid" "$model_pid"; do
        if [[ -n "$pid" ]] && kill -0 "$pid" 2>/dev/null; then
            kill -TERM "$pid"
        fi
    done
    wait
    rm -f pids/launcher/stop
    rmdir pids/launcher
}
trap cleanup EXIT
trap 'exit 0' INT TERM

if [[ ! -f src/.env.local ]]; then
    cp src/.env.example src/.env.local
fi
if [[ ! -x src/node_modules/.bin/next ]]; then
    (cd src && npm run lockfile:check && npm ci)
fi

if [[ ${1:-} == --with-model ]]; then
    if [[ ! -x model_service/venv/bin/python ]]; then
        python3 -m venv model_service/venv
        model_service/venv/bin/python -m pip install -r model_service/requirements.txt
    fi
    (cd model_service && exec venv/bin/python app.py) &
    model_pid=$!
fi

(cd src && exec node_modules/.bin/next dev --hostname 127.0.0.1 --port "${PORT:-3000}") &
web_pid=$!
echo "Press Ctrl+C to stop this checkout. Web configuration: /api/health"
while [[ ! -e pids/launcher/stop ]]; do
    if ! kill -0 "$web_pid" 2>/dev/null; then
        wait "$web_pid"
        exit 0
    fi
    if [[ -n "$model_pid" ]] && ! kill -0 "$model_pid" 2>/dev/null; then
        echo "The optional forecasting service exited." >&2
        exit 1
    fi
    sleep 1
done
