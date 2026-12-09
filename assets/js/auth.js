/* Login / create password / forgot password / recovery */
(function () {
  'use strict';
  var Fsi = window.Fsi, sb = Fsi.sb;
  var $ = function (id) { return document.getElementById(id); };
  if (!sb) { Fsi.notConfigured(); return; }

  var recovering = /type=recovery/.test(location.hash) || /[?&]type=recovery/.test(location.search);

  function show(mode) {
    ['fSignin', 'fSignup', 'fForgot', 'fRecover'].forEach(function (id) { $(id).hidden = $(id).dataset.mode !== mode; });
    $('tabs').hidden = (mode === 'forgot' || mode === 'recover');
    Array.prototype.forEach.call($('tabs').children, function (b) { b.classList.toggle('on', b.dataset.mode === mode); });
    say('');
  }
  function say(text, type) {
    $('msg').innerHTML = text ? '<div class="flash flash-' + (type || 'err') + '">' + Fsi.esc(text) + '</div>' : '';
  }
  function busy(form, on) { Array.prototype.forEach.call(form.querySelectorAll('button[type=submit]'), function (b) { b.disabled = on; }); }
  function passwordProblem(pw) {
    if (pw.length < 8) return 'Password must be at least 8 characters.';
    if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return 'Password must contain letters and at least one number.';
    if (pw.length > 72) return 'Password is too long (72 characters maximum).';
    return null;
  }

  Array.prototype.forEach.call($('tabs').children, function (b) { b.addEventListener('click', function () { show(b.dataset.mode); }); });
  $('toForgot').addEventListener('click', function () { show('forgot'); });
  $('toSignin').addEventListener('click', function () { show('signin'); });

  /* ---- log in ---- */
  $('fSignin').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('siEmail').value.trim().toLowerCase(), pw = $('siPass').value;
    if (!email || !pw) { say('Enter your email and password.'); return; }
    busy(this, true); say('');
    var form = this;
    sb.auth.signInWithPassword({ email: email, password: pw }).then(function (r) {
      busy(form, false);
      if (r.error) {
        var m = r.error.message || '';
        if (/not confirmed/i.test(m)) say('Please confirm your email first – open the link we sent to your inbox.');
        else if (/invalid login/i.test(m)) say('Incorrect email or password.');
        else if (/rate|too many/i.test(m)) say('Too many attempts. Please wait a few minutes and try again.');
        else say(m);
        return;
      }
      location.href = 'app.html';
    }).catch(function () { busy(form, false); say('Network error. Check your connection and try again.'); });
  });

  /* ---- create password (registered inspectors only) ---- */
  $('fSignup').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('suEmail').value.trim().toLowerCase(), badge = $('suBadge').value.trim();
    var pw = $('suPass').value, pw2 = $('suPass2').value;
    if (!email || !badge) { say('Enter the email and ID number your administrator registered.'); return; }
    if (pw !== pw2) { say('Passwords do not match.'); return; }
    var pp = passwordProblem(pw); if (pp) { say(pp); return; }
    var form = this; busy(form, true); say('');
    sb.auth.signUp({
      email: email, password: pw,
      options: { data: { badge_no: badge }, emailRedirectTo: Fsi.baseUrl() + 'index.html' }
    }).then(function (r) {
      busy(form, false);
      if (r.error) {
        var m = r.error.message || '';
        if (/database error|not.?registered/i.test(m)) say('No registration matches that email and ID number. Ask your administrator to register you (check spelling).');
        else if (/already/i.test(m)) say('An account already exists for this email. Log in, or use “Forgot your password?”.');
        else if (/rate|too many|seconds/i.test(m)) say('Please wait a moment before trying again.');
        else say(m);
        return;
      }
      var u = r.data && r.data.user;
      if (u && u.identities && u.identities.length === 0) { say('An account already exists for this email. Log in, or use “Forgot your password?”.'); return; }
      if (r.data && r.data.session) { location.href = 'app.html'; return; }
      show('signin');
      say('Almost done – we sent a confirmation link to ' + email + '. Open it, then log in.', 'ok');
    }).catch(function () { busy(form, false); say('Network error. Check your connection and try again.'); });
  });

  /* ---- forgot password ---- */
  $('fForgot').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('fgEmail').value.trim().toLowerCase();
    if (!email) { say('Enter your email.'); return; }
    var form = this; busy(form, true);
    sb.auth.resetPasswordForEmail(email, { redirectTo: Fsi.baseUrl() + 'index.html' }).then(function (r) {
      busy(form, false);
      if (r.error && /rate|seconds|too many/i.test(r.error.message || '')) { say('Please wait a minute before requesting another link.'); return; }
      say('If that email is registered, a reset link is on its way. Check your inbox (and spam).', 'ok');
    }).catch(function () { busy(form, false); say('Network error. Try again.'); });
  });

  /* ---- set new password after clicking the emailed link ---- */
  $('fRecover').addEventListener('submit', function (e) {
    e.preventDefault();
    var pw = $('rcPass').value, pw2 = $('rcPass2').value;
    if (pw !== pw2) { say('Passwords do not match.'); return; }
    var pp = passwordProblem(pw); if (pp) { say(pp); return; }
    var form = this; busy(form, true);
    sb.auth.updateUser({ password: pw }).then(function (r) {
      busy(form, false);
      if (r.error) { say(r.error.message); return; }
      location.href = 'app.html';
    }).catch(function () { busy(form, false); say('Network error. Try again.'); });
  });

  sb.auth.onAuthStateChange(function (event) {
    if (event === 'PASSWORD_RECOVERY') { recovering = true; show('recover'); }
  });

  /* ---- start ---- */
  if (recovering) show('recover');
  else {
    sb.auth.getSession().then(function (r) { if (r.data && r.data.session && !recovering) location.replace('app.html'); });
    show('signin');
    var m = Fsi.takeMsg(); if (m) say(m, 'warn');
  }
})();
