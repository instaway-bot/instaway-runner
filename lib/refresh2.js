/* Refresh tokens with spacing, persist every success, log progress. Usage: node lib/refresh2.js [maxSeconds] */
const fs=require('fs');const {call}=require('./sb');
const acc=JSON.parse(fs.readFileSync('data/accounts.json','utf8'));
let TOK={}; try{TOK=JSON.parse(fs.readFileSync('data/tokens.json','utf8'));}catch(e){}
let DEAD={}; try{DEAD=JSON.parse(fs.readFileSync('data/rt-dead.json','utf8'));}catch(e){}
const exp=t=>{try{return JSON.parse(Buffer.from(t.split('.')[1],'base64url').toString()).exp*1000}catch(e){return 0}};
const maxMs=(Number(process.argv[2])||100)*1000, t0=Date.now();
(async()=>{
 let ok=0,fail=0,skip=0;const fails=[];
 for(const a of acc){
  if(Date.now()-t0>maxMs){ console.log('time budget reached'); break; }
  const t=TOK[a.name]; if(!t||!t.rt){ skip++; continue; }
  if(exp(t.at)>Date.now()+20*60000){ skip++; continue; }
  if(DEAD[a.name]){ skip++; continue; }
  let r; try{ r=await call('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:t.rt}}); }
  catch(e){ fail++; fails.push(a.name+':net'); continue; }
  if(r.ok&&r.json&&r.json.access_token){ TOK[a.name]={at:r.json.access_token,rt:r.json.refresh_token,exp:r.json.expires_in||3600}; fs.writeFileSync('data/tokens.json',JSON.stringify(TOK)); ok++; }
  else { fail++; fails.push(a.name+':'+r.status+(r.json&&r.json.error_code?('/'+r.json.error_code):'')); if(r.status===400||r.status===401){DEAD[a.name]=1; fs.writeFileSync('data/rt-dead.json',JSON.stringify(DEAD));} }
  if((ok+fail)%15===0) console.log('progress ok='+ok+' fail='+fail);
  await new Promise(r=>setTimeout(r,1100));
 }
 let valid=0; for(const k in TOK){ if(exp(TOK[k].at)>Date.now()+600000) valid++; }
 console.log(JSON.stringify({ok,fail,skip,valid,fails:fails.slice(0,8)}));
})();
