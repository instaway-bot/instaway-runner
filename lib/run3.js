/* Instaway load runner v3: heartbeat + seats + mic + full-app section navigation + chat responder + per-endpoint instrumentation. */
const fs=require('fs'), os=require('os');
const { rpc, refresh, table } = require('./sb');
const DIR='/workspace/instaway';
const HB_MS=Number(process.env.HB_MS||8000);
const CONC=Number(process.env.CONC||12);
const DURATION_SEC=Number(process.env.DURATION_SEC||100);
const NAV=process.env.NAV!=='0', CHAT=process.env.CHAT!=='0', MIC=process.env.MIC!=='0';
const REPLY=process.env.REPLY!=='0';
const LABEL=process.env.LABEL||'run';
const MSGS=['هاي','تمام','الغرفة حلوة','ازيك','صباح الخير','مساء الخير','كلام جميل','شكرا','ماشي','ايوه','حاضر','الله ينور','تمام كده','معاك','اللهم بارك','جميل جدا'];
let accounts=JSON.parse(fs.readFileSync(`${DIR}/data/accounts.json`,'utf8')).filter(a=>a.access_token);
const TOKFILE=`${DIR}/data/tokens.json`;
let TOK={}; try{ TOK=JSON.parse(fs.readFileSync(TOKFILE,'utf8')); }catch(e){}
const PLAN=fs.existsSync(`${DIR}/data/plan.json`)?JSON.parse(fs.readFileSync(`${DIR}/data/plan.json`,'utf8')):null;
const LIMIT=Number(process.env.LIMIT||0);
accounts.forEach(a=>{ const t=TOK[a.name]; if(t&&t.at){ a.access_token=t.at; a.refresh_token=t.rt; a.expires_in=t.exp; } });
if(PLAN){ const byName=Object.fromEntries(accounts.map(a=>[a.name,a])); const ord=PLAN.map(p=>{const a=byName[p.name]; return a?{...a,_room:p.room_idx,_seat:p.seat_idx}:null;}).filter(Boolean); accounts=LIMIT?ord.slice(0,LIMIT):ord; } else if(LIMIT) accounts=accounts.slice(0,LIMIT);
const rooms=JSON.parse(fs.readFileSync(`${DIR}/data/rooms.json`,'utf8'));
const LOG=`${DIR}/logs/${LABEL}-${new Date().toISOString().replace(/[:.]/g,'-')}.jsonl`;
const log=(o)=>fs.appendFileSync(LOG, JSON.stringify({t:new Date().toISOString(),...o})+'\n');
const rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));

/* ---------- instrumentation ---------- */
const I={};
function rec(label, ms, status, err){ const s=I[label]||(I[label]={n:0,lat:[],err:{},errs:0}); s.n++; if(ms!=null)s.lat.push(ms); if(status&&status>=400){s.errs++; s.err[status]=(s.err[status]||0)+1;} if(err){s.errs++; s.err[err]=(s.err[err]||0)+1;} }
async function timed(label, fn){ const t0=Date.now(); try{ const r=await fn(); rec(label, Date.now()-t0, r&&r.status, null); return r; }catch(e){ rec(label, Date.now()-t0, null, String(e.message||e).slice(0,40)); throw e; } }
const pct=(a,p)=>{ if(!a.length) return null; const s=[...a].sort((x,y)=>x-y); return s[Math.min(s.length-1,Math.floor(p*s.length))]; };

/* ---------- sessions ---------- */
const S=accounts.map((a,i)=>({
  name:a.name, email:a.email, uid:a.user_id, token:a.access_token, rt:a.refresh_token,
  exp: Date.now()+(a.expires_in||3600)*1000-60000,
  room: rooms[a._room!==undefined?a._room:0],
  seat: a._seat!==undefined?a._seat:i%20,
  joined:false, ok:0, fail:0, lastOk:0, lastErr:'', lastId:0, navs:0,
  nextNav: Date.now()+rnd(2000,8000), nextChat: Date.now()+rnd(30000,120000), nextMic: Date.now()+rnd(15000,45000), muted:false,
  counts:{join:0,seat:0,mute:0,nav:0,chat:0,reply:0,err:0},
}));
const OUR=new Set(S.map(s=>s.uid).filter(Boolean));
let inflight=0; const q=[];
const gate=()=>new Promise(r=>{ if(inflight<CONC){inflight++;r();} else q.push(r); });
const rel=()=>{ inflight--; const n=q.shift(); if(n){inflight++;n();} };

async function tokenOf(s,force){
  if(!force && Date.now()<s.exp-240000) return s.token;
  const r=await refresh(s.rt);
  if(r.ok&&r.json&&r.json.access_token){ s.token=r.json.access_token; s.rt=r.json.refresh_token; s.exp=Date.now()+(r.json.expires_in||3600)*1000-60000; TOK[s.name]={at:s.token,rt:s.rt,exp:r.json.expires_in||3600}; try{ fs.writeFileSync(TOKFILE,JSON.stringify(TOK)); }catch(e){} log({ev:'refresh',name:s.name}); return s.token; }
  throw new Error('refresh '+r.status);
}

/* ---------- sections: every app screen ---------- */
const NAVSET=[
  ['home_bar',   (s,t)=>rpc('bar_feed',{},t)],
  ['home_trend', (s,t)=>rpc('trend_list',{},t)],
  ['home_events',(s,t)=>rpc('events_list',{},t)],
  ['home_top',   (s,t)=>rpc('room_top',{},t)],
  ['profile_me', (s,t)=>table('profiles',`select=id,name,vip_level,coins&id=eq.${s.uid}`,t)],
  ['profile_visitors',(s,t)=>rpc('my_visitors',{},t)],
  ['profile_gifts',(s,t)=>rpc('user_gifts',{},t)],
  ['rooms_list', (s,t)=>table('rooms',`select=id,title,kind,closed&kind=eq.voice&closed=eq.false&order=created_at.desc&limit=40`,t)],
  ['rooms_rank', (s,t)=>rpc('ranking',{},t)],
  ['rooms_follows',(s,t)=>table('room_follows',`select=room_id&user_id=eq.${s.uid}&limit=20`,t)],
  ['wallet_daily',(s,t)=>rpc('daily_status',{},t)],
  ['wallet_missions',(s,t)=>rpc('list_missions',{},t)],
  ['wallet_packs',(s,t)=>rpc('pack_list',{},t)],
  ['wallet_rank',(s,t)=>rpc('rank_board',{},t)],
  ['earn_creator',(s,t)=>rpc('creator_my',{},t)],
  ['earn_commissions',(s,t)=>rpc('my_commissions',{},t)],
  ['earn_ref',   (s,t)=>rpc('ref_stats',{},t)],
  ['earn_wd',    (s,t)=>rpc('wd_list',{},t)],
  ['store_packs',(s,t)=>rpc('pack_list',{},t)],
  ['store_emoji',(s,t)=>rpc('emoji_list',{},t)],
  ['store_events',(s,t)=>rpc('events_list',{},t)],
  ['chat_dms',   (s,t)=>table('dms',`select=id,body,created_at&or=(sender_id.eq.${s.uid},receiver_id.eq.${s.uid})&order=id.desc&limit=15`,t)],
  ['chat_friends',(s,t)=>rpc('friend_list',{},t)],
  ['chat_posts', (s,t)=>table('posts',`select=id,body,created_at&kind=in.(post,reel)&order=created_at.desc&limit=12`,t)],
  ['notif_list', (s,t)=>table('notifications',`select=id,title,created_at&user_id=eq.${s.uid}&order=id.desc&limit=20`,t)],
  ['profile_follows',(s,t)=>table('follows',`select=following&follower=eq.${s.uid}&limit=50`,t)],
];
async function nav(s,token){
  const [label,fn]=NAVSET[rnd(0,NAVSET.length-1)];
  try{ const r=await timed('nav:'+label,()=>fn(s,token)); if(r.ok){ s.navs++; s.counts.nav++; log({ev:'nav',name:s.name,screen:label,status:r.status,ms:null}); } else log({ev:'navfail',name:s.name,screen:label,status:r.status,err:String(r.txt||'').slice(0,120)}); }
  catch(e){ log({ev:'navfail',name:s.name,screen:label,err:String(e.message||e).slice(0,120)}); }
  s.nextNav=Date.now()+rnd(15000,40000);
}

/* ---------- chat responder ---------- */
const AR_GREET=['أهلاً وسهلاً','نورت الغرفة','هلا بيك','أهلاً بيك يا غالي'];
const AR_ASK=['أيوه أكيد','ممكن توضح أكتر؟','الموضوع بسيط، اسأل براحتك','تحت أمرك'];
const AR_CMMT=['كلامك صح','معاك حق','الله ينور عليك','تسلم يا غالي','جميل جداً','تمام كده'];
const EN_GREET=['welcome!','hey, welcome in','glad you are here'];
const EN_ASK=['sure thing','good question, let me check','yes exactly'];
const EN_CMMT=['good point','agreed','nice one','thanks for sharing'];
const used={};
function pickReply(body){
  const en=/[a-zA-Z]/.test(body||'');
  const greet=/^(hi|hello|hey|اهلا|أهلا|السلام|هاي|هلا|صباح|مساء)/i.test((body||'').trim());
  const ask=/\?|؟|(ازاي|إزاي|ليه|ليه؟|ايه|إيه|هل|what|how|why|where|when)/i.test(body||'');
  const pool=en?(greet?EN_GREET:ask?EN_ASK:EN_CMMT):(greet?AR_GREET:ask?AR_ASK:AR_CMMT);
  const fresh=pool.filter(x=>!used[x]||Date.now()-used[x]>300000);
  const r=(fresh.length?fresh:pool)[rnd(0,(fresh.length?fresh.length:pool.length)-1)];
  used[r]=Date.now(); return r;
}
function handleMessages(s,j,token){
  if(!REPLY) return;
  const msgs=j.messages||[];
  if(j.last_id) s.lastId=Math.max(s.lastId||0, Number(j.last_id)||0);
  for(const m of msgs){
    const body=m.body||m.text||m.content||'';
    const uid=(m.user&&m.user.id)||m.user_id||m.sender_id||(m.from&&m.from.id);
    if(!body||!uid) continue;
    if(OUR.has(uid)) continue;
    if(s.lastReplyAt && Date.now()-s.lastReplyAt<4000) continue;
    const delay=rnd(5000,15000);
    s.lastReplyAt=Date.now();
    setTimeout(async()=>{
      const txt=pickReply(body);
      try{ const r=await timed('rpc:send_room_message',()=>rpc('send_room_message',{p_room:s.room.id,p_body:txt},s.token));
        if(r.ok){ s.counts.reply++; log({ev:'reply',name:s.name,room:s.room.title,to:String(body).slice(0,60),body:txt}); }
        else log({ev:'replyfail',name:s.name,status:r.status});
      }catch(e){ log({ev:'replyfail',name:s.name,err:String(e.message||e).slice(0,80)}); }
    }, delay);
    log({ev:'heard',name:s.name,room:s.room.title,body:String(body).slice(0,80),delay});
  }
}

async function chat(s,token){
  const body=MSGS[rnd(0,MSGS.length-1)];
  try{ const r=await timed('rpc:send_room_message',()=>rpc('send_room_message',{p_room:s.room.id,p_body:body},token));
    if(r.ok){ s.counts.chat++; log({ev:'chat',name:s.name,room:s.room.title,body}); } else log({ev:'chatfail',name:s.name,status:r.status});
  }catch(e){ log({ev:'chatfail',name:s.name,err:String(e.message||e).slice(0,110)}); }
  s.nextChat=Date.now()+rnd(30000,120000);
}
async function micToggle(s,token){
  s.muted=!s.muted;
  try{ const r=await timed('rpc:self_mute',()=>rpc('self_mute',{p_room:s.room.id,p_muted:s.muted},token)); if(r.ok) log({ev:'mic',name:s.name,muted:s.muted}); else log({ev:'micfail',name:s.name,status:r.status}); }
  catch(e){ log({ev:'micfail',name:s.name,err:String(e.message||e).slice(0,80)}); }
  s.nextMic=Date.now()+rnd(15000,45000);
}
async function seatUp(s,token){
  let r=await timed('rpc:take_seat',()=>rpc('take_seat',{p_room:s.room.id,p_idx:s.seat},token));
  if(!r.ok){ await rpc('leave_seat',{p_room:s.room.id},token); r=await timed('rpc:take_seat',()=>rpc('take_seat',{p_room:s.room.id,p_idx:s.seat},token)); }
  if(!r.ok){ for(let k=0;k<19;k++){ if(k===s.seat) continue; const t2=await rpc('take_seat',{p_room:s.room.id,p_idx:k},token); if(t2.ok){ r=t2; s.seat=k; break; } } }
  if(r.ok) s.counts.seat++; else log({ev:'seatfail',name:s.name,status:r.status,err:String(r.txt||'').slice(0,90)});
  s.lastSeat=Date.now(); return r.ok;
}
async function join(s,token){
  let e=await timed('rpc:enter_room',()=>rpc('enter_room',{p_room:s.room.id,p_pass:''},token));
  if(!e.ok && e.status===401){ token=await tokenOf(s,true); e=await timed('rpc:enter_room',()=>rpc('enter_room',{p_room:s.room.id,p_pass:''},token)); }
  if(!e.ok){ log({ev:'err',name:s.name,stage:'enter',status:e.status,err:String(e.txt||'').slice(0,120)}); s.counts.err++; return false; }
  s.counts.join++;
  await seatUp(s,token);
  const m=await timed('rpc:self_mute',()=>rpc('self_mute',{p_room:s.room.id,p_muted:false},token));
  if(m.ok) s.counts.mute++;
  log({ev:'join',name:s.name,room:s.room.title,seat:s.seat,mute_ok:m.ok});
  s.joined=true; return true;
}
async function tick(s){
  await gate();
  try{
    let token=await tokenOf(s);
    if(!s.joined){ if(!await join(s,token)) throw new Error('join failed'); }
    let r=await timed('rpc:room_state',()=>rpc('room_state',{p_room:s.room.id,p_after:s.lastId||2147483000},token));
    if(r.status===401){ token=await tokenOf(s,true); r=await timed('rpc:room_state',()=>rpc('room_state',{p_room:s.room.id,p_after:s.lastId||2147483000},token)); }
    if(!r.ok){ if(r.status===401) s.exp=0; throw new Error('room_state '+r.status+' '+String(r.txt||'').slice(0,90)); }
    s.ok++; s.lastOk=Date.now(); s.lastErr=''; LASTHB=Date.now();
    const j=r.json||{};
    if(!s.lastId && j.last_id) s.lastId=Number(j.last_id)||0;
    const ids=j.member_ids||[];
    if(Array.isArray(ids)&&ids.length&&!ids.includes(s.uid)){ s.joined=false; log({ev:'rejoin',name:s.name}); }
    const onSeat=(j.seats||[]).some(x=>x&&x.user&&x.user.id===s.uid);
    if(!onSeat && Date.now()-(s.lastSeat||0)>20000) await seatUp(s,token);
    handleMessages(s,j,token);
    if(NAV && Date.now()>=s.nextNav) await nav(s,token);
    if(CHAT && Date.now()>=s.nextChat) await chat(s,token);
    if(MIC && Date.now()>=s.nextMic) await micToggle(s,token);
  }catch(e){ s.fail++; s.counts.err++; s.lastErr=String(e.message||e).slice(0,160); log({ev:'err',name:s.name,err:s.lastErr}); }
  finally{ rel(); }
}
function loop(s,i){ const step=async()=>{ if(Date.now()-START>DURATION_SEC*1000) return; await tick(s); setTimeout(step, HB_MS+(i%7)*130); }; setTimeout(step,(i%Math.max(1,Math.floor(HB_MS/4)))*45); }
function meminfo(){ const m=fs.readFileSync('/proc/meminfo','utf8'); const g=(k)=>Number((m.match(new RegExp(k+':\\s+(\\d+)'))||[])[1]||0)/1024; return {mem_avail_mb:Math.round(g('MemAvailable')),mem_total_mb:Math.round(g('MemTotal'))}; }
const START=Date.now(); let LASTHB=Date.now();
function report(){
  const now=Date.now(); const live=S.filter(s=>now-s.lastOk<30000).length;
  const c=S.reduce((a,s)=>{for(const k in s.counts)a[k]=(a[k]||0)+s.counts[k];return a;},{});
  const per={}; S.forEach(s=>{ per[s.room.title]=(per[s.room.title]||0)+(now-s.lastOk<30000?1:0); });
  const endpoints={};
  for(const k in I){ const e=I[k]; endpoints[k]={requests:e.n,rps:Math.round(e.n/DURATION_SEC*100)/100,p50:pct(e.lat,.5),p95:pct(e.lat,.95),p99:pct(e.lat,.99),max:Math.max(...e.lat,0),errors:e.errs,by_error:e.err}; }
  const firstToFail=Object.entries(endpoints).filter(([,v])=>v.errors>0).sort((a,b)=>b[1].errors-a[1].errors).slice(0,5).map(([k,v])=>({endpoint:k,errors:v.errors,by_error:v.by_error}));
  const rep={label:LABEL,started:new Date(START).toISOString(),duration_s:DURATION_SEC,sessions:S.length,live,per_room:per,counts:c,endpoints,first_to_fail:firstToFail,mem:meminfo(),load:os.loadavg().map(x=>Math.round(x*100)/100),log:LOG.split('/').pop()};
  fs.writeFileSync(`${DIR}/state/report-${LABEL}.json`,JSON.stringify(rep,null,1));
  console.log(JSON.stringify(rep));
}
(async()=>{
  log({ev:'start',sessions:S.length,hb_ms:HB_MS,dur:DURATION_SEC,reply:REPLY});
  S.forEach(loop);
  const iv=setInterval(()=>{ const now=Date.now(); const live=S.filter(s=>now-s.lastOk<30000).length; const per={}; S.forEach(s=>{per[s.room.title]=(per[s.room.title]||0)+(now-s.lastOk<30000?1:0);}); fs.writeFileSync(`${DIR}/state/status.json`,JSON.stringify({updated:new Date().toISOString(),label:LABEL,live_sessions:live,sessions:S.length,per_room:per,requests:Object.values(I).reduce((a,x)=>a+x.n,0),counts:S.reduce((a,s)=>{for(const k in s.counts)a[k]=(a[k]||0)+s.counts[k];return a;},{})},null,1)); },5000);
  setInterval(()=>{ if(Date.now()-LASTHB>120000){ log({ev:'stall_exit'}); report(); process.exit(2); } },20000);
  setTimeout(()=>{ clearInterval(iv); report(); process.exit(0); }, DURATION_SEC*1000+2000);
})();
