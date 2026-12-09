/* Administrator: register inspectors, disable, promote, send reset emails */
(function () {
  'use strict';
  var Fsi = window.Fsi, esc = Fsi.esc, sb = Fsi.sb;
  var me = null;

  function status(u) { return !u.active ? 'disabled' : (u.user_id ? 'active' : 'invited'); }
  function statusText(s) { return s === 'invited' ? 'Awaiting password' : s.charAt(0).toUpperCase() + s.slice(1); }
  function fmt(ts) {
    if (!ts) return '—';
    var d = new Date(ts); return d.toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
  }
  function flash(text, type) {
    var el = document.getElementById('flash');
    el.innerHTML = text ? '<div class="flash flash-' + (type || 'ok') + '" role="status">' + esc(text) + '</div>' : '';
    if (text) window.scrollTo(0, 0);
  }

  function shell() {
    document.getElementById('main').innerHTML =
      '<h1>Registered inspectors</h1><div id="flash"></div>' +
      '<section class="card"><h2>Register a new inspector</h2><p class="muted">Only people listed here can create a password and use the app.</p>' +
      '<form id="addForm" class="grid-form">' +
      '<label>Full name <input name="full_name" required></label><label>ID / badge number <input name="badge_no" required></label>' +
      '<label>Email <input type="email" name="email" required></label><label>Office / station <input name="office" placeholder="optional"></label>' +
      '<label>Role <select name="role"><option value="inspector">Inspector</option><option value="admin">Administrator</option></select></label>' +
      '<div class="form-actions"><button class="btn" type="submit">Register</button></div></form></section>' +
      '<section class="card"><h2 id="countH">All accounts</h2><div id="list"><p class="muted">Loading…</p></div></section>';
    document.getElementById('addForm').addEventListener('submit', add);
    document.getElementById('list').addEventListener('click', act);
  }

  function load() {
    return Promise.all([
      sb.from('inspectors').select('*').order('role', { ascending: true }).order('full_name'),
      sb.from('inspections').select('user_id').limit(10000)
    ]).then(function (res) {
      var list = document.getElementById('list');
      if (res[0].error) { list.innerHTML = '<div class="flash flash-err">' + esc(res[0].error.message) + '</div>'; return; }
      var counts = {};
      (res[1].data || []).forEach(function (r) { counts[r.user_id] = (counts[r.user_id] || 0) + 1; });
      var users = res[0].data || [];
      document.getElementById('countH').textContent = 'All accounts (' + users.length + ')';
      list.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>Name</th><th>ID</th><th>Email</th><th>Role</th><th>Status</th><th>Records</th><th>Created password</th><th></th></tr></thead><tbody>' +
        users.map(function (u) {
          var s = status(u), self = u.user_id === me.user_id;
          return '<tr data-id="' + esc(u.id) + '" data-email="' + esc(u.email) + '" data-role="' + esc(u.role) + '" data-active="' + u.active + '">' +
            '<td><strong>' + esc(u.full_name) + '</strong>' + (u.office ? '<br><span class="muted">' + esc(u.office) + '</span>' : '') + '</td>' +
            '<td>' + esc(u.badge_no) + '</td><td>' + esc(u.email) + '</td><td>' + (u.role === 'admin' ? 'Administrator' : 'Inspector') + '</td>' +
            '<td><span class="pill pill-' + s + '">' + statusText(s) + '</span></td><td>' + (counts[u.user_id] || 0) + '</td><td>' + fmt(u.activated_at) + '</td>' +
            '<td class="actions">' + (self ? '<span class="muted">You</span>' :
              '<button class="btn btn-sm btn-ghost" data-a="toggle">' + (u.active ? 'Disable' : 'Enable') + '</button> ' +
              '<button class="btn btn-sm btn-ghost" data-a="role">' + (u.role === 'admin' ? 'Make inspector' : 'Make admin') + '</button> ' +
              (u.user_id ? '<button class="btn btn-sm btn-ghost" data-a="reset">Send reset email</button> ' : '') +
              '<button class="btn btn-sm btn-danger" data-a="delete">Remove</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    });
  }

  function add(e) {
    e.preventDefault();
    var f = e.target, v = function (n) { return f.elements[n].value.trim(); };
    var row = { full_name: v('full_name'), badge_no: v('badge_no'), email: v('email').toLowerCase(), office: v('office'), role: v('role') };
    if (!row.full_name || !row.badge_no || !/^\S+@\S+\.\S+$/.test(row.email)) { flash('Enter full name, ID/badge number and a valid email.', 'err'); return; }
    sb.from('inspectors').insert(row).then(function (r) {
      if (r.error) { flash(r.error.code === '23505' ? 'That email or ID number is already registered.' : r.error.message, 'err'); return; }
      flash(row.full_name + ' registered. Tell them to open “Create password” on the login page with this email and ID number.');
      f.reset(); load();
    });
  }

  function act(e) {
    var b = e.target.closest('button[data-a]'); if (!b) return;
    var tr = b.closest('tr'), id = tr.dataset.id, a = b.dataset.a;
    var q;
    if (a === 'toggle') {
      var on = tr.dataset.active !== 'true';
      if (!on && !confirm('Disable this account? They will no longer be able to use the app.')) return;
      q = sb.from('inspectors').update({ active: on }).eq('id', id).select('id').then(function (r) { return [r, on ? 'Account enabled.' : 'Account disabled.']; });
    } else if (a === 'role') {
      var toAdmin = tr.dataset.role !== 'admin';
      if (!confirm(toAdmin ? 'Give this person administrator rights?' : 'Remove administrator rights?')) return;
      q = sb.from('inspectors').update({ role: toAdmin ? 'admin' : 'inspector' }).eq('id', id).select('id').then(function (r) { return [r, 'Role updated.']; });
    } else if (a === 'reset') {
      q = sb.auth.resetPasswordForEmail(tr.dataset.email, { redirectTo: Fsi.baseUrl() + 'index.html' }).then(function (r) { return [{ error: r.error, data: [1] }, 'Password reset email sent to ' + tr.dataset.email + '.']; });
    } else if (a === 'delete') {
      if (!confirm('Remove this inspector permanently?')) return;
      q = sb.from('inspectors').delete().eq('id', id).select('id').then(function (r) { return [r, 'Inspector removed.']; });
    }
    if (!q) return;
    q.then(function (x) {
      var r = x[0];
      if (r.error) {
        flash(r.error.code === '23503' ? 'This inspector has saved inspection records, so they cannot be removed. Disable the account instead.' : r.error.message, 'err');
      } else if (!r.data || !r.data.length) flash('Nothing was changed.', 'err');
      else { flash(x[1]); load(); }
    });
  }

  Fsi.requireAuth({ admin: true, active: 'admin' }).then(function (ctx) { me = ctx.profile; shell(); load(); });
})();
