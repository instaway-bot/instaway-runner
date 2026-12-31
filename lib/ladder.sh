#!/bin/sh
# Ladder: 40 -> 65 -> 100 -> 140. Stops at the first step that does not hold.
cd /workspace/instaway
STOP=""
# guard: only start when the API answers
H=$(node -e '(async()=>{try{const r=await fetch("https://aznbxrzwtzwstukiltwj.supabase.co/auth/v1/health",{headers:{apikey:"sb_publishable_16fBkZI6I4HRBrk-UyEabw_qzX3lMso"},signal:AbortSignal.timeout(9000)});console.log(r.ok?"UP":"BAD");}catch(e){console.log("HANG");}})();')
if [ "$H" != "UP" ]; then echo "$(date +%H:%M:%S) guard: api down ($H), skipping ladder" >> logs/ladder-summary.txt; exit 0; fi
node lib/refresh2.js 240 > logs/ladder-refresh.log 2>&1
H2=$(node -e '(async()=>{try{const r=await fetch("https://aznbxrzwtzwstukiltwj.supabase.co/auth/v1/health",{headers:{apikey:"sb_publishable_16fBkZI6I4HRBrk-UyEabw_qzX3lMso"},signal:AbortSignal.timeout(9000)});console.log(r.ok?"UP":"BAD");}catch(e){console.log("HANG");}})();')
if [ "$H2" != "UP" ]; then echo "$(date +%H:%M:%S) guard2: api down after refresh, skipping" >> logs/ladder-summary.txt; exit 0; fi
for N in 40 65 100 140; do
  [ -n "$STOP" ] && break
  node lib/mkplan.js $N > logs/ladder-plan-$N.log 2>&1
  LABEL=n$N DURATION_SEC=150 HB_MS=8000 CONC=16 node lib/run3.js > logs/ladder-$N.out 2>&1
  R=$(tail -1 logs/ladder-$N.out)
  echo "$N $R" >> logs/ladder-summary.txt
  LIVE=$(echo "$R" | grep -o '"live":[0-9]*' | cut -d: -f2)
  if [ -z "$LIVE" ] || [ "$LIVE" -lt $((N*7/10)) ]; then STOP="$N"; fi
  sleep 45
done
echo "ladder done stop=$STOP" >> logs/ladder-summary.txt
