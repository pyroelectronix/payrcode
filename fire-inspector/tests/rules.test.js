// Run with: node tests/rules.test.js
const FC = require('../assets/js/rules.js');
let failures = 0, count = 0;
function eq(name, got, want) {
  count++;
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) { failures++; console.log('FAIL', name, '\n  got ', JSON.stringify(got), '\n  want', JSON.stringify(want)); }
  else console.log('ok  ', name);
}
const A = (use, area, extra) => Object.assign({ use, area }, extra || {});

// 1. Business, 3 storeys x 1,000 m2: 1000/9.3 = 107.5 -> 108 per floor
let r = FC.compute({
  occupancy: 'business', hazard: 'low', sprinklered: false, heightM: 10,
  floors: [
    { label: 'GF', level: 0, areas: [A('gen', 1000)], doors: [1200, 1200], stairs: [] },
    { label: '2F', level: 1, areas: [A('gen', 1000)], doors: [900, 900], stairs: [1120, 1120] },
    { label: '3F', level: 2, areas: [A('gen', 1000)], doors: [900, 900], stairs: [1120, 1120], travelM: 50 }
  ]
});
eq('business load/floor', r.floors.map(f => f.load), [108, 108, 108]);
eq('business total load', r.building.totalLoad, 324);
eq('business exits req', r.floors.map(f => f.exits.required), [2, 2, 2]);
eq('2F stair required width (108 x 7.6 = 820.8 -> 821)', r.floors[1].stairs.requiredWidth, 821);
// ground door persons = 108 own + 108 from stairs above
eq('GF door persons', r.floors[0].doors.persons, 216);
eq('GF door required width 216 x 5.0', r.floors[0].doors.requiredWidth, 1080);
eq('travel 50 m > 46 m fails (not sprinklered)', r.floors[2].checks.find(c => c.id === 'travel').status, 'fail');
eq('alarm required (2+ storeys)', /required/.test(r.systems.find(s => s.id === 'alarm').detail), true);
eq('enclosure 1-hr for 3 floors', r.building.enclosureHr, 1);

// 2. Assembly 500 m2 concentrated: ceil(500/0.65)=770 -> 3 exits
r = FC.compute({ occupancy: 'assembly', hazard: 'low', sprinklered: false,
  floors: [{ label: 'GF', level: 0, areas: [A('conc', 500)], doors: [1500, 1500] }] });
eq('assembly load', r.floors[0].load, 770);
eq('assembly exits required (500<load<=1000)', r.floors[0].exits.required, 3);
eq('assembly exits fail with 2 doors', r.floors[0].checks.find(c => c.id === 'exits').status, 'fail');
eq('assembly sprinkler required (>300)', r.systems.find(s => s.id === 'sprinkler').level, 'required');

// 3. Over 1000 -> 4 exits
r = FC.compute({ occupancy: 'assembly', hazard: 'low', floors: [{ level: 0, areas: [A('conc', 800)], doors: [1000] }] });
eq('load>1000 -> 4 exits', r.floors[0].exits.required, 4);

// 4. Fixed seats
r = FC.compute({ occupancy: 'assembly', hazard: 'low', floors: [{ level: 0, areas: [{ use: 'fixed', seats: 400, area: 300 }], doors: [2200, 2200] }] });
eq('fixed seats load = seats', r.floors[0].load, 400);
eq('theater door factor 5.6', r.floors[0].doors.factor, 5.6);

// 5. Mercantile class C single storey 250 m2 -> 90
r = FC.compute({ occupancy: 'mercantile', hazard: 'moderate', floors: [{ level: 0, areas: [A('street', 250)], doors: [1000] }] });
eq('mercantile load', r.floors[0].load, 90);
eq('mercantile class C', r.building.mercClass, 'C');
eq('single exit -> warn not fail', r.floors[0].checks.find(c => c.id === 'exits').status, 'warn');

// 6. Mercantile Class A (>=2788 m2) sprinkler required (>1115 m2)
r = FC.compute({ occupancy: 'mercantile', hazard: 'moderate', floors: [{ level: 0, areas: [A('street', 3000)], doors: [1000, 1000] }] });
eq('mercantile class A', r.building.mercClass, 'A');
eq('mercantile sprinklers required', r.systems.find(s => s.id === 'sprinkler').level, 'required');

// 7. Hazard-based capacity factors
eq('high hazard factors', FC.compute({ occupancy: 'storage', hazard: 'high', floors: [{ level: 0, areas: [{ use: 'st', area: 100, manual: 5 }], doors: [1000, 1000] }] }).factors.stair, 18);
r = FC.compute({ occupancy: 'healthcare', hazard: 'moderate', sprinklered: false, floors: [{ level: 0, areas: [A('sleep', 111)], doors: [2000] }] });
eq('healthcare non-sprinklered factors', [r.factors.stair, r.factors.level], [15, 13]);
eq('healthcare load 111/11.1', r.floors[0].load, 10);

// 8. Extinguishers: 1000 m2 moderate -> 3-A, 100 m2 each -> 10
r = FC.compute({ occupancy: 'business', hazard: 'moderate', floors: [{ level: 0, areas: [A('gen', 1000)], doors: [1000, 1000] }] });
eq('extinguisher count moderate', r.floors[0].extinguishers.count, 10);
eq('extinguisher rating', r.floors[0].extinguishers.rating, '3-A');
r = FC.compute({ occupancy: 'business', hazard: 'low', floors: [{ level: 0, areas: [A('gen', 150)], classB: true, classC: true, doors: [1000, 1000] }] });
eq('extinguisher combo', r.floors[0].extinguishers.rating, '2-A:5-B:C');
eq('min one extinguisher', r.floors[0].extinguishers.count, 1);

// 9. Storage requires manual load
r = FC.compute({ occupancy: 'storage', hazard: 'low', floors: [{ level: 0, areas: [{ use: 'st', area: 500, manual: 6 }], doors: [1000] }] });
eq('storage load = manual', r.floors[0].load, 6);
eq('storage single exit allowed', r.floors[0].exits.required, 1);

// 10. High-rise & FCC
const fl = []; for (let i = 0; i < 12; i++) fl.push({ label: i + 'F', level: i, areas: [A('gen', 800)], doors: [1200, 1200], stairs: [1120, 1120] });
r = FC.compute({ occupancy: 'business', hazard: 'low', heightM: 40, floors: fl });
eq('high-rise detected', r.building.highRise, true);
eq('enclosure 2 hr', r.building.enclosureHr, 2);
eq('FCC mentioned', /Fire Command Center/.test(r.systems.find(s => s.id === 'highrise').detail), true);

// 11. Remoteness
r = FC.compute({ occupancy: 'business', sprinklered: false, floors: [{ level: 0, areas: [A('gen', 500)], doors: [1000, 1000], diagonalM: 40, exitSepM: 15 }] });
eq('remoteness need 20 m -> fail at 15', r.floors[0].checks.find(c => c.id === 'remote').status, 'fail');
r = FC.compute({ occupancy: 'business', sprinklered: true, floors: [{ level: 0, areas: [A('gen', 500)], doors: [1000, 1000], diagonalM: 30, exitSepM: 10 }] });
eq('remoteness sprinklered 1/3 -> pass at 10', r.floors[0].checks.find(c => c.id === 'remote').status, 'pass');

// 12. Door too narrow
r = FC.compute({ occupancy: 'business', floors: [{ level: 0, areas: [A('gen', 100)], doors: [700, 900] }] });
eq('door <710 fails', r.floors[0].doors.items[0].status, 'fail');

// 13. Basement + ground: GF doors carry basement stair discharge
r = FC.compute({ occupancy: 'business', floors: [
  { level: -1, areas: [A('gen', 930)], doors: [], stairs: [1120, 1120] },
  { level: 0, areas: [A('gen', 930)], doors: [1200, 1200] } ] });
eq('basement load 100', r.floors[0].load, 100);
eq('GF doors persons 100+100', r.floors[1].doors.persons, 200);

console.log('\n' + (count - failures) + '/' + count + ' passed');
process.exit(failures ? 1 : 0);
