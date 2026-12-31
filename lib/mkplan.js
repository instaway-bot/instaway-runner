const fs=require('fs');
const N=Number(process.argv[2]||40);
const acc=JSON.parse(fs.readFileSync('data/accounts.json','utf8'));
const rooms=JSON.parse(fs.readFileSync('data/rooms.json','utf8'));
let TOK={}; try{TOK=JSON.parse(fs.readFileSync('data/tokens.json','utf8'));}catch(e){}
const e=x=>{try{return JSON.parse(Buffer.from(x.split('.')[1],'base64url').toString()).exp*1000}catch(y){return 0}};
const good=acc.filter(a=>TOK[a.name]&&e(TOK[a.name].at)>Date.now()+300000);
const nr=N<=40?4:rooms.length;
const base=Math.floor(N/nr), extra=N%nr;
const plan=[]; let k=0;
for(let r=0;r<nr && k<good.length;r++){
  const n=base+(r<extra?1:0);
  for(let s=0;s<n && k<good.length;s++,k++) plan.push({name:good[k].name,room_idx:r,seat_idx:s});
}
fs.writeFileSync('data/plan.json',JSON.stringify(plan,null,1));
const per={}; plan.forEach(p=>per[p.room_idx]=(per[p.room_idx]||0)+1);
console.log(JSON.stringify({target:N,planned:plan.length,rooms:nr,per_room:per,pool:good.length}));
