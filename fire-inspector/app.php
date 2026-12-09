<?php
declare(strict_types=1);
require __DIR__ . '/inc/bootstrap.php';
ensure_schema();
$me = require_login();

$saved = null; $savedId = 0; $savedRef = '';
if (!empty($_GET['id'])) {
    $s = db()->prepare("SELECT id, ref_no, user_id, input_json FROM inspections WHERE id = ?");
    $s->execute([(int)$_GET['id']]);
    $row = $s->fetch();
    if ($row && ((int)$row['user_id'] === (int)$me['id'] || $me['role'] === 'admin')) {
        $saved = json_decode($row['input_json'], true);
        $savedId = (int)$row['id'];
        $savedRef = $row['ref_no'];
    } else {
        flash('That record was not found.', 'err');
        redirect('history.php');
    }
}
$boot = [
    'csrf' => csrf_token(),
    'saved' => $saved, 'savedId' => $savedId, 'savedRef' => $savedRef,
    'inspector' => ['name' => $me['full_name'], 'badge' => $me['badge_no'], 'office' => $me['office']],
    'today' => date('Y-m-d'),
];
page_head($savedId ? 'Inspection ' . $savedRef : 'New inspection', ['user' => $me, 'active' => 'new']);
?>
<div id="formView">
<h1 class="screen-only"><?= $savedId ? 'Inspection ' . h($savedRef) : 'New fire safety inspection' ?></h1>
<p class="muted screen-only">Enter what you measure on site and press <kbd>Enter</kbd> (or “Compute requirements”). The app applies RA 9514 RIRR 2019 and shows the occupant load, required exits, and the required width and load of every door and stair.</p>

<form id="inspForm" novalidate autocomplete="off">
  <section class="card">
    <h2>1 · Establishment</h2>
    <div class="grid-form">
      <label class="span2">Establishment / project name <input id="project" required></label>
      <label class="span2">Address <input id="address"></label>
      <label>Owner / representative <input id="owner"></label>
      <label>Inspection date <input type="date" id="idate"></label>
    </div>
  </section>

  <section class="card">
    <h2>2 · Building &amp; occupancy</h2>
    <div class="grid-form">
      <label class="span2">Occupancy classification
        <select id="occupancy" required></select></label>
      <label>Hazard of contents
        <select id="hazard">
          <option value="low">Low – offices, classrooms, churches, guest rooms</option>
          <option value="moderate">Moderate (ordinary) – shops, dining, light manufacturing, parking</option>
          <option value="high">High (extra) – cooking, woodworking, painting, flammable liquids</option>
        </select></label>
      <label>Status
        <select id="existing"><option value="0">New building</option><option value="1">Existing building</option></select></label>
      <label>Storeys above ground
        <input id="storeys" type="number" min="1" max="120" value="1" inputmode="numeric"></label>
      <label>Basement levels
        <input id="basements" type="number" min="0" max="10" value="0" inputmode="numeric"></label>
      <label>Building height, m <span class="hint">lowest fire-truck access to top occupied floor (optional)</span>
        <input id="height" type="number" min="0" step="0.1" inputmode="decimal"></label>
      <label id="unitsWrap" hidden>Number of dwelling units
        <input id="units" type="number" min="0" inputmode="numeric"></label>
      <label class="check span2"><input type="checkbox" id="sprinklered">
        Protected throughout by an approved, supervised automatic sprinkler system</label>
      <fieldset class="span2 checks"><legend>Special extinguisher hazards present</legend>
        <label class="check"><input type="checkbox" id="classB"> Flammable liquids/gases (Class B)</label>
        <label class="check"><input type="checkbox" id="classC"> Energized electrical equipment (Class C)</label>
        <label class="check"><input type="checkbox" id="classD"> Combustible metals (Class D)</label>
      </fieldset>
    </div>
  </section>

  <section class="card">
    <div class="card-head">
      <h2>3 · Floors, areas, doors &amp; stairs</h2>
      <p class="muted">Widths are <strong>clear widths in millimetres</strong> at the narrowest point. Separate several doors or stairs with commas, e.g. <code>1200, 1200, 900</code>.</p>
    </div>
    <div id="floors" class="floors"></div>
  </section>

  <section class="card">
    <h2>4 · Inspector remarks</h2>
    <label>Observations / violations noted <textarea id="remarks" rows="3" placeholder="Optional – e.g. exit door chained, extinguisher expired…"></textarea></label>
  </section>

  <div class="sticky-actions">
    <button class="btn btn-lg" type="submit" id="computeBtn">Compute requirements <kbd>Enter ↵</kbd></button>
    <button class="btn btn-ghost" type="button" id="resetBtn">Clear form</button>
  </div>
</form>
</div>

<div id="resultView" hidden></div>

<script>window.FSI = <?= json_encode($boot, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE) ?>;</script>
<script src="assets/js/rules.js"></script>
<script src="assets/js/app.js"></script>
<?php page_foot();
