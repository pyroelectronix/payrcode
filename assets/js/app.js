/* Inspection form + results UI. Uses window.FireCode (rules.js) and window.FSI (boot data from app.php). */
(function () {
  'use strict';
  var FC = window.FireCode, Fsi = window.Fsi, BOOT = {};
  var OCC = FC.OCCUPANCIES;
  var $ = function (id) { return document.getElementById(id); };
  var qs = function (el, sel) { return el.querySelector(sel); };
  var qsa = function (el, sel) { return Array.prototype.slice.call(el.querySelectorAll(sel)); };
  var savedId = 0, savedRef = '';
  var lastInput = null, lastResult = null;
  var DRAFT_KEY = 'fsi_draft_v1';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fmt(n) { return Number(n).toLocaleString('en-US', { maximumFractionDigits: 1 }); }
  function ordinal(n) {
    var s = ['th', 'st', 'nd', 'rd'], v = n % 100;
    return n + (s[(v - 20) % 10] || s[v] || s[0]);
  }
  function floorName(level) {
    if (level === 0) return 'Ground floor';
    if (level > 0) return ordinal(level + 1) + ' floor';
    return 'Basement ' + (-level);
  }
  function getNum(el) { var v = parseFloat(el.value); return isFinite(v) ? v : null; }

  /* ---------------- occupancy select ---------------- */
  var occSel = $('occupancy');
  Object.keys(OCC).forEach(function (k) {
    var o = document.createElement('option');
    o.value = k; o.textContent = OCC[k].label;
    occSel.appendChild(o);
  });

  /* ---------------- floor cards ---------------- */
  function useOptions(selected) {
    var occ = OCC[occSel.value];
    return occ.uses.map(function (u) {
      return '<option value="' + esc(u.id) + '"' + (u.id === selected ? ' selected' : '') + '>' + esc(u.label) + '</option>';
    }).join('');
  }

  function areaRowHtml(a) {
    a = a || {};
    return '<div class="arow">' +
      '<label class="a-use-w">Use / area type<select class="a-use">' + useOptions(a.use) + '</select></label>' +
      '<label class="a-area-w">Floor area, m²<input class="a-area" type="number" min="0" step="any" inputmode="decimal" value="' + esc(a.area == null ? '' : a.area) + '"></label>' +
      '<label class="a-seats-w" hidden>Fixed seats<input class="a-seats" type="number" min="0" inputmode="numeric" value="' + esc(a.seats == null ? '' : a.seats) + '"></label>' +
      '<label class="a-manual-w"><span class="a-manual-l">Max. persons (optional)</span><input class="a-manual" type="number" min="0" inputmode="numeric" value="' + esc(a.manual == null ? '' : a.manual) + '"></label>' +
      '<button type="button" class="x js-rmarea" aria-label="Remove this area" title="Remove">×</button></div>';
  }

  function syncAreaRow(row) {
    var occ = OCC[occSel.value];
    var use = occ.uses.filter(function (u) { return u.id === qs(row, '.a-use').value; })[0] || occ.uses[0];
    qs(row, '.a-seats-w').hidden = !use.seats;
    var manualW = qs(row, '.a-manual-w');
    manualW.hidden = occ.loadMode === 'none';
    qs(row, '.a-manual-l').textContent = (use.manual || occ.loadMode === 'manual')
      ? 'Max. probable persons (required)'
      : 'Max. persons if higher (optional)';
  }

  function floorHtml(level, d) {
    d = d || {};
    var isGround = level === 0;
    var areas = (d.areas && d.areas.length ? d.areas : [{}]).map(areaRowHtml).join('');
    var hz = d.hazard || '';
    return '<summary><span class="f-title">' + esc(d.label || floorName(level)) + '</span><span class="f-sum muted"></span></summary>' +
      '<div class="floor-body">' +
      '<div class="grid-form"><label class="span2">Floor name<input class="f-label" value="' + esc(d.label || floorName(level)) + '"></label></div>' +
      '<div class="areas">' + areas + '</div>' +
      '<button type="button" class="btn btn-sm btn-ghost js-addarea">+ Add another use / area on this floor</button>' +
      '<div class="grid-form top-gap">' +
      '<label>' + (isGround ? 'Exit doors to outside – clear width, mm' : 'Exit doors – clear width, mm') +
        '<span class="hint">' + (isGround ? 'every door that exits to the street/yard' : 'doors into stairs / exit enclosures') + ', comma separated</span>' +
        '<input class="f-doors" inputmode="decimal" placeholder="e.g. 1200, 1200, 900" value="' + esc(d.doors || '') + '"></label>' +
      '<label>Exit stairs – clear width, mm' +
        '<span class="hint">' + (isGround ? 'stairs that discharge here (optional)' : 'each stair serving this floor') + ', comma separated</span>' +
        '<input class="f-stairs" inputmode="decimal" placeholder="e.g. 1120, 1120" value="' + esc(d.stairs || '') + '"></label>' +
      '<label>Other exits<span class="hint">ramps, horizontal exits, direct doors outside</span>' +
        '<input class="f-other" type="number" min="0" inputmode="numeric" value="' + esc(d.otherExits || '') + '"></label>' +
      '<label>Hazard on this floor<select class="f-hazard">' +
        '<option value=""' + (!hz ? ' selected' : '') + '>Same as building</option>' +
        '<option value="low"' + (hz === 'low' ? ' selected' : '') + '>Low</option>' +
        '<option value="moderate"' + (hz === 'moderate' ? ' selected' : '') + '>Moderate</option>' +
        '<option value="high"' + (hz === 'high' ? ' selected' : '') + '>High</option></select></label>' +
      '</div>' +
      '<details class="more"><summary>Optional measurements – tick to verify compliance</summary><div class="grid-form top-gap">' +
      '<label>Farthest travel distance to nearest exit, m<input class="f-travel" type="number" min="0" step="any" inputmode="decimal" value="' + esc(d.travelM || '') + '"></label>' +
      '<label>Overall building diagonal, m<input class="f-diag" type="number" min="0" step="any" inputmode="decimal" value="' + esc(d.diagonalM || '') + '"></label>' +
      '<label>Distance between the two exits, m<input class="f-sep" type="number" min="0" step="any" inputmode="decimal" value="' + esc(d.exitSepM || '') + '"></label>' +
      '<label>Narrowest corridor, clear mm<input class="f-corr" type="number" min="0" inputmode="numeric" value="' + esc(d.corridorMm || '') + '"></label>' +
      '<label>Longest dead-end corridor, m<input class="f-dead" type="number" min="0" step="any" inputmode="decimal" value="' + esc(d.deadEndM || '') + '"></label>' +
      '<label>Extinguishers installed on this floor<input class="f-ext" type="number" min="0" inputmode="numeric" value="' + esc(d.extInstalled || '') + '"></label>' +
      '</div></details>' +
      '<div class="floor-tools"><button type="button" class="btn btn-sm btn-ghost js-copyall">Copy areas, doors &amp; stairs to all other floors</button></div>' +
      '</div>';
  }

  function makeFloor(level, d) {
    var el = document.createElement('details');
    el.className = 'floor';
    el.dataset.level = String(level);
    el.innerHTML = floorHtml(level, d);
    qsa(el, '.arow').forEach(syncAreaRow);
    updateFloorSummary(el);
    return el;
  }

  function updateFloorSummary(fl) {
    var area = 0;
    qsa(fl, '.a-area').forEach(function (i) { area += parseFloat(i.value) || 0; });
    var seats = 0;
    qsa(fl, '.a-seats').forEach(function (i) { seats += parseFloat(i.value) || 0; });
    qs(fl, '.f-title').textContent = qs(fl, '.f-label').value || floorName(+fl.dataset.level);
    qs(fl, '.f-sum').textContent = area ? ' · ' + fmt(area) + ' m²' : (seats ? ' · ' + seats + ' seats' : '');
  }

  function levelsWanted() {
    var up = Math.max(1, Math.min(120, parseInt($('storeys').value, 10) || 1));
    var bs = Math.max(0, Math.min(10, parseInt($('basements').value, 10) || 0));
    var lv = [];
    for (var i = 0; i < up; i++) lv.push(i);
    for (var b = 1; b <= bs; b++) lv.push(-b);
    return lv;
  }

  // Only add / remove the floors that changed so a blur-triggered "change" event never
  // throws away the field the inspector just clicked into.
  function buildFloors() {
    var holder = $('floors'), levels = levelsWanted(), byLevel = {};
    qsa(holder, '.floor').forEach(function (f) {
      if (levels.indexOf(+f.dataset.level) < 0) f.remove(); else byLevel[f.dataset.level] = f;
    });
    levels.forEach(function (lv, idx) {
      var node = byLevel[String(lv)];
      if (!node) { node = makeFloor(lv); if (levels.length <= 3 || idx === 0) node.open = true; }
      if (holder.children[idx] !== node) holder.insertBefore(node, holder.children[idx] || null);
    });
  }

  function readFloorRaw(f) {
    var areas = qsa(f, '.arow').map(function (r) {
      return { use: qs(r, '.a-use').value, area: qs(r, '.a-area').value, seats: qs(r, '.a-seats').value, manual: qs(r, '.a-manual').value };
    });
    return {
      label: qs(f, '.f-label').value, level: +f.dataset.level, areas: areas,
      doors: qs(f, '.f-doors').value, stairs: qs(f, '.f-stairs').value, otherExits: qs(f, '.f-other').value,
      hazard: qs(f, '.f-hazard').value,
      travelM: qs(f, '.f-travel').value, diagonalM: qs(f, '.f-diag').value, exitSepM: qs(f, '.f-sep').value,
      corridorMm: qs(f, '.f-corr').value, deadEndM: qs(f, '.f-dead').value, extInstalled: qs(f, '.f-ext').value
    };
  }

  /* ---------------- collect / restore ---------------- */
  function collect() {
    return {
      occupancy: occSel.value,
      hazard: $('hazard').value,
      existing: $('existing').value === '1',
      sprinklered: $('sprinklered').checked,
      heightM: $('height').value,
      units: $('units').value,
      storeys: $('storeys').value, basements: $('basements').value,
      classB: $('classB').checked, classC: $('classC').checked, classD: $('classD').checked,
      meta: {
        project: $('project').value.trim(), address: $('address').value.trim(), owner: $('owner').value.trim(),
        date: $('idate').value, remarks: $('remarks').value.trim(),
        inspector: BOOT.inspector || {}
      },
      floors: qsa($('floors'), '.floor').map(readFloorRaw)
    };
  }

  function engineInput(inp) {
    var o = JSON.parse(JSON.stringify(inp));
    o.floors.forEach(function (f) {
      f.classB = inp.classB; f.classC = inp.classC; f.classD = inp.classD;
      if (!f.hazard) delete f.hazard;
    });
    return o;
  }

  function restore(d) {
    if (!d) return;
    occSel.value = d.occupancy in OCC ? d.occupancy : occSel.value;
    $('hazard').value = d.hazard || 'low';
    $('existing').value = d.existing ? '1' : '0';
    $('sprinklered').checked = !!d.sprinklered;
    $('height').value = d.heightM || '';
    $('units').value = d.units || '';
    $('storeys').value = d.storeys || 1; $('basements').value = d.basements || 0;
    $('classB').checked = !!d.classB; $('classC').checked = !!d.classC; $('classD').checked = !!d.classD;
    var m = d.meta || {};
    $('project').value = m.project || ''; $('address').value = m.address || ''; $('owner').value = m.owner || '';
    $('idate').value = m.date || (BOOT.today || Fsi.todayLocal()); $('remarks').value = m.remarks || '';
    syncOccupancyUi();
    var holder = $('floors'); holder.innerHTML = '';
    var byLevel = {};
    (d.floors || []).forEach(function (f) { byLevel[f.level] = f; });
    var levels = levelsWanted();
    levels.forEach(function (lv, idx) {
      var fl = makeFloor(lv, byLevel[lv]);
      if (levels.length <= 3 || idx === 0) fl.open = true;
      holder.appendChild(fl);
    });
  }

  // resetUses: when the occupancy changes, every area goes back to that occupancy's default use
  // (use ids such as "conc" mean different things in different occupancies, so they must not carry over).
  function syncOccupancyUi(resetUses) {
    $('unitsWrap').hidden = occSel.value !== 'apartment';
    qsa($('floors'), '.arow').forEach(function (row) {
      var sel = qs(row, '.a-use');
      sel.innerHTML = useOptions(resetUses ? null : sel.value);
      syncAreaRow(row);
    });
  }

  /* ---------------- draft autosave (browser only, per device) ---------------- */
  var draftTimer = null;
  function saveDraft() {
    if (savedId) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(function () {
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(collect())); } catch (e) { /* storage blocked – ignore */ }
    }, 600);
  }
  function loadDraft() {
    try { var s = localStorage.getItem(DRAFT_KEY); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }
  function clearDraft() { try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } }

  /* ---------------- results rendering ---------------- */
  var STATUS = { pass: 'PASS', fail: 'FAIL', warn: 'CHECK', info: 'INFO' };
  function pill(s, text) { return '<span class="pill pill-' + s + '">' + esc(text || STATUS[s]) + '</span>'; }
  function floorStatus(r) {
    var s = r.checks.map(function (c) { return c.status; });
    if (s.indexOf('fail') >= 0) return 'fail';
    if (s.indexOf('warn') >= 0) return 'warn';
    if (s.indexOf('pass') >= 0) return 'pass';
    return 'info';
  }
  function chk(r, id) { return r.checks.filter(function (c) { return c.id === id; })[0]; }

  function exitTable(title, ex, unit) {
    if (!ex || !ex.items || !ex.items.length) return '';
    var rows = ex.items.map(function (i) {
      return '<tr><td>' + unit + ' ' + i.n + '</td><td>' + fmt(i.width) + ' mm</td><td>≥ ' + fmt(i.minWidth) + ' mm</td>' +
        '<td><strong>' + i.assigned + '</strong> persons</td><td>' + i.capacity + ' persons</td><td>' + pill(i.status) + '</td></tr>';
    }).join('');
    return '<h4>' + esc(title) + '</h4><div class="table-wrap"><table class="table compact"><thead><tr><th></th><th>Clear width</th><th>Min. width</th>' +
      '<th>Occupant load assigned</th><th>Capacity at ' + ex.factor + ' mm/person</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function render(inp, res) {
    var b = res.building, sum = res.summary, m = inp.meta || {};
    var maxReq = res.floors.reduce(function (n, f) { return Math.max(n, f.exits.required || 0); }, 0);
    var h = '';
    h += '<div class="result-head"><div>' +
      '<p class="eyebrow">Fire safety requirements · ' + esc(res.code) + '</p>' +
      '<h1>' + esc(m.project || 'Untitled establishment') + '</h1>' +
      '<p class="muted">' + esc(m.address || '') + '</p>' +
      '<p class="meta-line">' + esc(res.occupancy.label) + ' <span class="sep">·</span> Division ' + esc(res.occupancy.section) +
        ' <span class="sep">·</span> ' + (b.existing ? 'Existing' : 'New') + ' building <span class="sep">·</span> Hazard: ' + esc(b.hazard) +
        ' <span class="sep">·</span> ' + (b.sprinklered ? 'Sprinklered' : 'Not sprinklered') + '</p>' +
      '<p class="meta-line muted">Inspector: ' + esc((m.inspector && m.inspector.name) || '') + (m.inspector && m.inspector.badge ? ' (ID ' + esc(m.inspector.badge) + ')' : '') +
        ' <span class="sep">·</span> Date: ' + esc(m.date || '') + (m.owner ? ' <span class="sep">·</span> Owner/rep.: ' + esc(m.owner) : '') +
        (savedRef ? ' <span class="sep">·</span> Ref: ' + esc(savedRef) : '') + '</p></div>' +
      '<div class="result-actions screen-only">' +
      '<button class="btn btn-ghost" type="button" id="editBtn">← Edit inputs</button>' +
      '<button class="btn" type="button" id="saveBtn">' + (savedId ? 'Update saved record' : 'Save record') + '</button>' +
      '<button class="btn btn-ghost" type="button" id="printBtn">Print / save PDF</button>' +
      '<span class="save-msg" id="saveMsg" role="status"></span></div></div>';

    if (res.issues.length) {
      h += '<div class="flash flash-err"><strong>Missing information</strong><ul>' + res.issues.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></div>';
    }

    h += '<div class="kpis">' +
      kpi('Total occupant load', fmt(b.totalLoad), 'persons, all floors') +
      kpi('Required exits', maxReq ? String(maxReq) : '—', 'on the most demanding floor') +
      kpi('Floors', String(b.floorsTotal), fmt(b.totalArea) + ' m² gross entered') +
      kpi('Highest floor load', fmt(b.maxFloorLoad), 'persons on one floor') +
      kpi('Checks', sum.fail ? sum.fail + ' fail' : 'No fails', sum.pass + ' pass · ' + sum.warn + ' to verify', sum.fail ? 'bad' : 'good') + '</div>';

    if (b.highRise) h += '<div class="flash flash-warn"><strong>High-rise building</strong> – height ' + b.heightM + ' m (≥ 15 m). Division 20 provisions apply.</div>';
    if (b.mercClass) h += '<div class="flash flash-info">Mercantile store classified as <strong>Class ' + esc(b.mercClass) + '</strong> (10.2.15.1).</div>';

    /* summary table */
    h += '<section class="card"><h2>Requirements at a glance</h2><div class="table-wrap"><table class="table"><thead><tr>' +
      '<th>Floor</th><th>Area</th><th>Occupant load</th><th>Exits required</th><th>Exits provided</th><th>Door width needed / provided</th><th>Stair width needed / provided</th><th>Extinguishers</th><th>Status</th></tr></thead><tbody>';
    res.floors.forEach(function (r) {
      var st = floorStatus(r);
      var dReq = r.doors && r.doors.requiredWidth ? fmt(r.doors.requiredWidth) + ' / ' + fmt(r.doors.providedWidth) + ' mm' : '—';
      var sReq = r.stairs && r.stairs.requiredWidth && r.level !== 0 ? fmt(r.stairs.requiredWidth) + ' / ' + fmt(r.stairs.providedWidth) + ' mm' : '—';
      h += '<tr><td><strong>' + esc(r.label) + '</strong></td><td>' + fmt(r.area) + ' m²</td><td><strong>' + fmt(r.load) + '</strong></td>' +
        '<td><strong>' + r.exits.required + '</strong></td><td>' + r.exits.provided + '</td><td>' + dReq + '</td><td>' + sReq + '</td>' +
        '<td>' + (r.extinguishers ? r.extinguishers.count + ' × ' + esc(r.extinguishers.rating) : '—') + '</td><td>' + pill(st) + '</td></tr>';
    });
    h += '</tbody></table></div></section>';

    /* floor detail */
    res.floors.forEach(function (r) {
      var st = floorStatus(r);
      h += '<section class="card floor-result"><div class="card-head row"><h2>' + esc(r.label) + '</h2>' + pill(st) + '</div>';
      h += '<div class="loadbox"><div><span class="big">' + fmt(r.load) + '</span> persons<br><span class="muted">occupant load</span></div>' +
        '<div><span class="big">' + r.exits.required + '</span> exits<br><span class="muted">required (' + r.exits.provided + ' provided)</span></div>';
      if (r.doors && r.doors.requiredWidth) h += '<div><span class="big">' + fmt(r.doors.requiredWidth) + '</span> mm<br><span class="muted">total door width needed</span></div>';
      if (r.stairs && r.stairs.requiredWidth && r.level !== 0) h += '<div><span class="big">' + fmt(r.stairs.requiredWidth) + '</span> mm<br><span class="muted">total stair width needed</span></div>';
      h += '</div>';

      h += '<details class="calc"><summary>How the occupant load was computed</summary><ul>' +
        r.breakdown.map(function (x) { return '<li>' + esc(x.use) + ': ' + esc(x.basis || '—') + ' → <strong>' + x.load + '</strong> persons <span class="ref">' + esc(x.ref) + '</span></li>'; }).join('') +
        '</ul></details>';

      h += '<ul class="checks">' + r.checks.map(function (c) {
        return '<li class="chk chk-' + c.status + '">' + pill(c.status) + '<div><strong>' + esc(c.label) + '</strong><br><span>' + esc(c.detail) + '</span>' +
          (c.ref ? ' <span class="ref">§ ' + esc(c.ref) + '</span>' : '') + '</div></li>';
      }).join('') + '</ul>';

      h += exitTable('Occupant load per exit door', r.doors, 'Door');
      h += exitTable('Occupant load per exit stair', r.stairs, 'Stair');
      if (r.extinguishers && r.extinguishers.classD === false) { /* no-op */ }
      h += '</section>';
    });

    /* systems */
    h += '<section class="card"><h2>Fire protection systems &amp; building requirements</h2><div class="table-wrap"><table class="table"><thead><tr><th>System</th><th>Determination</th><th>Basis</th></tr></thead><tbody>' +
      res.systems.map(function (s) {
        return '<tr><td><strong>' + esc(s.label) + '</strong></td><td>' +
          (s.level === 'required' ? pill('fail', 'REQUIRED') : pill('info', 'NOT TRIGGERED')) + ' ' + esc(s.detail) + '</td><td class="ref">§ ' + esc(s.ref) + '</td></tr>';
      }).join('') + '</tbody></table></div></section>';

    if (m.remarks) h += '<section class="card"><h2>Inspector remarks</h2><p class="pre">' + esc(m.remarks) + '</p></section>';

    h += '<section class="card notes"><h2>Basis &amp; assumptions</h2><ul>' + res.notes.map(function (n) { return '<li>' + esc(n) + '</li>'; }).join('') + '</ul></section>';
    h += '<div class="sign-block print-only"><div>Inspected by: ' + esc((m.inspector && m.inspector.name) || '') + '<span class="line"></span></div><div>Received by / owner’s representative<span class="line"></span></div></div>';

    var rv = $('resultView');
    rv.innerHTML = h;
    rv.hidden = false;
    $('formView').hidden = true;
    window.scrollTo(0, 0);

    $('editBtn').addEventListener('click', function () { rv.hidden = true; $('formView').hidden = false; window.scrollTo(0, 0); });
    $('printBtn').addEventListener('click', function () { window.print(); });
    $('saveBtn').addEventListener('click', save);
  }

  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' kpi-' + tone : '') + '"><span class="kpi-l">' + esc(label) + '</span><span class="kpi-v">' + esc(value) + '</span><span class="kpi-s">' + esc(sub) + '</span></div>';
  }

  /* ---------------- save ---------------- */
  function save() {
    var msg = $('saveMsg'), btn = $('saveBtn');
    if (!lastInput.meta.project) { msg.textContent = 'Enter the establishment name first (Edit inputs).'; msg.className = 'save-msg err'; return; }
    btn.disabled = true; msg.textContent = 'Saving…'; msg.className = 'save-msg';
    var b = lastResult.building, sm = lastResult.summary;
    var row = {
      project_name: lastInput.meta.project.slice(0, 160),
      address: (lastInput.meta.address || '').slice(0, 255),
      occupancy: lastInput.occupancy,
      inspection_date: lastInput.meta.date || Fsi.todayLocal(),
      storeys: b.floorsTotal, total_area: b.totalArea, total_load: b.totalLoad,
      checks_pass: sm.pass, checks_fail: sm.fail,
      input: lastInput, result: lastResult
    };
    var q = savedId
      ? Fsi.sb.from('inspections').update(row).eq('id', savedId).select('id, ref_no').single()
      : Fsi.sb.from('inspections').insert(row).select('id, ref_no').single();
    q.then(function (r) {
      btn.disabled = false;
      if (r.error || !r.data) {
        var t = (r.error && r.error.message) || 'Could not save.';
        if (/JWT|expired|not authenticated/i.test(t)) t = 'Your session expired – log in again (your entries are kept on this device).';
        else if (/row-level security|0 rows|multiple \(or no\) rows/i.test(t)) t = 'Not allowed to save this record (account disabled, or the record is not yours).';
        msg.textContent = t; msg.className = 'save-msg err'; return;
      }
      savedId = r.data.id; savedRef = r.data.ref_no;
      clearDraft();
      msg.textContent = 'Saved as ' + savedRef + ' ✓'; msg.className = 'save-msg ok';
      btn.textContent = 'Update saved record';
      try { history.replaceState(null, '', 'app.html?id=' + savedId); } catch (e) { /* ignore */ }
    }).catch(function () {
      btn.disabled = false; msg.textContent = 'Network error – your inputs are still on this device. Try again.'; msg.className = 'save-msg err';
    });
  }

  /* ---------------- compute ---------------- */
  function hasData(inp) {
    return inp.floors.some(function (f) {
      return f.areas.some(function (a) { return (parseFloat(a.area) > 0) || (parseFloat(a.seats) > 0) || (parseFloat(a.manual) > 0); });
    });
  }

  $('inspForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var inp = collect();
    var err = $('computeErr');
    if (err) err.remove();
    if (!hasData(inp)) {
      var d = document.createElement('div');
      d.id = 'computeErr'; d.className = 'flash flash-err'; d.setAttribute('role', 'alert');
      d.textContent = 'Enter the floor area (m²) of at least one floor before computing.';
      $('computeBtn').parentNode.insertBefore(d, $('computeBtn').parentNode.firstChild);
      return;
    }
    lastInput = inp;
    try {
      lastResult = FC.compute(engineInput(inp));
    } catch (ex) {
      alert('Could not compute: ' + ex.message);
      return;
    }
    render(lastInput, lastResult);
  });

  /* ---------------- events ---------------- */
  occSel.addEventListener('change', function () {
    syncOccupancyUi(true);
    saveDraft();
  });
  ['storeys', 'basements'].forEach(function (id) { $(id).addEventListener('change', function () { buildFloors(); saveDraft(); }); });

  $('floors').addEventListener('click', function (e) {
    var t = e.target, fl = t.closest('.floor');
    if (!fl) return;
    if (t.classList.contains('js-addarea')) {
      var wrap = qs(fl, '.areas');
      var tmp = document.createElement('div'); tmp.innerHTML = areaRowHtml({});
      var row = tmp.firstChild; wrap.appendChild(row); syncAreaRow(row);
      qs(row, '.a-area').focus();
    } else if (t.classList.contains('js-rmarea')) {
      var rows = qsa(fl, '.arow');
      if (rows.length > 1) { t.closest('.arow').remove(); updateFloorSummary(fl); saveDraft(); }
    } else if (t.classList.contains('js-copyall')) {
      var src = readFloorRaw(fl);
      if (!confirm('Copy the areas, doors and stairs of “' + src.label + '” to every other floor? Their current entries will be replaced.')) return;
      qsa($('floors'), '.floor').forEach(function (other) {
        if (other === fl) return;
        var lv = +other.dataset.level, label = qs(other, '.f-label').value;
        var copy = JSON.parse(JSON.stringify(src)); copy.label = label;
        // measurements are specific to each floor – never copy them
        copy.travelM = ''; copy.diagonalM = ''; copy.exitSepM = ''; copy.corridorMm = ''; copy.deadEndM = ''; copy.extInstalled = '';
        var open = other.open;
        var n = makeFloor(lv, copy); n.open = open;
        other.parentNode.replaceChild(n, other);
      });
      saveDraft();
    }
  });
  $('floors').addEventListener('change', function (e) {
    var fl = e.target.closest('.floor');
    if (!fl) return;
    if (e.target.classList.contains('a-use')) syncAreaRow(e.target.closest('.arow'));
  });
  $('floors').addEventListener('input', function (e) {
    var fl = e.target.closest('.floor');
    if (fl) updateFloorSummary(fl);
  });
  $('inspForm').addEventListener('input', saveDraft);
  $('inspForm').addEventListener('change', saveDraft);

  $('resetBtn').addEventListener('click', function () {
    if (!confirm('Clear everything on this form?')) return;
    clearDraft();
    restore({ occupancy: occSel.value, hazard: 'low', storeys: 1, basements: 0, meta: { date: (BOOT.today || Fsi.todayLocal()) }, floors: [] });
  });

  /* ---------------- init ---------------- */
  function ready() {
    var l = $('loadingMsg'); if (l) l.remove();
    $('formView').hidden = false;
  }

  function init() {
    if (BOOT.saved) { restore(BOOT.saved); ready(); return; }
    var draft = loadDraft();
    if (draft && draft.floors && draft.floors.length) {
      restore(draft);
      var n = document.createElement('div');
      n.className = 'flash flash-info screen-only';
      n.innerHTML = 'Your unsaved entries from this device were restored. <button type="button" class="linkbtn" id="dropDraft">Start fresh</button>';
      $('formView').insertBefore(n, $('formView').firstChild);
      $('dropDraft').addEventListener('click', function () { clearDraft(); location.reload(); });
    } else {
      restore({ occupancy: occSel.value, hazard: 'low', storeys: 1, basements: 0, meta: { date: BOOT.today }, floors: [] });
    }
    ready();
  }

  Fsi.requireAuth({ active: 'new' }).then(function (ctx) {
    BOOT.today = Fsi.todayLocal();
    BOOT.inspector = { name: ctx.profile.full_name, badge: ctx.profile.badge_no, office: ctx.profile.office };
    var id = parseInt(new URLSearchParams(location.search).get('id'), 10);
    if (!id) { init(); return; }
    return Fsi.sb.from('inspections').select('id, ref_no, input').eq('id', id).maybeSingle().then(function (r) {
      if (r.error || !r.data) { alert('That record was not found.'); location.replace('records.html'); return; }
      BOOT.saved = r.data.input; savedId = r.data.id; savedRef = r.data.ref_no;
      $('pageTitle').textContent = 'Inspection ' + savedRef;
      init();
    });
  });
})();
