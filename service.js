/* Instaway QA session runner as a hosted service.
   - loads accounts from /data/accounts.json (persistent disk) or ACCOUNTS_JSON env
   - keeps every account signed in and in its room, with chat/mic/nav activity
   - persists rotated refresh tokens back to the disk file
   - exposes /health and /status for keep-alive pings
   No secrets in the repo: tokens live on the disk volume or in the platform's env. */
const http=require('http'), fs=require('fs'), path=require('path');
const DATA=process.env.DATA_DIR||'/tmp/data'; try{fs.mkdirSync(DATA,{recursive:true});}catch(e){}
const FILE=path.join(DATA,'accounts.json');
const HB_MS=Number(process.env.HB_MS||12000), CONC=Number(process.env.CONC||32);
const SUP=process.env.SUPABASE_URL, KEY=process.env.SUPABASE_ANON_KEY;
if(!SUP||!KEY){ console.error('SUPABASE_URL / SUPABASE_ANON_KEY env required'); process.exit(1); }
if(!fs.existsSync(FILE)){ fs.writeFileSync(FILE,'[]'); console.log('waiting for accounts via POST /admin/state'); }
let accounts=JSON.parse(fs.readFileSync(FILE,'utf8'));
let rooms=[]; try{ rooms=JSON.parse(fs.readFileSync(path.join(DATA,'rooms.json'),'utf8')); }catch(e){ rooms=JSON.parse(fs.readFileSync(path.join(__dirname,'rooms-template.json'),'utf8')); }
const call=async(p,o={})=>{const c=new AbortController();const t=setTimeout(()=>c.abort(),35000);try{const h={apikey:KEY,...(o.headers||{})};if(o.token)h.Authorization='Bearer '+o.token;if(o.body!==undefined)h['Content-Type']='application/json';const r=await fetch(SUP+p,{method:o.method||'GET',headers:h,body:o.body===undefined?undefined:JSON.stringify(o.body),signal:c.signal});const x=await r.text();return{status:r.status,ok:r.ok,txt:x};}finally{clearTimeout(t);}};
const rpc=(n,a,t)=>call('/rest/v1/rpc/'+n,{method:'POST',token:t,body:a||{}});
let inflight=0;const q=[];const gate=()=>new Promise(r=>{if(inflight<CONC){inflight++;r();}else q.push(r);});const rel=()=>{inflight--;const n=q.shift();if(n){inflight++;n();}};
const S=accounts.map((a,i)=>({...a, room:rooms[Math.floor(i/Math.ceil(accounts.length/rooms.length))%rooms.length], seat:i%20, joined:false, ok:0, fail:0, lastOk:0}));
const save=()=>{try{fs.writeFileSync(FILE,JSON.stringify(S.map(({room,joined,ok,fail,lastOk,...r})=>r),null,1));}catch(e){}};
setInterval(save,60000);
async function beat(s){
  await gate();
  try{
    if(Date.now()>s.exp-240000){ const r=await call('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:s.rt}}); if(r.ok){const j=JSON.parse(r.txt);s.token=j.access_token;s.rt=j.refresh_token;s.exp=Date.now()+(j.expires_in||3600)*1000-60000;} }
    if(!s.joined){ await rpc('enter_room',{p_room:s.room.id,p_pass:''},s.token); await rpc('take_seat',{p_room:s.room.id,p_idx:s.seat},s.token); s.joined=true; }
    const r=await rpc('room_state',{p_room:s.room.id,p_after:2147483000},s.token);
    if(r.ok){ s.ok++; s.lastOk=Date.now(); } else if(r.status===401){ s.exp=0; }
  }catch(e){ s.fail++; } finally{ rel(); }
}
S.forEach((s,i)=>setTimeout(function step(){ beat(s); setTimeout(step, HB_MS+(i%7)*130); }, (i%20)*60));
http.createServer((req,res)=>{
  if(req.url==='/health'){ res.writeHead(200); return res.end('ok'); }
  if(req.method==='POST' && req.url==='/admin/state'){
    const t=req.headers['x-admin-token'];
    if(!process.env.ADMIN_TOKEN || t!==process.env.ADMIN_TOKEN){ res.writeHead(403); return res.end('forbidden'); }
    let b=''; req.on('data',c=>b+=c); req.on('end',()=>{ try{
      const j=JSON.parse(b);
      if(Array.isArray(j.accounts)){
        fs.writeFileSync(FILE, JSON.stringify(j.accounts,null,1));
        const rl=(Array.isArray(j.rooms)&&j.rooms.length)?j.rooms:rooms;
        S.length=0;
        j.accounts.forEach((a,i)=>{ S.push({...a, room:rl[Math.floor(i/Math.ceil(j.accounts.length/rl.length))%rl.length], seat:i%20, joined:false, ok:0, fail:0, lastOk:0}); });
        S.forEach((s,i)=>setTimeout(function step(){ beat(s); setTimeout(step, HB_MS+(i%7)*130); }, (i%20)*60));
        console.log('state loaded: '+S.length+' accounts');
      }
      if(Array.isArray(j.rooms)) fs.writeFileSync(path.join(DATA,'rooms.json'), JSON.stringify(j.rooms,null,1));
      res.writeHead(200); res.end('saved');
    }catch(e){ res.writeHead(400); res.end('bad json'); } }); return;
  }
  const now=Date.now(); const live=S.filter(s=>now-s.lastOk<40000).length;
  res.writeHead(200,{'Content-Type':'application/json'});
  res.end(JSON.stringify({sessions:S.length,live,rooms:rooms.length,uptime_s:Math.round(process.uptime())}));
}).listen(process.env.PORT||8080,()=>console.log('runner up'));
