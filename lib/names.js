const fs=require('fs');const {call}=require('./sb');
const acc=JSON.parse(fs.readFileSync('data/accounts.json','utf8'));
const TOK=JSON.parse(fs.readFileSync('data/tokens.json','utf8'));
const e=x=>{try{return JSON.parse(Buffer.from(x.split('.')[1],'base64url').toString()).exp*1000}catch(y){return 0}};
const M=['أحمد','محمد','مصطفى','كريم','عمر','خالد','يوسف','طارق','حسام','شريف','أيمن','محمود','سامي','عمرو','زياد','أمير','حازم','بلال','أنس','رامي','عادل','وليد','هشام','مروان','نادر','فادي','سيف','ياسين','أدهم','عصام','جمال','رشيد','تامر','نبيل','فارس','سامر','منذر','علاء','إسلام','عبدالله','عبدالرحمن','حسن','حسين','إبراهيم','علي','ماجد','نور الدين','جاسر','رياض','مهند'];
const F=['مريم','سارة','نور','هبة','دعاء','منة','ياسمين','سلمى','ريم','رنا','دينا','شيماء','أمل','إيمان','نادية','ليلى','هند','لمى','غادة','أميرة','سمر','رغد','جنى','ملك','تالا','رهف','بسنت','نرمين','شروق','ولاء','صفاء','آية','إسراء','فاطمة','زينب','خديجة','رقية','سلمى','مي','نهى','بسمة','سناء','عزة','هالة','لبنى','رانيا','نسرين','جودي','ليان','دانة'];
const S=['محمود','علي','حسن','إبراهيم','السيد','عبد العزيز','فؤاد','شعبان','الشريف','الجندي','منصور','سليمان','خليل','رمضان','النجار','الحلواني','الطحاوي','سعيد','فهمي','القاضي','البدري','الزيات','الحكيم','عوض','صقر','عامر','العمري','الشمري','القحطاني','العتيبي'];
(async()=>{
 let i=0,ok=0,fail=0; const used=new Set();
 for(const a of acc){
  const female=a.avatar_sex==='women';
  const pool=female?F:M;
  let name=null;
  for(let tries=0;tries<50 && !name;tries++){
    const n=pool[i%pool.length]+' '+S[(i*7+tries)%S.length];
    if(!used.has(n)) name=n; i++;
  }
  if(!name) name=(female?'نور':'نور')+' '+S[i%S.length]+' '+String(i);
  used.add(name);
  if(a.display_name){ ok++; continue; }
  const t=TOK[a.name]; if(!t||e(t.at)<Date.now()+60000){ fail++; continue; }
  const r=await call(`/rest/v1/profiles?id=eq.${a.user_id}`,{method:'PATCH',token:t.at,body:{name},headers:{Prefer:'return=minimal'}});
  if(r.ok){ ok++; a.display_name=name; } else { fail++; console.log('fail',a.name,r.status,String(r.txt||'').slice(0,60)); }
  if(ok%25===0&&ok) { fs.writeFileSync('data/accounts.json',JSON.stringify(acc,null,1)); console.log('progress',ok); }
  await new Promise(s=>setTimeout(s,120));
 }
 fs.writeFileSync('data/accounts.json',JSON.stringify(acc,null,1));
 console.log(JSON.stringify({ok,fail}));
})();
