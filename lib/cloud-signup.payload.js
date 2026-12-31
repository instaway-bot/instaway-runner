/* Runs inside the cloud browser page on instaway.stream via `tools cloud_browser execute-js --background`.
   Mints a fresh Cloudflare Turnstile token per account, calls Supabase signup in-page (same IP as the token),
   and returns the created sessions. Nothing is printed to the page. */
const SUP = 'https://aznbxrzwtzwstukiltwj.supabase.co';
const KEY = 'sb_publishable_16fBkZI6I4HRBrk-UyEabw_qzX3lMso';
const TS_KEY = '0x4AAAAAAGqZn2O0Mi83mksa';
const FROM = Number(window.__FROM || 8), TO = Number(window.__TO || 47);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function genPw() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  let s = ''; for (const b of bytes) s += ('0' + b.toString(36)).slice(-2);
  return 'Iw-' + s.slice(0, 14) + '-9K';
}
function mint() {
  return new Promise((res, rej) => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;bottom:0;left:0;width:300px;height:70px;z-index:2147483647';
    document.body.appendChild(d);
    let done = false, wid = null;
    const finish = (fn, v) => { if (done) return; done = true; clearTimeout(t); try { window.turnstile.remove(wid); } catch (e) {} try { d.remove(); } catch (e) {} fn(v); };
    const t = setTimeout(() => finish(rej, new Error('ts-timeout')), 25000);
    try {
      wid = window.turnstile.render(d, {
        sitekey: TS_KEY, theme: 'light',
        callback: (tk) => finish(res, tk),
        'error-callback': (c) => finish(rej, new Error('ts-err:' + c)),
      });
    } catch (e) { finish(rej, e); }
  });
}
if (!window.turnstile) {
  await new Promise((res) => {
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async = true; sc.onload = () => res(1); sc.onerror = () => res(0);
    document.head.appendChild(sc); setTimeout(() => res(0), 15000);
  });
}
if (!window.turnstile) { return { error: 'turnstile not loaded' }; }
const out = [];
for (let i = FROM; i <= TO; i++) {
  const name = 'Test' + String(i).padStart(2, '0');
  const email = `ahmedramadan+${i}@tutamail.com`;
  const pw = genPw();
  let rec = null;
  for (let attempt = 1; attempt <= 3 && !rec; attempt++) {
    let tok;
    try { tok = await mint(); } catch (e) { out.push({ name, email, stage: 'turnstile', attempt, error: String(e.message || e) }); await sleep(4000); continue; }
    let r, j;
    try {
      r = await fetch(SUP + '/auth/v1/signup', {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password: pw, data: { name }, gotrue_meta_security: { captcha_token: tok } }),
      });
      j = await r.json().catch(() => null);
    } catch (e) { out.push({ name, email, stage: 'fetch', attempt, error: String(e.message || e) }); await sleep(4000); continue; }
    const body = JSON.stringify(j || {});
    if (r.ok && j && j.access_token) {
      rec = { name, email, pw, user_id: j.user && j.user.id, access_token: j.access_token, refresh_token: j.refresh_token, expires_in: j.expires_in, expires_at: j.expires_at };
    } else if (/already registered|already exists|email_exists/i.test(body)) {
      rec = { name, email, exists: true, error: body.slice(0, 200) };
    } else if (r.status === 429) {
      out.push({ name, email, stage: 'signup', attempt, status: 429, error: body.slice(0, 160) });
      await sleep(15000);
    } else {
      out.push({ name, email, stage: 'signup', attempt, status: r.status, error: body.slice(0, 200) });
      if (r.status === 400 && /captcha/i.test(body)) await sleep(3000); else break;
    }
  }
  if (rec) { rec.attempts = 1; out.push(rec); }
  await sleep(1200);
}
return { from: FROM, to: TO, results: out };
