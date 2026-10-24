#!/usr/bin/env bash
set -euo pipefail

URL="${1:-http://localhost:8000/checkout}"
COUNT="${2:-300}"

echo "Sending $COUNT requests to $URL ..."
for i in $(seq 1 "$COUNT"); do
  curl -s -o /dev/null -w "%{http_code}\n" "$URL"
  sleep 0.2
done | sort | uniq -c
