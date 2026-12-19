#!/bin/bash
set -eu

cd "$(dirname "$0")"
if [[ ! -d pids/launcher ]]; then
    echo "No app started by ./start-app.sh in this checkout."
    exit 0
fi

touch pids/launcher/stop
for attempt in {1..15}; do
    if [[ ! -d pids/launcher ]]; then
        echo "Stopped this checkout's launcher."
        exit 0
    fi
    sleep 1
done
echo "Shutdown not confirmed. Check the terminal running ./start-app.sh." >&2
exit 1
