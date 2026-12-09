/* Shared helpers: Supabase client, session guard, header/footer. window.Fsi */
(function () {
  'use strict';
  var cfg = window.FSI_CONFIG || {};
  var configured = !!(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !/YOUR-/.test(cfg.SUPABASE_URL + cfg.SUPABASE_ANON_KEY));
  var sb = null;
  if (configured && window.supabase && window.supabase.createClient) {
    sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function never() { return new Promise(function () { /* page is navigating away */ }); }
  function baseUrl() { return location.origin + location.pathname.replace(/[^/]*$/, ''); }
  function todayLocal() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function store(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function msgOnce(text) { try { sessionStorage.setItem('fsi_msg', text); } catch (e) { /* ignore */ } }

  function fatal(html) {
    var main = document.querySelector('main') || document.body;
    main.innerHTML = '<section class="card narrow"><h1>Setup needed</h1>' + html + '</section>';
  }
  function notConfigured() {
    var why = !configured
      ? 'Open <code>config.js</code> and paste your Supabase <strong>Project URL</strong> and <strong>anon/publishable key</strong>.'
      : 'The Supabase library could not be loaded (check your internet connection / ad-blocker).';
    fatal('<p>' + why + '</p>');
  }

  function signOut() {
    store('fsi_last', null);
    return (sb ? sb.auth.signOut() : Promise.resolve()).then(function () { location.href = 'index.html'; });
  }

  function chrome(profile, active) {
    var app = cfg.APP_NAME || 'FireSafe Inspector';
    var nav = '<nav class="nav"><a href="app.html"' + (active === 'new' ? ' class="on"' : '') + '>New inspection</a>' +
      '<a href="records.html"' + (active === 'history' ? ' class="on"' : '') + '>Records</a>' +
      (profile.role === 'admin' ? '<a href="admin.html"' + (active === 'admin' ? ' class="on"' : '') + '>Inspectors</a>' : '') + '</nav>';
    var el = document.getElementById('chrome');
    if (el) {
      el.innerHTML = '<header class="topbar"><div class="wrap topbar-in">' +
        '<a class="brand" href="app.html"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M12 2c.5 3.2-1.3 4.6-2.6 6.2C8 9.9 7 11.4 7 13.5A5 5 0 0 0 12 18.5a5 5 0 0 0 5-5c0-1.6-.7-2.8-1.4-3.9-.3 1.1-1 1.8-1.8 2 .7-2.8-.3-6.6-1.8-9.6z"/><path d="M5 21h14v1.5H5z"/></svg></span><span>' + esc(app) + '</span></a>' +
        nav + '<div class="who"><span class="who-name">' + esc(profile.full_name) + '</span>' +
        '<button class="btn btn-ghost btn-sm" type="button" id="logoutBtn">Log out</button></div></div></header>';
      document.getElementById('logoutBtn').addEventListener('click', signOut);
    }
    var f = document.getElementById('foot');
    if (f) f.innerHTML = '<footer class="foot wrap"><span>Based on RA 9514 – Revised IRR 2019 (Rule 10). Decision support only; the Fire Marshal’s determination governs.</span></footer>';
  }

  /* Idle auto-logout */
  function touch() { store('fsi_last', String(Date.now())); }
  function watchIdle() {
    var last = 0, handler = function () { var n = Date.now(); if (n - last > 15000) { last = n; touch(); } };
    ['click', 'keydown', 'touchstart', 'scroll'].forEach(function (ev) { window.addEventListener(ev, handler, { passive: true }); });
    touch();
  }
  function idleExpired() {
    var last = parseInt(store('fsi_last'), 10), hrs = cfg.IDLE_HOURS || 2;
    return last && (Date.now() - last) > hrs * 3600 * 1000;
  }

  /**
   * Page guard. Resolves with {session, user, profile} for a registered, active inspector;
   * otherwise sends the visitor back to the login page.
   */
  function requireAuth(opts) {
    opts = opts || {};
    if (!sb) { notConfigured(); return never(); }
    return sb.auth.getSession().then(function (r) {
      var session = r.data && r.data.session;
      if (!session) { location.replace('index.html'); return never(); }
      if (idleExpired()) { msgOnce('You were logged out after a period of inactivity.'); return signOut().then(never); }
      return sb.from('inspectors').select('*').eq('user_id', session.user.id).maybeSingle().then(function (q) {
        var profile = q.data;
        if (q.error || !profile) {
          msgOnce('This login is not linked to a registered inspector. Ask your administrator to register your email and ID number.');
          return sb.auth.signOut().then(function () { location.replace('index.html'); return never(); });
        }
        if (!profile.active) {
          msgOnce('Your account has been disabled. Contact your administrator.');
          return sb.auth.signOut().then(function () { location.replace('index.html'); return never(); });
        }
        if (opts.admin && profile.role !== 'admin') { location.replace('app.html'); return never(); }
        watchIdle();
        chrome(profile, opts.active);
        return { session: session, user: session.user, profile: profile };
      });
    });
  }

  window.Fsi = {
    cfg: cfg, sb: sb, configured: configured, esc: esc, requireAuth: requireAuth, signOut: signOut,
    baseUrl: baseUrl, todayLocal: todayLocal, notConfigured: notConfigured, never: never,
    takeMsg: function () { try { var m = sessionStorage.getItem('fsi_msg'); sessionStorage.removeItem('fsi_msg'); return m; } catch (e) { return null; } }
  };
})();
