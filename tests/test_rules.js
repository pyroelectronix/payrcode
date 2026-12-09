// Run with:  node tests/test_rules.js
const assert = require('assert');
const R = require('../public/assets/rules.js');
let n = 0;
function t(name, fn) { try { fn(); n++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + e.message); process.exitCode = 1; } }

const floor = (o) => Object.assign({ label: 'F', level: 0, area: 0, use: '', manual: '', doors: '', stairs: '', corridor: '', travel: '', extinguishers: '', compartments: 1 }, o);

t('occupant load factors (rounded up)', () => {
  assert.strictEqual(R.occupantLoad({ area: 930 }, R.useByKey('bus')).load, 100);
  assert.strictEqual(R.occupantLoad({ area: 200 }, R.useByKey('asm_conc')).load, 308);   // 307.69
  assert.strictEqual(R.occupantLoad({ area: 600 }, R.useByKey('edu_class')).load, 316);  // 315.79
  assert.strictEqual(R.occupantLoad({ area: 1000 }, R.useByKey('mer_street')).load, 358); // 357.14
  assert.strictEqual(R.occupantLoad({ area: 1000 }, R.useByKey('hotel')).load, 54);      // 53.76
  assert.strictEqual(R.occupantLoad({ area: 100, manual: 40 }, R.useByKey('bus')).load, 40); // max probable raises
  assert.strictEqual(R.occupantLoad({ area: 100, manual: 500 }, R.useByKey('asm_fixed')).load, 500);
});

t('exit count thresholds 2 / 3 / 4', () => {
  assert.strictEqual(R.exitsRequiredForLoad(1), 2);
  assert.strictEqual(R.exitsRequiredForLoad(500), 2);
  assert.strictEqual(R.exitsRequiredForLoad(501), 3);
  assert.strictEqual(R.exitsRequiredForLoad(1000), 3);
  assert.strictEqual(R.exitsRequiredForLoad(1001), 4);
});

t('capacity factors Table 1', () => {
  assert.deepStrictEqual([R.capacityFactors('business', false, 'low').stair, R.capacityFactors('business', false, 'low').level], [7.6, 5.0]);
  assert.deepStrictEqual([R.capacityFactors('healthcare', false, 'low').stair, R.capacityFactors('healthcare', false, 'low').level], [15.0, 13.0]);
  assert.deepStrictEqual([R.capacityFactors('healthcare', true, 'low').stair, R.capacityFactors('healthcare', true, 'low').level], [7.6, 5.0]);
  assert.deepStrictEqual([R.capacityFactors('boardcare', true, 'low').stair, R.capacityFactors('boardcare', true, 'low').level], [10.0, 5.0]);
  assert.deepStrictEqual([R.capacityFactors('storage', true, 'high').stair, R.capacityFactors('storage', true, 'high').level], [18.0, 10.0]);
});

t('single-storey office: load, doors, extinguishers', () => {
  const r = R.calculate({ occupancy: 'business', sprinklered: false, hazard: 'low', heightM: 4, floors: [floor({ area: 930, use: 'bus', doors: '900, 900', extinguishers: 4, travel: 40 })] });
  const f = r.floors[0];
  assert.strictEqual(f.load, 100);
  assert.strictEqual(f.requiredExits, 2);
  assert.strictEqual(f.requiredDoorWidth, 500);
  assert.strictEqual(f.doorCapacity, 360);
  assert.strictEqual(f.ext.needA, 5); // 930/200 = 4.65 -> 5
  assert.strictEqual(r.floors[0].checks.find(c => c.id === 'ext').status, 'fail'); // 4 < 5
  assert.strictEqual(f.checks.find(c => c.id === 'travel').status, 'pass'); // 40 <= 46
  assert.strictEqual(f.checks.find(c => c.id === 'doorCap').status, 'pass');
});

t('sprinklered travel distance for business is 61 m', () => {
  const r = R.calculate({ occupancy: 'business', sprinklered: true, hazard: 'low', floors: [floor({ area: 500, use: 'bus', doors: '900 900', travel: 55 })] });
  assert.strictEqual(r.floors[0].maxTravel, 61);
  assert.strictEqual(r.floors[0].checks.find(c => c.id === 'travel').status, 'pass');
});

t('assembly hall: 0.65 m2, main exit half the load', () => {
  const r = R.calculate({ occupancy: 'assembly', floors: [floor({ area: 200, use: 'asm_conc', doors: '1200 1200 1200 1200' })] });
  const f = r.floors[0];
  assert.strictEqual(f.load, 308);
  assert.strictEqual(f.requiredDoorWidth, 1540);
  assert.strictEqual(f.assembly.mainExitWidth, 770);
  assert.strictEqual(f.assembly.otherExitsWidth, 1027);
});

t('assembly over 300 persons triggers sprinkler requirement', () => {
  const r = R.calculate({ occupancy: 'assembly', floors: [floor({ area: 200, use: 'asm_conc', doors: '1200 1200' })] });
  assert.ok(r.requirements.some(x => /assembly over 300/.test(x.title)));
});

t('3-storey school: stairs sized on upstream max, cumulative load for min width', () => {
  const floors = [
    floor({ label: 'G', level: 0, area: 600, use: 'edu_class', doors: '1800 1800 1800 1800' }),
    floor({ label: '2F', level: 1, area: 600, use: 'edu_class', stairs: '1500 1500', doors: '1000 1000' }),
    floor({ label: '3F', level: 2, area: 600, use: 'edu_class', stairs: '1500 1500', doors: '1000 1000' })
  ];
  const r = R.calculate({ occupancy: 'educational', sprinklered: false, floors });
  const byLabel = Object.fromEntries(r.floors.map(f => [f.label, f]));
  assert.strictEqual(byLabel['3F'].load, 316);
  assert.strictEqual(byLabel['3F'].requiredStairWidth, Math.ceil(316 * 7.6)); // 2402
  assert.strictEqual(byLabel['2F'].cumulativeLoad, 632);
  assert.strictEqual(byLabel['2F'].minStairWidth, 1120);
  // ground: own 316 + 316 from above
  assert.strictEqual(byLabel['G'].exitPersons, 632);
  assert.strictEqual(byLabel['G'].requiredDoorWidth, 3160);
  assert.strictEqual(byLabel['G'].checks.find(c => c.id === 'doorCap').status, 'pass'); // 7200 >= 3160
  assert.strictEqual(byLabel['3F'].checks.find(c => c.id === 'stairCap').status, 'pass'); // 3000/7.6 = 394 >= 316
  assert.ok(r.requirements.some(x => /Wet standpipe/.test(x.title)) === false); // only 3 storeys
});

t('4-storey school adds standpipe and FD notification; high-rise at 15 m', () => {
  const floors = [0, 1, 2, 3].map(l => floor({ label: 'L' + l, level: l, area: 300, use: 'edu_class', doors: '1000 1000', stairs: l ? '1200 1200' : '' }));
  const r = R.calculate({ occupancy: 'educational', heightM: 16, floors });
  assert.ok(r.requirements.some(x => /Wet standpipe \(4\+/.test(x.title)));
  assert.ok(r.requirements.some(x => /High-rise/.test(x.title)));
  assert.ok(r.requirements.some(x => /fire department notification/i.test(x.title)));
});

t('narrow door and stair are flagged', () => {
  const r = R.calculate({ occupancy: 'business', floors: [
    floor({ level: 0, area: 400, use: 'bus', doors: '700 900' }),
    floor({ level: 1, area: 400, use: 'bus', doors: '900 900', stairs: '850 850' })
  ] });
  const g = r.floors.find(f => f.level === 0), u = r.floors.find(f => f.level === 1);
  assert.strictEqual(g.checks.find(c => c.id === 'doorMin').status, 'fail');
  assert.strictEqual(u.checks.find(c => c.id === 'stairMin').status, 'fail'); // new stair min 915
});

t('existing building keeps 915 mm minimum stair', () => {
  const r = R.calculate({ occupancy: 'business', existing: true, floors: [
    floor({ level: 0, area: 400, use: 'bus', doors: '900 900' }),
    floor({ level: 1, area: 400, use: 'bus', doors: '900 900', stairs: '1000 1000' })
  ] });
  assert.strictEqual(r.floors.find(f => f.level === 1).minStairWidth, 915);
});

t('per-door assigned load is proportional to width', () => {
  const r = R.calculate({ occupancy: 'business', floors: [floor({ area: 930, use: 'bus', doors: '1000 2000' })] });
  const rows = r.floors[0].doorRows;
  assert.strictEqual(rows[0].assigned + rows[1].assigned, 100);
  assert.strictEqual(rows[0].assigned, 33);
  assert.strictEqual(rows[1].assigned, 67);
});

t('1,100 person floor needs 4 exits', () => {
  const r = R.calculate({ occupancy: 'assembly', floors: [floor({ area: 700, use: 'asm_conc', doors: '2000 2000 2000' })] }); // 1077 persons
  assert.strictEqual(r.floors[0].load, 1077);
  assert.strictEqual(r.floors[0].requiredExits, 4);
  assert.strictEqual(r.floors[0].checks.find(c => c.id === 'exits').status, 'fail'); // only 3
  assert.ok(r.requirements.some(x => /Wet standpipes \(assembly/.test(x.title)));
});

t('basement load converges at ground floor', () => {
  const r = R.calculate({ occupancy: 'business', floors: [
    floor({ label: 'B1', level: -1, area: 465, use: 'bus', stairs: '1200 1200', doors: '900 900' }),
    floor({ label: 'G', level: 0, area: 930, use: 'bus', doors: '1000 1000 1000' }),
    floor({ label: '2F', level: 1, area: 930, use: 'bus', stairs: '1200 1200', doors: '900 900' })
  ] });
  const g = r.floors.find(f => f.label === 'G');
  assert.strictEqual(g.exitPersons, 100 + 100 + 50);
});

t('mixed occupancy uses each floor use', () => {
  const r = R.calculate({ occupancy: 'mixed', floors: [
    floor({ level: 0, area: 465, use: 'mer_street', doors: '1000 1000 1000' }),
    floor({ level: 1, area: 465, use: 'bus', doors: '900 900', stairs: '1200 1200' })
  ] });
  assert.ok(r.requirements.some(x => /Mixed occupancies/.test(x.title)));
  assert.strictEqual(r.floors.find(f => f.level === 1).occupancy, 'business');
});

t('blank width fields are TO DO, measured shortfalls are FAIL', () => {
  const c = (r, id) => r.floors[0].checks.find(x => x.id === id).status;
  const blank = R.calculate({ occupancy: 'business', floors: [floor({ level: 0, area: 930, use: 'bus' })] });
  assert.strictEqual(c(blank, 'doorCap'), 'todo');
  assert.strictEqual(c(blank, 'exits'), 'todo');
  const short = R.calculate({ occupancy: 'business', floors: [floor({ level: 0, area: 9300, use: 'bus', doors: '900 900' })] });
  assert.strictEqual(c(short, 'doorCap'), 'fail'); // 1000 persons x 5 mm = 5000 mm needed
});

t('unknown occupancy throws', () => {
  assert.throws(() => R.calculate({ occupancy: 'nope', floors: [] }));
});

console.log('\n' + n + ' tests passed' + (process.exitCode ? ' (with failures)' : ''));
