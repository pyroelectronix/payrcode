// Run: node tests/browser/test_ui.js   (needs playwright + chromium; serves ./public locally)
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path'); const assert = require('assert');
const PUB = path.resolve(__dirname, '../../public'); const STUB = fs.readFileSync(path.join(__dirname, 'supabase-stub.js'), 'utf8');
const mime = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let f = path.join(PUB, q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!f.startsWith(PUB) || !fs.existsSync(f)) { r.statusCode = 404; return r.end('nf'); } r.setHeader('Content-Type', mime[path.extname(f)] || 'text/plain'); r.end(fs.readFileSync(f)); });
let n = 0, failed = 0;
async function t(name, fn) { try { await fn(); n++; console.log('ok   ' + name); } catch (e) { failed++; console.log('FAIL ' + name + '\n     ' + String(e.message).split('\n')[0]); } }

(async () => {
  await new Promise(r => srv.listen(0, '127.0.0.1', r)); const B = 'http://127.0.0.1:' + srv.address().port;
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await ctx.route('**/cdn.jsdelivr.net/**', r => r.fulfill({ contentType: 'application/javascript', body: STUB }));
  let cfgMissing = false;
  await ctx.route('**/api/config', r => r.fulfill({ contentType: 'application/javascript', body: 'window.BFP_CONFIG=' + JSON.stringify({ url: 'https://x.supabase.co', anonKey: 'anon', appName: 'Test BFP App', office: 'BFP Test Office', missing: cfgMissing }) + ';' }));
  // /api/login and /api/activate are covered by tests/test_api.js; here they are faked
  await ctx.route('**/api/login', async r => { const b = JSON.parse(r.request().postData()); const ok = b.password === 'Pass12345'; const map = { 'FO1-123': 'uJ', 'ADM-1': 'uA', 'FO3-1': 'uO' };
    r.fulfill({ status: ok ? 200 : 401, contentType: 'application/json', body: JSON.stringify(ok && map[b.ident] ? { ok: true, session: { access_token: 'tok-' + map[b.ident], refresh_token: 'r' } } : { ok: false, error: 'Incorrect badge number/email or password.' }) }); });
  await ctx.route('**/api/activate', r => r.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ ok: false, error: 'No registered inspector found with that badge number and email, or the password was already created. Contact your administrator.' }) }));
  let resetCalls = [];
  await ctx.route('**/api/admin-reset', r => { resetCalls.push({ auth: r.request().headers()['authorization'], body: r.request().postData() }); r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });

  const signin = async (id, pw) => { await p.goto(B + '/login.html'); await p.fill('#formSignin [name=ident]', id); await p.fill('#formSignin [name=password]', pw); await p.click('#formSignin button'); };

  await t('signed-out visitor is sent to the login page (calculator and admin)', async () => {
    await p.goto(B + '/index.html'); await p.waitForURL('**/login.html**');
    await p.goto(B + '/admin.html'); await p.waitForURL('**/login.html**');
  });
  await t('login page uses configured app name', async () => { await p.goto(B + '/login.html'); assert.strictEqual(await p.textContent('#appName'), 'Test BFP App'); });
  await t('wrong password shows an error and stays on login', async () => {
    await signin('FO1-123', 'bad'); await p.waitForSelector('#msg .alert.err'); assert.match(await p.textContent('#msg'), /Incorrect/); assert.ok(p.url().includes('login.html'));
  });
  await t('create-password tab shows server refusal for unregistered person', async () => {
    await p.goto(B + '/login.html'); await p.click('#tabCreate');
    await p.fill('#formCreate [name=badge]', 'HACK'); await p.fill('#formCreate [name=email]', 'x@x.co'); await p.fill('#formCreate [name=password]', 'Hacker1234'); await p.fill('#formCreate [name=password2]', 'Hacker1234');
    await p.click('#formCreate button'); await p.waitForSelector('#msg .alert.err'); assert.match(await p.textContent('#msg'), /No registered inspector/);
  });
  await t('mismatched passwords are caught in the browser', async () => {
    await p.fill('#formCreate [name=password2]', 'Different1'); await p.click('#formCreate button'); assert.match(await p.textContent('#msg'), /do not match/);
  });
  await t('disabled inspector is bounced back with a message', async () => {
    await signin('FO3-1', 'Pass12345'); await p.waitForURL('**/login.html**'); await p.waitForSelector('#msg .alert.err'); assert.match(await p.textContent('#msg'), /not active/);
  });

  await t('inspector signs in and sees the calculator (no admin link)', async () => {
    await signin('FO1-123', 'Pass12345'); await p.waitForURL('**/index.html'); await p.waitForSelector('#app:not([hidden])');
    assert.strictEqual(await p.textContent('#who'), 'Juan Dela Cruz'); assert.ok(await p.isHidden('#adminLink')); assert.ok(await p.isHidden('#histAllWrap'));
  });
  await t('inspector cannot open the admin page', async () => { await p.goto(B + '/admin.html'); await p.waitForURL('**/index.html'); });

  await t('3-storey school: compute shows load, exits and failures', async () => {
    await p.fill('#est', 'Sampaguita Elementary School'); await p.fill('#addr', 'Quezon City'); await p.selectOption('#occ', 'educational'); await p.fill('#height', '10');
    let fl = (await p.$$('.floor'))[0]; await (await fl.$('[data-f=area]')).fill('600'); await (await fl.$('[data-f=doors]')).fill('1200, 1200, 900');
    for (const lvl of [1, 2]) { await p.click('#addFloor'); fl = (await p.$$('.floor'))[lvl]; await (await fl.$('[data-f=level]')).fill(String(lvl)); await (await fl.$('[data-f=area]')).fill('600'); await (await fl.$('[data-f=stairs]')).fill('1100, 1100'); }
    await p.press('#est', 'Enter'); await p.waitForSelector('#results:not([hidden])');
    const txt = await p.innerText('#results'); assert.match(txt, /316 persons/); assert.match(txt, /Total occupant load/); assert.match(txt, /2,402 mm total/); assert.match(txt, /FAIL/);
  });
  await t('save, list, reopen and update an inspection', async () => {
    await p.click('#btnSave'); await p.waitForFunction(() => /saved/i.test(document.querySelector('#toast').textContent)); assert.match(await p.textContent('#btnSave'), /Update saved record/);
    await p.click('#btnHistory'); await p.waitForSelector('.hist'); assert.match(await p.innerText('#historyList'), /Sampaguita Elementary School/);
    await p.click('#closeHistory'); await p.click('#btnReset'); await p.fill('#est', ''); // clear, then reopen from history
    await p.click('#btnHistory'); await p.click('[data-open]'); await p.waitForSelector('#results:not([hidden])');
    assert.strictEqual(await p.inputValue('#est'), 'Sampaguita Elementary School'); assert.match(await p.innerText('#results'), /316 persons/);
    await p.click('#btnSave'); await p.waitForFunction(() => /updated/i.test(document.querySelector('#toast').textContent));
    await p.click('#btnHistory'); assert.strictEqual((await p.$$('.hist')).length, 1); await p.click('#closeHistory');
  });
  await t('saving without an establishment name is refused', async () => {
    await p.fill('#est', ''); await p.click('#btnCalc'); await p.click('#btnSave'); assert.match(await p.textContent('#toast'), /establishment name/i);
  });
  await t('sign out returns to login and locks the calculator', async () => {
    await p.click('#btnSignout'); await p.waitForURL('**/login.html**'); await p.goto(B + '/index.html'); await p.waitForURL('**/login.html**');
  });

  await t('administrator sees admin link, all records and the roster', async () => {
    await signin('ADM-1', 'Pass12345'); await p.waitForURL('**/index.html'); await p.waitForSelector('#app:not([hidden])');
    assert.ok(await p.isVisible('#adminLink')); await p.click('#btnHistory'); await p.check('#histAll'); await p.waitForFunction(() => /Juan Dela Cruz/.test(document.querySelector('#historyList').textContent));
    assert.ok(!(await p.$('[data-del]'))); await p.click('#closeHistory');
    await p.click('#adminLink'); await p.waitForURL('**/admin.html'); await p.waitForSelector('#rows tr td[data-l=Badge]');
    assert.strictEqual(await p.textContent('#count'), '(3)');
  });
  await t('admin registers an inspector; duplicates are refused', async () => {
    const add = async (b, e) => { await p.fill('#formAdd [name=badge]', b); await p.fill('#formAdd [name=name]', 'Maria Santos'); await p.fill('#formAdd [name=email]', e); await p.click('#formAdd button'); };
    await add('FO2-777', 'Maria@BFP.test'); await p.waitForSelector('#msg .alert.ok'); assert.match(await p.textContent('#msg'), /Maria Santos is registered/);
    await p.waitForFunction(() => document.querySelector('#count').textContent === '(4)');
    const row = await p.locator('#rows tr', { hasText: 'FO2-777' }).innerText(); assert.match(row, /maria@bfp\.test/); assert.match(row, /not yet/);
    await add('FO2-777', 'other@bfp.test'); await p.waitForSelector('#msg .alert.err'); assert.match(await p.textContent('#msg'), /already registered/);
  });
  await t('admin can disable, enable, promote, demote and remove', async () => {
    p.on('dialog', d => d.accept()); const row = () => p.locator('#rows tr', { hasText: 'FO2-777' });
    await row().locator('[data-a=disable]').click(); await p.waitForFunction(() => /disabled/.test([...document.querySelectorAll('#rows tr')].find(r => /FO2-777/.test(r.textContent)).textContent));
    await row().locator('[data-a=enable]').click(); await p.waitForFunction(() => /active/.test([...document.querySelectorAll('#rows tr')].find(r => /FO2-777/.test(r.textContent)).textContent));
    await row().locator('[data-a=promote]').click(); await p.waitForFunction(() => /admin/.test([...document.querySelectorAll('#rows tr')].find(r => /FO2-777/.test(r.textContent)).children[3].textContent));
    await row().locator('[data-a=demote]').click(); await p.waitForFunction(() => /inspector/.test([...document.querySelectorAll('#rows tr')].find(r => /FO2-777/.test(r.textContent)).children[3].textContent));
    await row().locator('[data-a=remove]').click(); await p.waitForFunction(() => document.querySelector('#count').textContent === '(3)');
  });
  await t('admin row has no self-service buttons; reset sends the bearer token', async () => {
    assert.strictEqual(await p.locator('#rows tr', { hasText: 'ADM-1' }).locator('button').count(), 0);
    await p.locator('#rows tr', { hasText: 'FO1-123' }).locator('[data-a=reset]').click(); await p.waitForSelector('#msg .alert.ok');
    assert.strictEqual(resetCalls.length, 1); assert.match(resetCalls[0].auth, /^Bearer tok-uA$/); assert.match(resetCalls[0].body, /I-JUAN/);
    assert.ok(await p.locator('#rows tr', { hasText: 'FO1-123' }).locator('[data-a=remove]').count() === 0); // has records: cannot be removed
  });
  await t('touch_login RPC is called on each page load', async () => { assert.ok(await p.evaluate(() => window.__stubCalls.includes('touch_login'))); });
  await t('mobile width: pages fit without horizontal scrolling', async () => {
    await p.setViewportSize({ width: 375, height: 800 });
    for (const u of ['/login.html', '/index.html', '/admin.html']) { await p.goto(B + u); await p.waitForTimeout(250); const w = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]); assert.ok(w[0] <= w[1] + 1, u + ' ' + w); }
  });
  await t('missing server configuration shows a clear message', async () => {
    cfgMissing = true; await p.goto(B + '/login.html'); await p.waitForSelector('#msg .alert.err'); assert.match(await p.textContent('#msg'), /not configured/); cfgMissing = false;
  });
  await t('no JavaScript errors on any page', async () => { assert.deepStrictEqual(errs, []); });

  await browser.close(); srv.close();
  console.log('\n' + n + ' UI tests passed' + (failed ? ', ' + failed + ' FAILED' : '')); process.exit(failed ? 1 : 0);
})();
