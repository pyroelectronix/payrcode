/* Saved inspections list (Row Level Security limits what each inspector can see) */
(function () {
  'use strict';
  var Fsi = window.Fsi, esc = Fsi.esc;
  var LABELS = {
    assembly: 'Assembly', educational: 'Educational', daycare: 'Day care', healthcare: 'Health care', boardcare: 'Board & care',
    detention: 'Detention', hotel: 'Hotel / dormitory', apartment: 'Apartment', dwelling: 'Dwelling', mercantile: 'Mercantile',
    business: 'Business', industrial: 'Industrial', storage: 'Storage'
  };
  function fmtDate(d) {
    var p = String(d || '').split('-'); if (p.length !== 3) return esc(d);
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+p[1] - 1] + ' ' + (+p[2]) + ', ' + p[0];
  }

  Fsi.requireAuth({ active: 'history' }).then(function (ctx) {
    var admin = ctx.profile.role === 'admin', main = document.getElementById('main');
    main.innerHTML = '<h1>Inspection records</h1><section class="card" id="box"><p class="muted">Loading…</p></section>';
    return Fsi.sb.from('inspections')
      .select('id, ref_no, project_name, address, occupancy, inspection_date, storeys, total_load, checks_pass, checks_fail, created_at, inspectors(full_name)')
      .order('created_at', { ascending: false }).limit(500)
      .then(function (r) {
        var box = document.getElementById('box');
        if (r.error) { box.innerHTML = '<div class="flash flash-err">Could not load records: ' + esc(r.error.message) + '</div>'; return; }
        var rows = r.data || [];
        if (!rows.length) { box.innerHTML = '<p>No saved inspections yet. <a href="app.html"><strong>Start a new inspection</strong></a>.</p>'; return; }
        box.innerHTML = '<div class="table-wrap"><table class="table"><thead><tr><th>Ref. no.</th><th>Establishment</th><th>Occupancy</th><th>Date</th><th>Floors</th><th>Total load</th><th>Checks</th>' +
          (admin ? '<th>Inspector</th>' : '') + '<th></th></tr></thead><tbody>' +
          rows.map(function (x) {
            return '<tr data-id="' + x.id + '"><td>' + esc(x.ref_no) + '</td><td><strong>' + esc(x.project_name) + '</strong><br><span class="muted">' + esc(x.address) + '</span></td>' +
              '<td>' + esc(LABELS[x.occupancy] || x.occupancy) + '</td><td>' + fmtDate(x.inspection_date) + '</td><td>' + x.storeys + '</td><td>' + x.total_load + ' persons</td>' +
              '<td><span class="pill pill-pass">' + x.checks_pass + ' pass</span> <span class="pill ' + (x.checks_fail ? 'pill-fail' : 'pill-info') + '">' + x.checks_fail + ' fail</span></td>' +
              (admin ? '<td>' + esc(x.inspectors ? x.inspectors.full_name : '') + '</td>' : '') +
              '<td class="actions"><a class="btn btn-sm" href="app.html?id=' + x.id + '">Open</a> <button class="btn btn-sm btn-danger js-del" type="button">Delete</button></td></tr>';
          }).join('') + '</tbody></table></div>';
        box.addEventListener('click', function (e) {
          if (!e.target.classList.contains('js-del')) return;
          var tr = e.target.closest('tr');
          if (!confirm('Delete this inspection record permanently?')) return;
          Fsi.sb.from('inspections').delete().eq('id', +tr.dataset.id).select('id').then(function (d) {
            if (d.error) alert(d.error.message);
            else if (!d.data || !d.data.length) alert('Could not delete this record.');
            else tr.remove();
          });
        });
      });
  });
})();
