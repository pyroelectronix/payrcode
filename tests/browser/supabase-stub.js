/* In-memory stand-in for supabase-js (UMD global `supabase`) - only what the app uses. Data lives in localStorage. */
(function () {
  var KEY = 'stubdb';
  function load() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function save(d) { localStorage.setItem(KEY, JSON.stringify(d)); }
  var db = load() || {
    seq: 100,
    inspectors: [
      { id: 'I-ADMIN', auth_user_id: 'uA', badge_no: 'ADM-1', full_name: 'Admin One', email: 'admin@bfp.test', role: 'admin', status: 'active', rank_title: 'Chief' },
      { id: 'I-JUAN', auth_user_id: 'uJ', badge_no: 'FO1-123', full_name: 'Juan Dela Cruz', email: 'juan@bfp.test', role: 'inspector', status: 'active' },
      { id: 'I-OFF', auth_user_id: 'uO', badge_no: 'FO3-1', full_name: 'Off Duty', email: 'off@bfp.test', role: 'inspector', status: 'disabled' }
    ],
    inspections: []
  };
  save(db);
  var sess = function () { try { return JSON.parse(localStorage.getItem('bfp-auth')); } catch (e) { return null; } };
  var me = function () { var s = sess(); return s && db.inspectors.find(function (p) { return p.auth_user_id === s.user.id; }); };
  var visible = function (t, row) { // mimic RLS
    var m = me(); if (!m) return false;
    if (t === 'inspectors') return row.auth_user_id === m.auth_user_id || (m.status === 'active' && m.role === 'admin');
    return m.status === 'active' && (row.inspector_id === m.id || m.role === 'admin');
  };

  function Q(table) {
    this.t = table; this.f = []; this.op = 'select'; this.ord = null; this.lim = null; this.one = null; this.payload = null; this.cols = '';
  }
  Q.prototype.select = function (c) { this.cols = c || ''; if (this.op === 'select') this.op = 'select'; else this.ret = true; return this; };
  Q.prototype.insert = function (p) { this.op = 'insert'; this.payload = p; return this; };
  Q.prototype.update = function (p) { this.op = 'update'; this.payload = p; return this; };
  Q.prototype.delete = function () { this.op = 'delete'; return this; };
  Q.prototype.eq = function (k, v) { this.f.push([k, v]); return this; };
  Q.prototype.order = function (k, o) { this.ord = [k, !(o && o.ascending === false)]; return this; };
  Q.prototype.limit = function (n) { this.lim = n; return this; };
  Q.prototype.single = function () { this.one = 'single'; return this; };
  Q.prototype.maybeSingle = function () { this.one = 'maybe'; return this; };
  Q.prototype.then = function (ok, bad) { return Promise.resolve(this.run()).then(ok, bad); };
  Q.prototype.run = function () {
    var t = this.t, rows = db[t], self = this, m = me();
    var match = function (r) { return self.f.every(function (kv) { return String(r[kv[0]]) === String(kv[1]); }); };
    var out;
    if (this.op === 'insert') {
      var p = Object.assign({}, this.payload);
      if (t === 'inspectors') { if (!m || m.role !== 'admin') return { error: { message: 'new row violates row-level security policy' } };
        if (rows.some(function (r) { return r.badge_no === p.badge_no || r.email === p.email; })) return { error: { code: '23505', message: 'duplicate key' } };
        p.id = 'I-' + (++db.seq); p.status = 'active'; p.auth_user_id = null; }
      else { if (!m || m.status !== 'active' || p.inspector_id !== m.id) return { error: { message: 'new row violates row-level security policy' } };
        p.id = ++db.seq; p.created_at = p.updated_at = new Date().toISOString(); }
      rows.push(p); save(db); out = [p];
    } else if (this.op === 'update') {
      out = rows.filter(function (r) { return match(r) && visible(t, r) && (t === 'inspectors' ? m.role === 'admin' : r.inspector_id === m.id); });
      out.forEach(function (r) { Object.assign(r, self.payload); if (t === 'inspections') r.updated_at = new Date().toISOString(); }); save(db);
    } else if (this.op === 'delete') {
      out = rows.filter(function (r) { return match(r) && visible(t, r) && (t === 'inspectors' ? m.role === 'admin' : r.inspector_id === m.id); });
      db[t] = rows.filter(function (r) { return out.indexOf(r) < 0; }); save(db);
    } else {
      out = rows.filter(function (r) { return match(r) && visible(t, r); }).map(function (r) {
        var c = Object.assign({}, r);
        if (t === 'inspections' && /inspectors\(/.test(self.cols)) { var o = db.inspectors.find(function (x) { return x.id === r.inspector_id; }); c.inspectors = (m.role === 'admin' || (o && o.id === m.id)) && o ? { full_name: o.full_name } : null; }
        if (t === 'inspectors' && /inspections\(count\)/.test(self.cols)) c.inspections = [{ count: db.inspections.filter(function (x) { return x.inspector_id === r.id; }).length }];
        return c;
      });
      if (this.ord) { var k = this.ord[0], asc = this.ord[1]; out.sort(function (a, b) { return (a[k] > b[k] ? 1 : a[k] < b[k] ? -1 : 0) * (asc ? 1 : -1); }); }
      if (this.lim) out = out.slice(0, this.lim);
    }
    if (this.op !== 'select' && !this.ret && !this.one) return { data: null, error: null };
    out = JSON.parse(JSON.stringify(out));
    if (this.one === 'single') return out.length === 1 ? { data: out[0], error: null } : { data: null, error: { message: 'No rows found' } };
    if (this.one === 'maybe') return { data: out[0] || null, error: null };
    return { data: out, error: null };
  };
  window.__stubCalls = [];
  window.supabase = { createClient: function () {
    return {
      auth: {
        getSession: function () { var s = sess(); return Promise.resolve({ data: { session: s } }); },
        setSession: function (t) { var id = String(t.access_token).replace('tok-', ''); localStorage.setItem('bfp-auth', JSON.stringify({ access_token: t.access_token, user: { id: id } })); return Promise.resolve({ data: {}, error: null }); },
        signOut: function () { localStorage.removeItem('bfp-auth'); return Promise.resolve({ error: null }); }
      },
      from: function (t) { return new Q(t); },
      rpc: function (n) { window.__stubCalls.push(n); var m = me(); if (n === 'touch_login' && m) { m.last_login = new Date().toISOString(); save(db); } return Promise.resolve({ data: null, error: null }); }
    };
  } };
})();
