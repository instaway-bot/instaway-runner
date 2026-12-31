const fs=require('fs');
const {SUP,KEY,rpc}=require('./sb');
const rooms=JSON.parse(fs.readFileSync('data/rooms.json','utf8'));
const acc=JSON.parse(fs.readFileSync('data/accounts.json','utf8'));
const t01=JSON.parse(fs.readFileSync('/tmp/test01b.json','utf8'));
const by=n=>acc.find(a=>a.name===n);
(async()=>{
 for(let i=0;i<rooms.length;i++){
  const r=rooms[i];
  const tok = i===0 ? t01.at : (by(r.owner)||acc[0]).access_token;
  const uid = i===0 ? 'ff609747-0149-423b-b4b9-d79993c8e5c5' : (by(r.owner)||acc[0]).user_id;
  const buf=fs.readFileSync(`data/covers/${i+1}.png`);
  const p=`${uid}/cover-${Date.now()}-${i}.png`;
  let up; try{ up=await fetch(`${SUP}/storage/v1/object/media/${p}`,{method:'POST',headers:{apikey:KEY,Authorization:`Bearer ${tok}`,'Content-Type':'image/png'},body:buf,signal:AbortSignal.timeout(20000)}); }catch(e){ console.log(i,'up timeout'); continue; }
  if(!up.ok){ console.log(i,'up',up.status,(await up.text()).slice(0,60)); continue; }
  const url=`${SUP}/storage/v1/object/public/media/${p}`;
  const u=await rpc('update_room',{p_room:r.id,p_title:null,p_image:url,p_category:null,p_private:null,p_pass:null},tok);
  console.log(i,r.title,'cover',u.status);
  if(u.ok) r.image=url;
  await new Promise(s=>setTimeout(s,600));
 }
 fs.writeFileSync('data/rooms.json',JSON.stringify(rooms,null,1));
})();
