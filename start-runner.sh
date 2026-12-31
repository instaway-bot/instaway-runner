#!/bin/sh
cd /workspace/instaway
while true; do
  node lib/rotate.js >> logs/rotate.log 2>&1
  env LIMIT=200 DURATION_SEC=1200 HB_MS=12000 CONC=24 node lib/run2.js >> logs/daemon.out 2>&1
  echo "cycle done $(date +%H:%M:%S)" >> logs/rotate.log
  sleep 3
done
