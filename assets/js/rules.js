/*!
 * Fire Code rules engine
 * Source: RA 9514 – Revised Implementing Rules and Regulations (RIRR) 2019, Rule 10.
 * Every number below carries a section reference so an inspector can cite it.
 * Works in the browser (window.FireCode) and in Node (require) for testing.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FireCode = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CODE_NAME = 'RA 9514 RIRR 2019';

  /* ------------------------------------------------------------------ *
   * Occupancy tables
   * factor  = m² of floor area per person (occupant load factor)
   * seats   = occupant load is the number of fixed seats installed
   * manual  = occupant load must be entered (maximum probable population)
   * loadMode: 'calc'   -> max(calculated, entered)  (code says "not less than")
   *           'manual' -> entered value only
   * ------------------------------------------------------------------ */
  var OCCUPANCIES = {
    assembly: {
      label: 'Assembly (theaters, churches, halls, restaurants ≥50 persons, bars…)',
      sec: '10.2.8',
      loadMode: 'calc',
      uses: [
        { id: 'conc', label: 'Concentrated use, no fixed seats (auditorium, worship, dance floor, lodge)', factor: 0.65, ref: '10.2.8.1 A' },
        { id: 'less', label: 'Less concentrated (conference, dining, drinking, exhibit, gym, lounge)', factor: 1.4, ref: '10.2.8.1 B' },
        { id: 'stand', label: 'Standing room / waiting space', factor: 0.28, ref: '10.2.8.1 C' },
        { id: 'fixed', label: 'Fixed seats (enter number of seats)', seats: true, ref: '10.2.8.1 D' },
        { id: 'night', label: 'Bar w/ live entertainment, dance hall, disco, festival seating', factor: 0.65, ref: '10.2.8.1 A', nightlife: true }
      ],
      travel: { plain: 46, spr: 61, ref: '10.2.8.2 E' },
      corridor: { mm: 1120, ref: '10.2.8.2 D', note: 'for corridors serving 50 or more persons' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' }
    },
    educational: {
      label: 'Educational (schools, colleges, universities, nurseries)',
      sec: '10.2.9',
      loadMode: 'calc',
      uses: [
        { id: 'class', label: 'Classroom (net area)', factor: 1.9, ref: '10.2.9.1 B.1' },
        { id: 'shop', label: 'Shops, laboratories, vocational rooms (net area)', factor: 4.6, ref: '10.2.9.1 B.1' },
        { id: 'nursery', label: 'Dry nursery with sleeping facilities', factor: 3.3, ref: '10.2.9.1 B.1' },
        { id: 'fixed', label: 'Fixed seats (enter number of seats)', seats: true, ref: '10.2.9.1 B.2' },
        { id: 'asm', label: 'Lecture room / gym / cafeteria used for assembly (>50 persons)', factor: 1.4, ref: '10.2.9.1 B.3 → 10.2.8.1 B' },
        { id: 'asmc', label: 'Auditorium / chapel (concentrated, no fixed seats)', factor: 0.65, ref: '10.2.9.1 B.3 → 10.2.8.1 A' }
      ],
      travel: { plain: 46, spr: 61, ref: '10.2.9.2 C' },
      corridor: { mm: 1830, ref: '10.2.9.2 D.2' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' },
      roomRule: 'Every room ≥50 persons or >93 m² needs at least two remote doorways (10.2.9.2 B.1).'
    },
    daycare: {
      label: 'Day care (centers)',
      sec: '10.2.10',
      loadMode: 'calc',
      uses: [{ id: 'dc', label: 'Day care space', factor: 3.3, ref: '10.2.10.2' }],
      travel: { plain: 23, spr: 38, ref: '10.2.10.3 F.2.b / F.3', extra: 'Room door to exit: 15 m (30 m sprinklered); point in sleeping room to its door: 15 m.' },
      corridor: { mm: 915, ref: '10.2.5.2 F' },
      deadEnd: { plain: 6, spr: 10, ref: '10.2.10.3 E.2' },
      commonPath: { plain: 10, spr: 20, ref: '10.2.10.3 E.3' },
      note: 'Occupant load is the greater of 1 person/3.3 m² or the maximum probable population.'
    },
    healthcare: {
      label: 'Health care (hospitals, nursing homes, clinics with inpatients)',
      sec: '10.2.11',
      loadMode: 'calc',
      uses: [
        { id: 'sleep', label: 'Sleeping department (gross area)', factor: 11.1, ref: '10.2.11.1 D.4' },
        { id: 'treat', label: 'Inpatient treatment department (gross area)', factor: 22.3, ref: '10.2.11.1 D.4' },
        { id: 'other', label: 'Other areas – enter maximum probable persons', manual: true, ref: '10.2.11.1 D.4' }
      ],
      travel: { plain: 46, spr: 61, ref: '10.2.11.2 C.2.b / e', extra: 'Room door to exit: 30 m (45 m with sprinklers); sleeping room point to its door: 15 m.' },
      corridor: { mm: 2440, ref: '10.2.11.2 C.4', note: 'hospitals/nursing homes (1,830 mm in adjunct areas)' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.11.2 C.6' },
      commonPath: { plain: 10, spr: 10, ref: '10.2.11.2 C.6' },
      roomRule: 'Any room or suite >93 m² needs two remote exit-access doors (10.2.11.2 C.5).'
    },
    boardcare: {
      label: 'Residential board & care (large facility, >16 residents)',
      sec: '10.2.12.3',
      loadMode: 'calc',
      uses: [{ id: 'bc', label: 'Board & care (gross area)', factor: 18.6, ref: '10.2.12.3 B' }],
      travel: { plain: 46, spr: 61, ref: '10.2.12.3 C.6' },
      corridor: { mm: 1830, ref: '10.2.12.3 C.5.e' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.12.3 C.5.c' },
      commonPath: { plain: 20, spr: 20, ref: '10.2.12.3 C.5.b' },
      roomRule: 'Any room/suite >91 m² needs two remote exit-access doors (10.2.12.3 C.5.d). Facilities with ≤16 residents follow 10.2.14.2.'
    },
    detention: {
      label: 'Detention & correctional',
      sec: '10.2.13',
      loadMode: 'calc',
      uses: [{ id: 'dt', label: 'Detention area (gross area)', factor: 11.1, ref: '10.2.13.1 B' }],
      travel: { plain: 46, spr: 46, ref: '10.2.13.2 F.2', extra: 'Room door to exit: 30 m; point in sleeping room to its door: 10 m.' },
      corridor: { mm: 915, ref: '10.2.5.2 F' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' }
    },
    hotel: {
      label: 'Residential – hotel, motel, apartelle, pension house, inn, dormitory',
      sec: '10.2.14.3',
      loadMode: 'calc',
      uses: [{ id: 'res', label: 'Residential (gross area)', factor: 18.6, ref: '10.2.14.2 A' }],
      travel: { plain: 30, spr: 30, ref: '10.2.14.3 B.5.a', extra: 'Within a guest room to its corridor door: 23 m (38 m sprinklered).' },
      corridor: { mm: 1120, ref: '10.2.14.3 B.3' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.14.3 B.6.e' },
      commonPath: { plain: 10, spr: 10, ref: '10.2.14.3 B.6.d' }
    },
    apartment: {
      label: 'Residential – apartment / condominium building',
      sec: '10.2.14.4',
      loadMode: 'calc',
      uses: [{ id: 'res', label: 'Residential (gross area)', factor: 18.6, ref: '10.2.14.2 A' }],
      travel: { plain: 30, spr: 30, ref: '10.2.14.3 B.5.a (applied to apartments via 10.2.14.4 B.1)' },
      corridor: { mm: 1120, ref: '10.2.14.4 B.3.a', note: '1,120 mm for >50 persons; 910 mm for ≤50 persons' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.14.3 B.6.e' }
    },
    dwelling: {
      label: 'Single / two-family dwelling, lodging or rooming house (<15 persons)',
      sec: '10.2.14.5–6',
      loadMode: 'none',
      uses: [{ id: 'dw', label: 'Dwelling (gross area)', factor: null, ref: '10.2.14.6' }],
      travel: null,
      corridor: { mm: 900, ref: '10.2.14.6 B.1.d' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' }
    },
    mercantile: {
      label: 'Mercantile (stores, malls, supermarkets, markets, restaurants <50 persons)',
      sec: '10.2.15',
      loadMode: 'calc',
      uses: [
        { id: 'street', label: 'Street floor / sales floor below street (gross area)', factor: 2.8, ref: '10.2.15.1 C.1.a, c', sales: true },
        { id: 'upper', label: 'Upper floor used for sales (gross area)', factor: 5.6, ref: '10.2.15.1 C.1.d', sales: true },
        { id: 'back', label: 'Offices / storage / shipping, not open to public (gross area)', factor: 9.3, ref: '10.2.15.1 C.1.e' },
        { id: 'mall', label: 'Covered walkway / mall (gross area)', factor: 2.8, ref: '10.2.15.1 C.1.g' },
        { id: 'asm', label: 'Assembly area inside the store (less concentrated)', factor: 1.4, ref: '10.2.15.1 C.1.f → 10.2.8.1 B' }
      ],
      travel: { plain: 30, spr: 46, ref: '10.2.15.2 F', verify: 'The 46 m sprinklered limit is in the Code text. The 30 m base value is not legible in the supplied PDF text – verify against the printed Code.' },
      corridor: { mm: 800, ref: '10.2.15.2 E.3', note: 'minimum aisle width; Class A stores need one 1,500 mm aisle leading to an exit' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' }
    },
    business: {
      label: 'Business (offices, banks, BPO/call centers, clinics, government offices)',
      sec: '10.2.16',
      loadMode: 'calc',
      uses: [
        { id: 'gen', label: 'General office / business (gross area)', factor: 9.3, ref: '10.2.16.1 C.1' },
        { id: 'conc', label: 'Concentrated use – call center, IT center, BPO (gross area)', factor: 4.6, ref: '10.2.16.1 C.1 (2019 revision)' }
      ],
      travel: { plain: 46, spr: 61, ref: '10.2.16.2 F' },
      corridor: { mm: 915, ref: '10.2.5.2 F' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' }
    },
    industrial: {
      label: 'Industrial (factories, laboratories, laundries, power plants…)',
      sec: '10.2.17',
      loadMode: 'calc',
      uses: [
        { id: 'gen', label: 'General industrial (gross area)', factor: 9.3, ref: '10.2.17.1 B.1' },
        { id: 'special', label: 'Special-purpose / open industrial – enter maximum probable persons', manual: true, ref: '10.2.17.1 B.1' }
      ],
      travel: { plain: 61, spr: 76, ref: '10.2.17.2 F.1' },
      corridor: { mm: 1120, ref: '10.2.17.2 C' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' }
    },
    storage: {
      label: 'Storage (warehouses, parking garages, hangars, cold storage…)',
      sec: '10.2.18',
      loadMode: 'manual',
      uses: [{ id: 'st', label: 'Storage area – enter maximum probable persons', manual: true, ref: '10.2.18.1 A' }],
      travel: { plainHigh: 23, sprHigh: 30, ref: '10.2.18.1 B.4', onlyHighHazard: true },
      corridor: { mm: 915, ref: '10.2.5.2 F' },
      deadEnd: { plain: 6, spr: 6, ref: '10.2.5.2 I' }
    }
  };

  /* Table 7 / Table 8 – portable extinguishers (10.2.6.9 G.2) */
  var EXT_A = {
    low: { rating: '2-A', travel: 15, area: 200 },
    moderate: { rating: '3-A', travel: 12, area: 100 },
    high: { rating: '4-A', travel: 10, area: 75 }
  };
  var EXT_B = {
    low: { rating: '5-B', travel: 10, area: 200 },
    moderate: { rating: '10-B', travel: 10, area: 100 },
    high: { rating: '40-B', travel: 10, area: 75 }
  };

  /* ---------------------------- helpers ----------------------------- */
  function num(v) {
    var n = parseFloat(v);
    return isFinite(n) ? n : null;
  }
  function numList(a) {
    if (!a) return [];
    if (typeof a === 'string') a = a.split(/[\s,;]+/);
    return a.map(num).filter(function (n) { return n !== null && n > 0; });
  }
  function sum(a) { return a.reduce(function (s, n) { return s + n; }, 0); }
  function r1(n) { return Math.round(n * 10) / 10; }

  /* Table 1 – capacity factors (mm of clear width per person) */
  function capacityFactors(occKey, hazard, sprinklered) {
    var f = { stair: 7.6, level: 5.0, ref: '10.2.5.2 C, Table 1 (All others)' };
    if (occKey === 'boardcare') f = { stair: 10.0, level: 5.0, ref: 'Table 1 (Board and Care)' };
    if (occKey === 'healthcare') {
      f = sprinklered
        ? { stair: 7.6, level: 5.0, ref: 'Table 1 (Health Care, sprinklered)' }
        : { stair: 15.0, level: 13.0, ref: 'Table 1 (Health Care, non-sprinklered)' };
    }
    if (hazard === 'high') f = { stair: 18.0, level: 10.0, ref: 'Table 1 (High Hazards)' };
    return f;
  }

  function requiredExitCount(occKey, load, floorArea) {
    var n = 2, note = 'Minimum two (2) means of egress per storey – 10.2.5.2 G.1', single = null;
    if (load > 1000) { n = 4; note = 'Load >1,000: not less than four (4) means of egress – 10.2.5.2 G.2'; }
    else if (load > 500) { n = 3; note = 'Load >500 to 1,000: not less than three (3) means of egress – 10.2.5.2 G.2'; }
    else {
      if (occKey === 'storage' && load < 10 && floorArea < 1394) {
        n = 1; note = 'Storage <1,394 m² with fewer than 10 persons: one (1) means of egress allowed – 10.2.18.1 B.3.a';
      } else if (occKey === 'industrial') {
        single = 'One exit is allowed only for areas of <25 persons with direct ground-level exit, travel ≤15.5 m on the same level (10.2.17.2 E exception).';
      } else if (occKey === 'mercantile') {
        single = 'Class C stores may have a single exit if travel to the exit/mall ≤23 m (30 m if fully sprinklered) – 10.2.15.2 D.3–D.4.';
      } else if (occKey === 'apartment') {
        single = 'A single exit may be allowed for apartment buildings meeting the exceptions of 10.2.14.4 B.2 (≤3 storeys, enclosed stair, etc.).';
      }
    }
    return { n: n, note: note, single: single };
  }

  /* ---------------------------- main -------------------------------- */
  function compute(input) {
    var occ = OCCUPANCIES[input.occupancy];
    if (!occ) throw new Error('Unknown occupancy: ' + input.occupancy);

    var hazard = input.hazard || 'low';
    var spr = !!input.sprinklered;
    var existing = !!input.existing;
    var factors = capacityFactors(input.occupancy, hazard, spr);
    var issues = [];
    var notes = [];

    var floors = (input.floors || []).map(function (f, i) {
      return {
        label: f.label || ('Floor ' + (i + 1)),
        level: typeof f.level === 'number' ? f.level : i,
        areas: (f.areas && f.areas.length ? f.areas : [{ use: occ.uses[0].id, area: f.area }]),
        doors: numList(f.doors),
        stairs: numList(f.stairs),
        otherExits: parseInt(f.otherExits, 10) || 0,
        hazard: f.hazard || hazard,
        classB: !!f.classB,
        classC: !!f.classC,
        classD: !!f.classD,
        travelM: num(f.travelM),
        diagonalM: num(f.diagonalM),
        exitSepM: num(f.exitSepM),
        corridorMm: num(f.corridorMm),
        deadEndM: num(f.deadEndM),
        extInstalled: num(f.extInstalled)
      };
    });
    floors.sort(function (a, b) { return a.level - b.level; });

    /* ---- 1. occupant load per floor ---- */
    var salesFloors = 0, salesArea = 0;
    floors.forEach(function (fl) {
      fl.load = 0; fl.area = 0; fl.breakdown = []; fl.hasFixedSeats = false; fl.nightlifeLoad = 0;
      var floorHasSales = false;
      fl.areas.forEach(function (a) {
        var use = occ.uses.filter(function (u) { return u.id === a.use; })[0] || occ.uses[0];
        var area = num(a.area) || 0;
        var seats = num(a.seats) || 0;
        var manual = num(a.manual) || 0;
        var calc = 0, basis = '';
        if (use.seats) { calc = seats; basis = seats + ' fixed seats'; fl.hasFixedSeats = true; }
        else if (use.factor) { calc = area / use.factor; basis = area + ' m² ÷ ' + use.factor + ' m²/person'; }
        else if (use.manual) { basis = 'entered value'; }
        var load;
        if (occ.loadMode === 'none') load = 0;
        else if (use.manual || occ.loadMode === 'manual') load = Math.ceil(manual);
        else load = Math.ceil(Math.max(calc, manual));
        if ((use.manual || occ.loadMode === 'manual') && manual <= 0 && area > 0) {
          issues.push(fl.label + ': this use needs the maximum probable number of occupants (' + use.ref + ').');
        }
        if (manual > calc && calc > 0) basis += ' – overridden by entered maximum probable population (' + manual + ')';
        if (use.sales && area > 0) floorHasSales = true;
        if (use.nightlife) fl.nightlifeLoad += load;
        fl.area += area;
        fl.load += load;
        fl.breakdown.push({ use: use.label, ref: use.ref, area: area, seats: seats, load: load, basis: basis });
      });
      if (floorHasSales) { salesFloors++; salesArea += fl.area; }
    });

    var totalLoad = sum(floors.map(function (f) { return f.load; }));
    var totalArea = sum(floors.map(function (f) { return f.area; }));
    var aboveGround = floors.filter(function (f) { return f.level >= 0; });
    var storeys = aboveGround.length;
    var topFloor = aboveGround.length ? aboveGround[aboveGround.length - 1] : null;
    var heightM = num(input.heightM);
    var highRise = heightM !== null && heightM >= 15;
    var numFloorsAll = floors.length;
    var maxFloorLoad = floors.reduce(function (m, f) { return Math.max(m, f.load); }, 0);

    /* ---- 2. required egress capacity (persons) in direction of travel ---- */
    var up = floors.filter(function (f) { return f.level > 0; });      // ascending
    var down = floors.filter(function (f) { return f.level < 0; }).reverse(); // B1, B2…
    var capReq = {}; // level -> persons the stairs of that floor must carry
    var run = 0;
    for (var i = up.length - 1; i >= 0; i--) { run = Math.max(run, up[i].load); capReq[up[i].level] = run; }
    var capAbove = run;
    run = 0;
    for (var j = 0; j < down.length; j++) { run = Math.max(run, down[j].load); capReq[down[j].level] = run; }
    var capBelow = run;
    // cumulative load for Table 4 (stair min width)
    var cumAbove = {}, c = 0;
    for (i = up.length - 1; i >= 0; i--) { c += up[i].load; cumAbove[up[i].level] = c; }
    var cumBelow = {}; c = 0;
    for (j = 0; j < down.length; j++) { c += down[j].load; cumBelow[down[j].level] = c; }

    /* ---- 3. per-floor checks ---- */
    var results = floors.map(function (fl) {
      var isGround = fl.level === 0;
      var r = {
        label: fl.label, level: fl.level, area: r1(fl.area), load: fl.load, breakdown: fl.breakdown,
        checks: []
      };
      function add(id, label, status, detail, ref) {
        r.checks.push({ id: id, label: label, status: status, detail: detail, ref: ref || '' });
      }

      if (occ.loadMode === 'none') {
        r.exits = { required: 2, provided: fl.stairs.length + fl.doors.length + fl.otherExits, note: 'Means of escape – 10.2.14.6 B' };
        r.doors = { items: [], note: '' }; r.stairs = { items: [], note: '' };
        add('escape', 'Means of escape', 'info', 'Dwelling of more than two rooms: every sleeping/living/dining room needs two means of escape, one being a door or stairway to the outside at ground level.', '10.2.14.6 B.1.a');
        add('door', 'Door clear width', 'info', 'Not less than 700 mm clear width in the path of escape; escape paths from bedrooms not less than 900 mm.', '10.2.14.6 B.1.d, B.2.a');
        var dmin = fl.doors.length ? Math.min.apply(null, fl.doors) : null;
        if (dmin !== null) r.checks[1].status = dmin >= 700 ? 'pass' : 'fail', r.checks[1].detail += ' Smallest door entered: ' + dmin + ' mm.';
        addExtinguishers(fl, r, add);
        return r;
      }

      /* -- exits count -- */
      var req = requiredExitCount(input.occupancy, fl.load, fl.area);
      var provided = (isGround ? fl.doors.length : fl.stairs.length) + fl.otherExits;
      var exitStatus = provided >= req.n ? 'pass' : (provided >= 1 && req.single ? 'warn' : 'fail');
      r.exits = { required: req.n, provided: provided, note: req.note, single: req.single };
      add('exits', 'Number of exits (means of egress)', exitStatus,
        'Required: ' + req.n + ' · Provided: ' + provided + (isGround ? ' (exit doors + other exits)' : ' (exit stairs + other exits)') +
        (exitStatus === 'warn' ? ' — ' + req.single : ''), '10.2.5.2 G');

      /* -- stairs -- */
      var stairPersons = capReq.hasOwnProperty(fl.level) ? capReq[fl.level] : fl.load;
      var stairReqWidth = Math.ceil(stairPersons * factors.stair);
      var stairTotal = sum(fl.stairs);
      var cum = fl.level > 0 ? (cumAbove[fl.level] || 0) : (cumBelow[fl.level] || 0);
      var stairItems = fl.stairs.map(function (w, k) {
        var share = stairTotal ? stairPersons * w / stairTotal : 0;
        var cumShare = stairTotal ? cum * w / stairTotal : 0;
        var minW = existing ? 915 : (cum < 50 ? 915 : (cumShare >= 2000 ? 1420 : 1120));
        var cap = Math.floor(w / factors.stair);
        var ok = w >= minW && share <= cap + 1e-9;
        return { n: k + 1, width: w, minWidth: minW, capacity: cap, assigned: Math.ceil(share - 1e-9), status: ok ? 'pass' : 'fail' };
      });
      r.stairs = {
        factor: factors.stair, persons: stairPersons, requiredWidth: stairReqWidth, providedWidth: stairTotal,
        items: stairItems, cumulative: cum
      };
      if (!isGround && fl.load > 0) {
        if (!fl.stairs.length) {
          add('stairs', 'Exit stairs – width & capacity', provided >= req.n && fl.otherExits ? 'info' : 'fail',
            'No stair entered. Stairs must carry ' + stairPersons + ' persons = ' + stairReqWidth + ' mm total clear width at ' + factors.stair + ' mm/person.', '10.2.5.2 C, Table 1');
        } else {
          var allOk = stairItems.every(function (s) { return s.status === 'pass'; }) && stairTotal >= stairReqWidth;
          add('stairs', 'Exit stairs – width & capacity', allOk ? 'pass' : 'fail',
            'Need ' + stairReqWidth + ' mm total (' + stairPersons + ' persons × ' + factors.stair + ' mm); provided ' + stairTotal + ' mm. ' +
            'Each stair min width ' + (existing ? '915 mm (existing stairs, Table 3)' : (cum < 50 ? '915 mm (<50 persons served)' : '1,120 mm (Table 4)')) + '.',
            '10.2.5.4 B.2, Table 4; 10.2.5.2 C');
        }
      }

      /* -- doors -- */
      var levelFactor = factors.level;
      if (fl.hasFixedSeats && levelFactor < 5.6) levelFactor = 5.6; // Table 9 theater-type seating
      var doorPersons = fl.load;
      var doorNote = '';
      if (isGround) {
        var disch = capAbove + capBelow;
        doorPersons = fl.load + disch;
        if (disch > 0) doorNote = 'Ground-floor exits must also carry stair discharge: ' + fl.load + ' own + ' + disch + ' from stairs = ' + doorPersons + ' persons (10.2.5.2 D.2).';
      }
      var doorReq = Math.ceil(doorPersons * levelFactor);
      var doorTotal = sum(fl.doors);
      var minDoor = 710;
      var doorItems = fl.doors.map(function (w, k) {
        var share = doorTotal ? doorPersons * w / doorTotal : 0;
        var cap = Math.floor(w / levelFactor);
        var ok = w >= minDoor && share <= cap + 1e-9;
        return { n: k + 1, width: w, minWidth: minDoor, capacity: cap, assigned: Math.ceil(share - 1e-9), status: ok ? 'pass' : 'fail' };
      });
      r.doors = { factor: levelFactor, persons: doorPersons, requiredWidth: doorReq, providedWidth: doorTotal, items: doorItems, note: doorNote };
      if (fl.load > 0) {
        if (!fl.doors.length) {
          add('doors', 'Exit doors – width & capacity', isGround ? 'fail' : 'info',
            'No door entered. Doors must carry ' + doorPersons + ' persons = ' + doorReq + ' mm total clear width at ' + levelFactor + ' mm/person.', '10.2.5.3 E; 10.2.5.2 C');
        } else {
          var dOk = doorItems.every(function (d) { return d.status === 'pass'; }) && doorTotal >= doorReq;
          add('doors', 'Exit doors – width & capacity', dOk ? 'pass' : 'fail',
            'Need ' + doorReq + ' mm total (' + doorPersons + ' persons × ' + levelFactor + ' mm); provided ' + doorTotal + ' mm. Each door ≥710 mm clear (measured at 90° open).' +
            (doorNote ? ' ' + doorNote : ''), '10.2.5.3 D–E; 10.2.5.2 C');
        }
      }

      /* -- assembly main exit rule -- */
      if (input.occupancy === 'assembly' && fl.load > 0) {
        var mainP = Math.ceil(fl.load / 2), othP = Math.ceil(fl.load * 2 / 3);
        add('mainexit', 'Main exit & other exits (assembly)', 'info',
          'Main exit must accommodate ½ of the load: ' + mainP + ' persons (≥ ' + Math.ceil(mainP * factors.level) + ' mm). Other exits together must accommodate ⅔ of the load: ' + othP + ' persons (≥ ' + Math.ceil(othP * factors.level) + ' mm).', '10.2.8.2 C');
      }

      /* -- travel distance -- */
      var tLimit = null, tRef = '', tNote = '';
      if (occ.travel) {
        if (occ.travel.onlyHighHazard) {
          if (hazard === 'high') { tLimit = spr ? occ.travel.sprHigh : occ.travel.plainHigh; tRef = occ.travel.ref; }
          else tNote = 'No specific travel-distance limit is stated for non-high-hazard storage in Division 18; coordinate with the C/MFM.';
        } else { tLimit = spr ? occ.travel.spr : occ.travel.plain; tRef = occ.travel.ref; }
        if (input.occupancy === 'mercantile' && hazard === 'high') { tLimit = 23; tRef = '10.2.15.1 B (high-hazard mercantile)'; }
        if (occ.travel.extra) tNote = occ.travel.extra;
        if (occ.travel.verify) tNote = occ.travel.verify;
      }
      r.travel = { limit: tLimit, measured: fl.travelM, note: tNote };
      if (tLimit !== null) {
        var ts = fl.travelM === null ? 'info' : (fl.travelM <= tLimit ? 'pass' : 'fail');
        add('travel', 'Maximum travel distance to nearest exit', ts,
          'Limit ' + tLimit + ' m (' + (spr ? 'sprinklered' : 'non-sprinklered') + ')' + (fl.travelM !== null ? ' · Measured ' + fl.travelM + ' m' : ' · enter measured distance to verify') + (tNote ? '. ' + tNote : ''), tRef);
      } else if (tNote) add('travel', 'Maximum travel distance to nearest exit', 'info', tNote, occ.travel && occ.travel.ref);

      /* -- remoteness -- */
      if (req.n >= 2 && fl.diagonalM !== null) {
        var frac = spr ? 3 : 2;
        var need = r1(fl.diagonalM / frac);
        var rs = fl.exitSepM === null ? 'info' : (fl.exitSepM >= need ? 'pass' : 'fail');
        add('remote', 'Exit remoteness (separation)', rs,
          'Two exits must be ≥ ' + need + ' m apart (1/' + frac + ' of the ' + fl.diagonalM + ' m overall diagonal' + (spr ? ', sprinklered' : '') + ')' +
          (fl.exitSepM !== null ? ' · Measured ' + fl.exitSepM + ' m' : ' · enter measured separation to verify'), '10.2.5.2 H.4.b–c');
      }

      /* -- corridor / dead end -- */
      var cMin = occ.corridor ? occ.corridor.mm : 915;
      if (fl.corridorMm !== null) {
        add('corridor', 'Corridor clear width', fl.corridorMm >= cMin ? 'pass' : 'fail',
          'Minimum ' + cMin + ' mm' + (occ.corridor && occ.corridor.note ? ' (' + occ.corridor.note + ')' : '') + ' · Measured ' + fl.corridorMm + ' mm', occ.corridor ? occ.corridor.ref : '10.2.5.2 F');
      } else {
        add('corridor', 'Corridor clear width', 'info', 'Minimum ' + cMin + ' mm' + (occ.corridor && occ.corridor.note ? ' (' + occ.corridor.note + ')' : '') + ' · enter measured width to verify', occ.corridor ? occ.corridor.ref : '10.2.5.2 F');
      }
      var dLimit = occ.deadEnd ? (spr ? occ.deadEnd.spr : occ.deadEnd.plain) : 6;
      if (fl.deadEndM !== null) {
        add('deadend', 'Dead-end corridor length', fl.deadEndM <= dLimit ? 'pass' : 'fail', 'Limit ' + dLimit + ' m · Measured ' + fl.deadEndM + ' m', occ.deadEnd ? occ.deadEnd.ref : '10.2.5.2 I');
      }
      if (occ.commonPath) {
        add('common', 'Common path of travel', 'info', 'Limit ' + (spr ? occ.commonPath.spr : occ.commonPath.plain) + ' m before two exit directions are available.', occ.commonPath.ref);
      }
      if (occ.roomRule) add('roomrule', 'Rooms needing two doorways', 'info', occ.roomRule, occ.sec);

      addExtinguishers(fl, r, add);
      return r;
    });

    function addExtinguishers(fl, r, add) {
      var a = EXT_A[fl.hazard] || EXT_A.low;
      var area = fl.area;
      var nA = area > 0 ? Math.max(1, Math.ceil(area / a.area)) : 0;
      var nB = 0, b = null;
      if (fl.classB) { b = EXT_B[fl.hazard] || EXT_B.low; nB = area > 0 ? Math.max(1, Math.ceil(area / b.area)) : 0; }
      var n = Math.max(nA, nB);
      var rating = a.rating + (b ? ':' + b.rating : '') + (fl.classC ? ':C' : '');
      var d = Math.min(a.travel, b ? b.travel : 99);
      r.extinguishers = { hazard: fl.hazard, count: n, rating: rating, maxTravel: d, maxAreaA: a.area, installed: fl.extInstalled, classD: fl.classD };
      var detail = n + ' extinguisher(s) rated ' + rating + ', each covering ≤' + a.area + ' m² with ≤' + d + ' m travel to reach one (' + fl.hazard + ' hazard).';
      if (a.rating !== '2-A') detail += ' Two 2-A units installed adjacent to each other may replace one ' + a.rating + '.';
      if (fl.classC) detail += ' Class C rating needed where energized electrical equipment is present.';
      if (fl.classD) detail += ' Class D agent required within 15 m of combustible-metal hazards.';
      var st = 'info';
      if (fl.extInstalled !== null) st = fl.extInstalled >= n ? 'pass' : 'fail';
      if (fl.extInstalled !== null) detail += ' Installed: ' + fl.extInstalled + '.';
      add('ext', 'Portable fire extinguishers', st, detail, '10.2.6.9 G.2, Tables 7–8');
    }

    /* ---- 4. building-level classification ---- */
    var mercClass = null;
    if (input.occupancy === 'mercantile') {
      var gross = salesArea;
      if (gross >= 2788 || salesFloors > 3) mercClass = 'A';
      else if (gross > 279 || salesFloors > 1) mercClass = 'B';
      else mercClass = 'C';
    }
    var enclosureHr = numFloorsAll >= 4 ? 2 : 1;

    /* ---- 5. fire-protection systems ---- */
    var systems = [];
    function sys(id, label, level, detail, ref) { systems.push({ id: id, label: label, level: level, detail: detail, ref: ref }); }
    var maxFloorArea = floors.reduce(function (m, f) { return Math.max(m, f.area); }, 0);
    var units = num(input.units);
    var occKey = input.occupancy;

    /* sprinklers */
    var sprReq = false, sprWhy = [];
    if (highRise) { sprReq = true; sprWhy.push('high-rise building (≥15 m) – 10.2.20.4'); }
    if (occKey === 'business' && heightM !== null && heightM >= 15) { sprReq = true; sprWhy.push('business building ≥15 m – 10.2.16.3 C'); }
    if (occKey === 'assembly') {
      var nightLoad = sum(floors.map(function (f) { return f.nightlifeLoad; }));
      if (nightLoad >= 150) { sprReq = true; sprWhy.push('bar/dance hall/disco/festival seating with load ≥150 – 10.2.8.8 E.1'); }
      if (totalLoad > 300) { sprReq = true; sprWhy.push('assembly load >300: storey of assembly and all storeys below – 10.2.8.8 E.2'); }
    }
    if (occKey === 'mercantile') {
      var bigFloor = floors.some(function (f) { return f.area >= 232; });
      if (storeys >= 3 && bigFloor) { sprReq = true; sprWhy.push('≥3 storeys with a floor ≥232 m² – 10.2.15.3 D.1'); }
      if (totalArea > 1115) { sprReq = true; sprWhy.push('gross area >1,115 m² – 10.2.15.3 D.2'); }
      var bsmt = floors.some(function (f) { return f.level < 0 && f.area > 232; });
      if (bsmt) { sprReq = true; sprWhy.push('floor below street >232 m² used for sale/storage of combustibles – 10.2.15.3 D.3'); }
    }
    if (occKey === 'hotel' && storeys >= 4) { sprReq = true; sprWhy.push('hotel/dormitory of 4 or more storeys – 10.2.14.3 (NFPA 13R up to 4 storeys; NFPA 13 for 5+)'); }
    if (occKey === 'apartment' && storeys >= 4) { sprReq = true; sprWhy.push('apartment building of 4 or more storeys – 10.2.14.4 B.5 (NFPA 13R/13)'); }
    if (occKey === 'boardcare') { sprReq = true; sprWhy.push('all large board & care buildings – 10.2.12.3'); }
    if (occKey === 'healthcare') { sprReq = true; sprWhy.push('hospitals and nursing homes – 10.2.11.3 F.3'); }
    if (occKey === 'educational') {
      if (floors.some(function (f) { return f.level < 0 && f.area > 0; })) { sprReq = true; sprWhy.push('classrooms/laboratories below the level of exit discharge – 10.2.9.5 E.1'); }
      if (highRise) sprWhy.push('educational high-rise must be completely sprinklered – 10.2.9.5 E.2');
    }
    if (occKey === 'daycare' || occKey === 'detention' || occKey === 'dwelling' || occKey === 'industrial' || occKey === 'storage') {
      if (!sprReq) sprWhy.push('no general sprinkler trigger found for the data entered – confirm detailed provisions of ' + occ.sec);
    }
    sys('sprinkler', 'Automatic sprinkler system (NFPA 13 / 13R)', sprReq ? 'required' : 'check',
      sprWhy.length ? sprWhy.join('; ') : 'No sprinkler trigger met by the data entered.', '10.2.6.7');
    if (input.sprinklered && !sprReq) notes.push('Sprinklers are not required by the data entered, but have been credited (longer travel distances, remoteness ⅓, etc.) because you marked the building as fully sprinklered.');

    /* standpipe */
    var spWhy = [];
    if (occKey === 'assembly' && totalLoad > 1000) spWhy.push('assembly occupant load >1,000');
    if (['educational', 'healthcare', 'detention', 'business', 'mercantile', 'industrial', 'hotel', 'apartment'].indexOf(occKey) >= 0 && storeys >= 4) spWhy.push(storeys + ' storeys (≥4 storeys)');
    if ((occKey === 'business' || occKey === 'mercantile' || (occKey === 'storage' && hazard === 'high')) && maxFloorArea > 1860) spWhy.push('floor area >1,860 m² per floor');
    if (highRise) spWhy.push('high-rise: 38 mm hose with spray nozzle on each floor connected to wet standpipe, 30-min supply – 10.2.20.6');
    sys('standpipe', 'Wet standpipe & hose system (NFPA 14)', spWhy.length ? 'required' : 'check',
      spWhy.length ? spWhy.join('; ') + ' — from cellar/basement to topmost storey.' : 'No standpipe trigger met by the data entered.', '10.2.6.8');

    /* alarm */
    var al = { level: 'required', detail: '', ref: '10.2.6.6' };
    if (occKey === 'assembly') { al.detail = totalLoad > 300 ? 'Automatic detection required (occupants >300), with manual initiation.' : 'Fire alarm with manual initiation.'; al.ref = '10.2.8.8 D'; }
    else if (occKey === 'educational') { al.detail = 'Manually operated fire alarm in every educational building; sprinkler operation must actuate the school alarm.'; al.ref = '10.2.9.5 D'; }
    else if (occKey === 'business') {
      var multi = storeys >= 2, load50 = floors.some(function (f) { return f.level !== 0 && f.load >= 50; }), load300 = totalLoad >= 300;
      al.detail = (multi || load50 || load300) ? 'Fire alarm system required (' + [multi ? '2+ storeys' : '', load50 ? '≥50 occupants above/below discharge' : '', load300 ? '≥300 total occupants' : ''].filter(Boolean).join(', ') + '); general alarm / voice notification.' : 'Manual fire alarm system.';
      al.ref = '10.2.16.3 D';
    }
    else if (occKey === 'mercantile') { al.detail = mercClass === 'C' ? 'Manual fire alarm (Class C store).' : 'Automatic fire alarm system – Class ' + mercClass + ' store.'; al.ref = '10.2.15.3 C'; }
    else if (occKey === 'hotel') { al.detail = 'Automatic detection & alarm for 15 or more guests; manual alarm + single-station smoke detectors for fewer than 15.'; al.ref = '10.2.14.3 B.4'; }
    else if (occKey === 'apartment') { al.detail = (storeys >= 4 || (units !== null && units > 12)) ? 'Automatic fire detection & alarm (4+ storeys or more than 12 units).' : 'Manual fire alarm + single/multi-station smoke detectors in each dwelling unit.'; al.ref = '10.2.14.4 B.4'; }
    else if (occKey === 'industrial') { al.detail = totalLoad < 25 ? 'Manual fire alarm (<25 occupants).' : 'Automatic fire detection & alarm; at least one manual box.'; al.ref = '10.2.17.3 C'; }
    else if (occKey === 'storage') { al.detail = (hazard !== 'high' && maxFloorArea <= 2000) ? 'Manual fire alarm (ordinary/low hazard ≤2,000 m²).' : 'Automatic fire detection & alarm; at least one manual box.'; al.ref = '10.2.18.2 B'; }
    else if (occKey === 'healthcare') { al.detail = 'Electrically supervised automatic fire alarm system plus automatic heat/smoke detection as listed.'; al.ref = '10.2.11.3 F'; }
    else if (occKey === 'boardcare') { al.detail = 'Automatic detection & alarm; smoke alarms in every sleeping room and corridors.'; al.ref = '10.2.12.3'; }
    else if (occKey === 'detention') { al.detail = 'Fire alarm system required; initiation by manual, detection and sprinkler water-flow.'; al.ref = '10.2.13.3 C'; }
    else if (occKey === 'dwelling') { al.detail = 'Single-station smoke or heat detector in each living unit / sleeping room (lodging houses also need a manual alarm).'; al.ref = '10.2.14.6 E; 10.2.14.5 C'; }
    else { al.detail = 'Fire alarm per Division ' + occ.sec + '.'; }
    al.detail += ' Manual box within 30 m horizontal travel on each floor and near each exit (10.2.6.6 B.3–B.4).';
    sys('alarm', 'Fire detection & alarm system (NFPA 72)', al.level, al.detail, al.ref);

    /* fire department notification */
    var notif = highRise || occKey === 'healthcare' || (['educational', 'hotel', 'apartment'].indexOf(occKey) >= 0 && storeys >= 4) || hazard === 'high';
    sys('notify', 'Automatic fire-department notification', notif ? 'required' : 'check',
      notif ? 'Mandatory for high-rise, hospitals, educational/hotel/apartment of 4+ storeys and highly hazardous occupancies.' : 'Not triggered by the data entered (also mandatory for mall buildings).', '10.2.6.6 E.3');

    /* high-rise */
    if (highRise) {
      sys('highrise', 'High-rise provisions (Division 20)', 'required',
        'Building height ' + heightM + ' m (≥15 m): all interior stairwells enclosed and pressurized; supervised sprinklers throughout; wet standpipe; automatic fire-dept notification' + (numFloorsAll >= 10 ? '; Fire Command Center (≥10 floors, ≥10 m², 2-hr rated, direct exterior access)' : '') + '.',
        '10.2.20.2–20.6');
    } else if (numFloorsAll >= 10) {
      sys('fcc', 'Fire Command Center', 'required', 'Buildings with ten (10) or more floors need a Fire Command Center.', '10.2.20.2');
    }

    /* stair enclosure & re-entry */
    sys('enclosure', 'Exit enclosure fire-resistance rating', 'required',
      (enclosureHr === 2 ? '2-hour rating (exit connects 4 or more storeys), noncombustible, with self-closing fire doors.' : '1-hour rating (exit connects 3 storeys or fewer), with self-closing fire doors.') + ' No enclosed usable space under stairs; door swing in direction of egress.', '10.2.5.2 B');
    if (numFloorsAll >= 4) sys('reentry', 'Stair re-entry', 'required', 'Buildings of 4+ storeys: re-entry mechanism at least every four (4) floors; otherwise post “NO RE-ENTRY – proceed to ___ floor” signs.', '10.2.5.3 C.4–C.5');
    sys('lighting', 'Emergency lighting & exit signs', 'required', 'Means of egress must be illuminated, with emergency lighting and marked exit signs (internally/externally illuminated).', '10.2.5.11–5.12');
    sys('ext', 'Portable fire extinguishers', 'required', 'Required in every building even when sprinklers/standpipes are installed – see per-floor counts.', '10.2.6.9 B');
    sys('plan', 'Emergency evacuation plan', 'required', 'Posted evacuation floor plans and an emergency evacuation plan per the Code.', '10.2.5.13');

    /* ---- 6. general notes ---- */
    notes.push('Occupant loads are rounded up to the next whole person. Loads are minimums; the C/MFM may set a higher maximum probable population (10.2.5.2 D.1).');
    notes.push('Capacity assumes the clear width at the narrowest point, measured with doors open 90° (10.2.5.2 E, 10.2.5.3 D). Per-door / per-stair loads are the floor load pro-rated by clear width (10.2.5.4 B.2.c).');
    notes.push('Stair capacity per floor is the largest floor load served and never decreases in the direction of travel; ground-floor exits also carry stair discharge (10.2.5.2 D.2).');
    if (hazard === 'high') notes.push('High-hazard capacity factors (18.0 mm stairs / 10.0 mm level) applied – Table 1.');
    if (input.occupancy === 'mercantile') notes.push('Mercantile store classified as Class ' + mercClass + ' from ' + salesFloors + ' sales floor(s) totalling ' + r1(salesArea) + ' m² (10.2.15.1 A).');
    if (occ.note) notes.push(occ.note);
    if (occ.travel && occ.travel.verify) notes.push(occ.travel.verify);
    if (floors.some(function (f) { return f.hasFixedSeats; })) notes.push('Fixed-seat areas: door/passageway width uses 5.6 mm per seat; stair width 7.6 mm per seat assumes risers ≤178 mm and handrails within 760 mm (multiply for steeper risers or ×1.25 without handrails) – Table 9, 10.2.8.2 A.');
    notes.push('This tool supports, and does not replace, the judgment of the Chief/Municipal Fire Marshal (C/MFM) who determines occupancy classification, hazard and final requirements.');

    /* ---- 7. summary ---- */
    var pass = 0, fail = 0, warn = 0, info = 0;
    results.forEach(function (r) {
      r.checks.forEach(function (c) { if (c.status === 'pass') pass++; else if (c.status === 'fail') fail++; else if (c.status === 'warn') warn++; else info++; });
    });

    return {
      code: CODE_NAME,
      occupancy: { key: input.occupancy, label: occ.label, section: occ.sec },
      factors: factors,
      building: {
        storeys: storeys, basements: floors.filter(function (f) { return f.level < 0; }).length, floorsTotal: numFloorsAll,
        totalArea: r1(totalArea), totalLoad: totalLoad, maxFloorLoad: maxFloorLoad, heightM: heightM, highRise: highRise,
        mercClass: mercClass, enclosureHr: enclosureHr, sprinklered: spr, hazard: hazard, existing: existing
      },
      floors: results,
      systems: systems,
      notes: notes,
      issues: issues,
      summary: { pass: pass, fail: fail, warn: warn, info: info }
    };
  }

  return { OCCUPANCIES: OCCUPANCIES, EXT_A: EXT_A, EXT_B: EXT_B, compute: compute, CODE_NAME: CODE_NAME };
});
