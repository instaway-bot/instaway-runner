const fs=require('fs');
const {SUP,KEY,call}=require('./sb');
const acc=JSON.parse(fs.readFileSync('data/accounts.json','utf8'));
(async()=>{
  let ok=0, fail=0;
  for(let i=0;i<acc.length;i++){
    const a=acc[i];
    if(a.avatar_sex){ ok++; continue; }
    const sex = i%2===0 ? 'men' : 'women';
    const n = (i%99)+1;
    let buf=null;
    for(const host of ['https://randomuser.me/api/portraits','https://randomuser.me/api/portraits']){
      try{ const r=await fetch(`${host}/${sex}/${n}.jpg`,{signal:AbortSignal.timeout(10000)}); if(r.ok){ buf=Buffer.from(await r.arrayBuffer()); break; } }catch(e){}
    }
    if(!buf){ fail++; console.log('dlfail',a.name); continue; }
    const path=`${a.user_id}/${Date.now()}-${Math.random().toString(36).slice(2,6)}.jpg`;
    let r2;
    try{ r2=await fetch(`${SUP}/storage/v1/object/media/${path}`,{method:'POST',headers:{apikey:KEY,Authorization:`Bearer ${a.access_token}`,'Content-Type':'image/jpeg'},body:buf,signal:AbortSignal.timeout(15000)}); }
    catch(e){ fail++; console.log('upfail',a.name); continue; }
    if(!r2.ok){ fail++; console.log('up'+r2.status,a.name,(await r2.text()).slice(0,80)); continue; }
    const url=`${SUP}/storage/v1/object/public/media/${path}`;
    const u=await call(`/rest/v1/profiles?id=eq.${a.user_id}`,{method:'PATCH',token:a.access_token,body:{avatar:url},headers:{Prefer:'return=minimal'}});
    if(u.ok){ ok++; a.avatar=url; a.avatar_sex=sex; } else { fail++; console.log('patch',u.status,a.name); }
    if(ok%20===0){ fs.writeFileSync('data/accounts.json',JSON.stringify(acc,null,1)); console.log('progress',ok,fail); }
  }
  fs.writeFileSync('data/accounts.json',JSON.stringify(acc,null,1));
  console.log('DONE ok='+ok+' fail='+fail);
})();
