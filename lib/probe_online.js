const fs=require('fs');
const {table,refresh}=require('./sb');
const acc=JSON.parse(fs.readFileSync('data/accounts.json','utf8'));
const rooms=JSON.parse(fs.readFileSync('data/rooms.json','utf8'));
let TOK={}; try{TOK=JSON.parse(fs.readFileSync('data/tokens.json','utf8'));}catch(e){}
(async()=>{
  const expOf=x=>{try{return JSON.parse(Buffer.from(x.split('.')[1],'base64url').toString()).exp*1000}catch(e){return 0}};
  const a=acc.filter(x=>TOK[x.name]&&expOf(TOK[x.name].at)>Date.now()+120000).sort((x,y)=>expOf(TOK[y.name].at)-expOf(TOK[x.name].at))[0]||acc[0];
  const t=TOK[a.name]||{at:a.access_token,rt:a.refresh_token};
  let tk=t.at;
  try{
    const x=await refresh(t.rt);
    if(x.ok&&x.json&&x.json.access_token){
      tk=x.json.access_token;
      TOK[a.name]={at:tk,rt:x.json.refresh_token,exp:x.json.expires_in||3600};
      fs.writeFileSync('data/tokens.json',JSON.stringify(TOK));
    } else { console.log('refresh status', x.status); }
  }catch(e){ console.log('refresh error', e.message); }
  const since=new Date(Date.now()-25000).toISOString();
  let r=null;
  try{ r=await table('members','select=room_id,user_id&last_seen=gt.'+since+'&limit=500',tk); }catch(e){ console.log('table error', e.message); return; }
  if(!r.ok){ console.log('table status', r.status, String(r.txt||'').slice(0,80)); return; }
  const by={}; (r.json||[]).forEach(m=>by[m.room_id]=(by[m.room_id]||0)+1);
  let total=0;
  for(const rm of rooms){ const n=by[rm.id]||0; total+=n; console.log((rm.title+'                ').slice(0,16),'online='+n); }
  console.log('TOTAL online',total,'(members table, last_seen < 25s)');
})();
