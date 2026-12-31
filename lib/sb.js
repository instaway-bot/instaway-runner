const SUP = 'https://aznbxrzwtzwstukiltwj.supabase.co';
const KEY = 'sb_publishable_16fBkZI6I4HRBrk-UyEabw_qzX3lMso';

async function call(path, { method = 'GET', token, body, headers = {} } = {}) {
  const h = { apikey: KEY, ...headers };
  if (token) h.Authorization = `Bearer ${token}`;
  if (body !== undefined) h['Content-Type'] = 'application/json';
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 35000);
  try {
    const r = await fetch(SUP + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: ctl.signal });
    const txt = await r.text();
    let json = null; try { json = txt ? JSON.parse(txt) : null; } catch (e) {}
    return { status: r.status, ok: r.ok, json, txt };
  } finally { clearTimeout(timer); }
}
const rpc = (name, args, token) => call(`/rest/v1/rpc/${name}`, { method: 'POST', token, body: args || {} });
const refresh = (rt) => call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: rt } });
const table = (t, qs, token) => call(`/rest/v1/${t}?${qs}`, { token });
module.exports = { SUP, KEY, call, rpc, refresh, table };
