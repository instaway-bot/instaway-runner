/* Rotation: pick a different subset of accounts each cycle, distribute unevenly across the 8 rooms. */
const fs=require('fs');
const acc=JSON.parse(fs.readFileSync('data/accounts.json','utf8'));
const rooms=JSON.parse(fs.readFileSync('data/rooms.json','utf8'));
let TOK={}; try{TOK=JSON.parse(fs.readFileSync('data/tokens.json','utf8'));}catch(e){}
const e=x=>{try{return JSON.parse(Buffer.from(x.split('.')[1],'base64url').toString()).exp*1000}catch(y){return 0}};
const DIST=[12,10,9,9];           // 40 sessions over the first 4 rooms only (rest empty)
const good=acc.filter(a=>TOK[a.name]&&e(TOK[a.name].at)>Date.now()+600000);
let cycle=0; try{ cycle=Number(fs.readFileSync('data/cycle.txt','utf8'))||0; }catch(x){}
cycle++;
fs.writeFileSync('data/cycle.txt',String(cycle));
const start=(cycle*37)%Math.max(1,good.length);
const ordered=good.slice(start).concat(good.slice(0,start));
const plan=[]; let k=0;
for(let r=0;r<DIST.length && r<rooms.length && k<ordered.length;r++){
  const n=DIST[r%rooms.length];
  for(let s=0;s<n && k<ordered.length;s++,k++) plan.push({name:ordered[k].name,room_idx:r,seat_idx:s});
}
fs.writeFileSync('data/plan.json',JSON.stringify(plan,null,1));
const per={}; plan.forEach(p=>per[p.room_idx]=(per[p.room_idx]||0)+1);
console.log(JSON.stringify({cycle,pool:good.length,planned:plan.length,per_room:per}));
