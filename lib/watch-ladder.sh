#!/bin/sh
# Wait for a stable window (3 consecutive OK probes 30s apart), then run the ladder.
cd /workspace/instaway
probe() {
  node -e '
(async()=>{try{const r=await fetch("https://aznbxrzwtzwstukiltwj.supabase.co/auth/v1/health",{headers:{apikey:"sb_publishable_16fBkZI6I4HRBrk-UyEabw_qzX3lMso"},signal:AbortSignal.timeout(9000)});console.log(r.ok?"UP":"BAD");}catch(e){console.log("HANG");}})();' 2>/dev/null | tail -1
}
OK=0
while [ $OK -lt 3 ]; do
  R=$(probe); echo "$(date +%H:%M:%S) $R" >> logs/watch.log
  if [ "$R" = "UP" ]; then OK=$((OK+1)); else OK=0; fi
  sleep 30
done
echo "$(date +%H:%M:%S) stable window, starting ladder" >> logs/watch.log
./lib/ladder.sh >> logs/watch.log 2>&1
echo "$(date +%H:%M:%S) ladder finished" >> logs/watch.log
