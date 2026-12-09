// Run with: node tests/test_api.js
// Runs the real serverless handlers against a tiny in-memory mock of Supabase (REST + Auth).
const http = require('http');
const assert = require('assert');
let n = 0, failed = 0;
async function t(name, fn) { try { await fn(); n++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + e.message); } }

/* ---------------- mock Supabase ---------------- */
const SVC = 'sb_secret_TESTSERVICE', ANON = 'sb_publishable_TESTANON'; const seenAuth = [];
const db = { inspectors: [], auth_attempts: [] }; const users = []; let seq = 0;
const uid = () => '00000000-0000-4000-8000-' + String(++seq).padStart(12, '0');
function filt(rows, params) {
  return rows.filter(r => { for (const [k, v] of params) {
    if (['select', 'limit', 'order'].includes(k)) continue;
    const [op, ...rest] = v.split('.'); const val = rest.join('.');
    const cell = r[k];
    if (op === 'eq' && String(cell) !== val) return false;
    if (op === 'is' && val === 'null' && cell != null) return false;
    if (op === 'gt' && !(String(cell) > val)) return false;
    if (op === 'lt' && !(String(cell) < val)) return false;
  } return true; });
}
const mock = http.createServer((req, res) => {
  let raw = ''; req.on('data', d => raw += d); req.on('end', () => {
    const u = new URL(req.url, 'http://x'); const body = raw ? JSON.parse(raw) : null;
    const send = (c, o) => { res.statusCode = c; res.setHeader('Content-Type', 'application/json'); res.end(o === undefined ? '' : JSON.stringify(o)); };
    const key = (req.headers.apikey || ''); seenAuth.push(req.headers.authorization || ''); const bearer = (req.headers.authorization || '').replace('Bearer ', '');
    let m;
    if ((m = u.pathname.match(/^\/rest\/v1\/(\w+)$/))) {
      if (key !== SVC) return send(401, { message: 'service role required' });
      const rows = db[m[1]]; if (!rows) return send(404, {});
      if (req.method === 'GET') return send(200, filt(rows, u.searchParams).slice(0, Number(u.searchParams.get('limit')) || 1000));
      if (req.method === 'POST') { rows.push(Object.assign({ id: ++seq, at_time: new Date().toISOString() }, body)); return send(201); }
      if (req.method === 'PATCH') { const hit = filt(rows, u.searchParams); hit.forEach(r => Object.assign(r, body)); return send(200, req.headers.prefer === 'return=representation' ? hit : undefined); }
      if (req.method === 'DELETE') { const hit = new Set(filt(rows, u.searchParams)); db[m[1]] = rows.filter(r => !hit.has(r)); return send(204); }
    }
    if (u.pathname === '/auth/v1/admin/users' && req.method === 'POST') {
      if (key !== SVC) return send(401, {});
      if (users.find(x => x.email === body.email)) return send(422, { msg: 'exists' });
      const user = { id: uid(), email: body.email, password: body.password }; users.push(user);
      db.inspectors.forEach(r => { /* FK set null handled by DELETE below */ });
      return send(200, { id: user.id, email: user.email });
    }
    if ((m = u.pathname.match(/^\/auth\/v1\/admin\/users\/(.+)$/)) && req.method === 'DELETE') {
      if (key !== SVC) return send(401, {});
      const i = users.findIndex(x => x.id === m[1]); if (i < 0) return send(404, {});
      users.splice(i, 1); db.inspectors.forEach(r => { if (r.auth_user_id === m[1]) r.auth_user_id = null; }); return send(200, {});
    }
    if (u.pathname === '/auth/v1/token' && req.method === 'POST') {
      if (key !== ANON) return send(401, {});
      const user = users.find(x => x.email === body.email && x.password === body.password);
      return user ? send(200, { access_token: 'tok-' + user.id, refresh_token: 'ref-' + user.id }) : send(400, { error: 'invalid_grant' });
    }
    if (u.pathname === '/auth/v1/user') {
      const id = bearer.startsWith('tok-') ? bearer.slice(4) : null; const user = users.find(x => x.id === id);
      return user ? send(200, { id: user.id, email: user.email }) : send(401, {});
    }
    send(404, { path: u.pathname });
  });
});

/* ---------------- fake req/res ---------------- */
function call(handler, { method = 'POST', body, headers = {} } = {}) {
  return new Promise((resolve) => {
    const out = { headers: {}, statusCode: 200 };
    const res = { setHeader: (k, v) => { out.headers[k.toLowerCase()] = v; }, set statusCode(v) { out.statusCode = v; }, get statusCode() { return out.statusCode; },
      end: (s) => { let json = null; try { json = JSON.parse(s); } catch (e) {} resolve({ status: out.statusCode, json, text: s, headers: out.headers }); } };
    handler({ method, body, headers: Object.assign({ 'x-forwarded-for': '203.0.113.7' }, headers) }, res);
  });
}
const reg = (o) => db.inspectors.push(Object.assign({ id: uid(), auth_user_id: null, status: 'active', role: 'inspector', activated_at: null }, o));

(async () => {
  await new Promise(r => mock.listen(0, '127.0.0.1', r));
  process.env.SUPABASE_URL = 'http://127.0.0.1:' + mock.address().port + '/';
  process.env.SUPABASE_ANON_KEY = ANON; process.env.SUPABASE_SERVICE_ROLE_KEY = SVC;
  const login = require('../api/login.js'), activate = require('../api/activate.js'), reset = require('../api/admin-reset.js'), config = require('../api/config.js');

  reg({ badge_no: 'ADM-1', full_name: 'Admin One', email: 'admin@bfp.test', role: 'admin' });
  reg({ badge_no: 'FO1-123', full_name: 'Juan', email: 'juan@bfp.test' });
  reg({ badge_no: 'FO2-999', full_name: 'Off Duty', email: 'off@bfp.test', status: 'disabled' });
  const by = (b) => db.inspectors.find(r => r.badge_no === b);

  await t('only POST is allowed', async () => { assert.strictEqual((await call(login, { method: 'GET' })).status, 405); });

  await t('registered inspector without password is told to create one', async () => {
    const r = await call(login, { body: { ident: 'FO1-123', password: 'whatever1' } });
    assert.strictEqual(r.status, 401); assert.match(r.json.error, /no password yet/i);
  });

  await t('unregistered person cannot create a password', async () => {
    const r = await call(activate, { body: { badge: 'HACK-1', email: 'x@x.com', password: 'Hacker1234' } });
    assert.strictEqual(r.status, 403); assert.strictEqual(users.length, 0);
  });
  await t('right badge but wrong email is refused', async () => {
    const r = await call(activate, { body: { badge: 'FO1-123', email: 'wrong@bfp.test', password: 'Juan12345' } });
    assert.strictEqual(r.status, 403); assert.strictEqual(users.length, 0);
  });
  await t('disabled inspector cannot create a password', async () => {
    const r = await call(activate, { body: { badge: 'FO2-999', email: 'off@bfp.test', password: 'Juan12345' } });
    assert.strictEqual(r.status, 403);
  });
  await t('weak passwords are rejected', async () => {
    for (const p of ['short1', 'allletters', '12345678', 'x'.repeat(80) + '1'])
      assert.strictEqual((await call(activate, { body: { badge: 'FO1-123', email: 'juan@bfp.test', password: p } })).status, 400, p);
    assert.strictEqual(users.length, 0);
  });
  await t('registered inspector creates password and gets a session', async () => {
    const r = await call(activate, { body: { badge: 'FO1-123', email: 'Juan@BFP.test ', password: 'Juan12345' } });
    assert.strictEqual(r.status, 200); assert.ok(r.json.session.access_token);
    assert.strictEqual(users.length, 1); assert.strictEqual(by('FO1-123').auth_user_id, users[0].id); assert.ok(by('FO1-123').activated_at);
  });
  await t('password can only be created once', async () => {
    const r = await call(activate, { body: { badge: 'FO1-123', email: 'juan@bfp.test', password: 'Other12345' } });
    assert.strictEqual(r.status, 403); assert.strictEqual(users.length, 1);
  });

  await t('sign in by badge number and by email', async () => {
    assert.strictEqual((await call(login, { body: { ident: 'FO1-123', password: 'Juan12345' } })).status, 200);
    const r = await call(login, { body: { ident: 'JUAN@bfp.test', password: 'Juan12345' } });
    assert.strictEqual(r.status, 200); assert.ok(r.json.session.refresh_token);
  });
  await t('wrong password gives a generic error', async () => {
    const r = await call(login, { body: { ident: 'FO1-123', password: 'Nope12345' } });
    assert.strictEqual(r.status, 401); assert.match(r.json.error, /Incorrect/);
    const r2 = await call(login, { body: { ident: 'nobody', password: 'Nope12345' } });
    assert.strictEqual(r2.json.error, r.json.error); // no account enumeration
  });
  await t('disabled inspector cannot sign in', async () => {
    by('FO1-123').status = 'disabled';
    assert.strictEqual((await call(login, { body: { ident: 'FO1-123', password: 'Juan12345' } })).status, 401);
    by('FO1-123').status = 'active';
  });
  await t('lockout after 8 failed attempts (per identifier), even with the right password', async () => {
    db.auth_attempts.length = 0;
    for (let i = 0; i < 8; i++) await call(login, { body: { ident: 'FO1-123', password: 'bad' + i }, headers: { 'x-forwarded-for': '198.51.100.' + i } });
    const r = await call(login, { body: { ident: 'FO1-123', password: 'Juan12345' }, headers: { 'x-forwarded-for': '198.51.100.99' } });
    assert.strictEqual(r.status, 429);
    db.auth_attempts.length = 0;
  });
  await t('lockout after 8 failed attempts from one IP', async () => {
    for (let i = 0; i < 8; i++) await call(login, { body: { ident: 'guess' + i, password: 'bad' }, headers: { 'x-forwarded-for': '192.0.2.50' } });
    assert.strictEqual((await call(login, { body: { ident: 'FO1-123', password: 'Juan12345' }, headers: { 'x-forwarded-for': '192.0.2.50' } })).status, 429);
    db.auth_attempts.length = 0;
  });

  // admin account
  let adminTok;
  await t('administrator activates account', async () => {
    const r = await call(activate, { body: { badge: 'ADM-1', email: 'admin@bfp.test', password: 'Admin1234' } });
    assert.strictEqual(r.status, 200); adminTok = r.json.session.access_token;
  });
  const juanTok = () => 'tok-' + by('FO1-123').auth_user_id;

  await t('password reset: no token / bad token / non-admin are refused', async () => {
    const id = by('FO1-123').id;
    assert.strictEqual((await call(reset, { body: { inspector_id: id } })).status, 401);
    assert.strictEqual((await call(reset, { body: { inspector_id: id }, headers: { authorization: 'Bearer garbage' } })).status, 401);
    assert.strictEqual((await call(reset, { body: { inspector_id: id }, headers: { authorization: 'Bearer ' + juanTok() } })).status, 403);
    assert.ok(by('FO1-123').auth_user_id);
  });
  await t('administrator cannot reset their own password here', async () => {
    const r = await call(reset, { body: { inspector_id: by('ADM-1').id }, headers: { authorization: 'Bearer ' + adminTok } });
    assert.strictEqual(r.status, 400);
  });
  await t('administrator resets an inspector; they must create a new password', async () => {
    const r = await call(reset, { body: { inspector_id: by('FO1-123').id }, headers: { authorization: 'Bearer ' + adminTok } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(by('FO1-123').auth_user_id, null); assert.strictEqual(users.some(u => u.email === 'juan@bfp.test'), false);
    assert.strictEqual((await call(login, { body: { ident: 'FO1-123', password: 'Juan12345' } })).status, 401);
    const re = await call(activate, { body: { badge: 'FO1-123', email: 'juan@bfp.test', password: 'NewPass123' } });
    assert.strictEqual(re.status, 200);
  });
  await t('reset rejects malformed ids', async () => {
    assert.strictEqual((await call(reset, { body: { inspector_id: "x' or 1=1" }, headers: { authorization: 'Bearer ' + adminTok } })).status, 400);
  });

  await t('config endpoint exposes the anon key but never the service key', async () => {
    const r = await call(config, { method: 'GET' });
    assert.match(r.text, /^window\.BFP_CONFIG=/); assert.ok(r.text.includes('"anonKey":"' + ANON + '"')); assert.ok(!r.text.includes('SECRET') && !r.text.includes(SVC) && !r.text.includes('TESTSERVICE'));
    assert.match(r.headers['content-type'], /javascript/);
  });
  await t('missing environment variables give a clear error', async () => {
    const keep = process.env.SUPABASE_SERVICE_ROLE_KEY; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    const r = await call(login, { body: { ident: 'a', password: 'b' } });
    assert.strictEqual(r.status, 500); assert.match(r.json.error, /not configured/);
    assert.strictEqual(JSON.parse((await call(config, { method: 'GET' })).text.replace(/^window\.BFP_CONFIG=|;$/g, '')).missing, true);
    process.env.SUPABASE_SERVICE_ROLE_KEY = keep;
  });

  await t('new-style keys are sent in the apikey header only (never as a Bearer token)', async () => {
    assert.ok(seenAuth.length > 20);
    assert.ok(!seenAuth.some(a => /^Bearer sb_/.test(a)), 'a non-JWT key was sent as Bearer');
    assert.ok(seenAuth.some(a => a === 'Bearer ' + 'tok-' + by('ADM-1').auth_user_id), 'user JWT should still be forwarded');
  });
  await t('legacy JWT-style keys are also sent as a Bearer token', async () => {
    const keepS = process.env.SUPABASE_SERVICE_ROLE_KEY; const keepA = process.env.SUPABASE_ANON_KEY;
    const legacySvc = 'eyJ' + 'S'.repeat(30), legacyAnon = 'eyJ' + 'A'.repeat(30);
    process.env.SUPABASE_SERVICE_ROLE_KEY = legacySvc; process.env.SUPABASE_ANON_KEY = legacyAnon;
    seenAuth.length = 0; await call(login, { body: { ident: 'nobody', password: 'x' } });   // mock rejects (wrong key) but we only inspect headers
    assert.ok(seenAuth.includes('Bearer ' + legacySvc));
    process.env.SUPABASE_SERVICE_ROLE_KEY = keepS; process.env.SUPABASE_ANON_KEY = keepA;
  });

  mock.close();
  console.log('\n' + n + ' API tests passed' + (failed ? ', ' + failed + ' FAILED' : ''));
  process.exit(failed ? 1 : 0);
})();
