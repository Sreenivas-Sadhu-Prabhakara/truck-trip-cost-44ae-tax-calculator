"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../assets/truck.js");

// The worked example used on the page and in the README.
function tripRaw(over) {
  return Object.assign({
    dieselPrice: "90", mileage: "4", loadedKm: "800", emptyKm: "200", tripDays: "3",
    tolls: "6000", bata: "500", loading: "1500", otherTrip: "1000",
    tyres: "10", tyreCost: "22000", tyreLife: "80000", maintPerKm: "3",
    emi: "45000", insuranceAnnual: "60000", taxesAnnual: "36000",
    driverSalary: "20000", cleanerSalary: "10000", otherFixed: "4000", monthlyKm: "8000",
    commission: "2", targetMargin: "10", freight: "55000", loadTons: "25"
  }, over || {});
}
function trip(over) {
  const v = T.validateTrip(tripRaw(over));
  assert.deepEqual(v.errors, []);
  return T.computeTrip(v.input);
}
const rs = (r) => T.parseMoney(String(r)); // rupees literal -> paise

test("parsers are exact and reject bad input", () => {
  assert.equal(T.parseMoney("1,23,456.78"), 12345678n);
  assert.equal(T.parseMoney("0.005"), 1n);
  assert.equal(T.parseMoney(""), 0n);
  assert.equal(T.parseMoney("-5"), null);
  assert.equal(T.parseMoney("1e3"), null);
  assert.equal(T.parseKm("812.5"), 812500n);
  assert.equal(T.parsePct("2.25"), 225n);
  assert.equal(T.parseCount("10"), 10n);
  assert.equal(T.parseCount("2.5"), null);
});

test("formatters use Indian grouping without floats", () => {
  assert.equal(T.formatINR(12345678n), "₹1,23,456.78");
  assert.equal(T.formatINR(-150n), "-₹1.50");
  assert.equal(T.formatINR(100000000n), "₹10,00,000.00");
  assert.equal(T.formatKm(1000500n), "1,000.5 km");
  assert.equal(T.formatPct(868n), "8.68%");
  assert.equal(T.formatPct(-50n), "-0.5%");
});

test("worked example: every cost line", () => {
  const r = trip();
  assert.equal(r.totalM, 1000000n);
  assert.equal(r.decilitres, 2500n);            // 250.0 L
  assert.equal(r.diesel, rs(22500));
  assert.equal(r.tyre, rs(2750));               // 10 × 22,000 over 80,000 km, × 1,000 km
  assert.equal(r.maint, rs(3000));
  assert.equal(r.running, rs(28250));
  assert.equal(r.bata, rs(1500));
  assert.equal(r.direct, rs(10000));
  assert.equal(r.fixedMonthly, rs(87000));      // 45k + 20k + 10k + 4k + 60k/12 + 36k/12
  assert.equal(r.fixedPerKm, rs("10.88"));      // 10.875 rounds half up
  assert.equal(r.fixedShare, rs(10875));
  assert.equal(r.tripCost, rs(49125));
  assert.equal(r.costPerKm, rs("49.13"));
  assert.equal(r.runningPerKm, rs("28.25"));
  assert.equal(r.costPerLoadedKm, rs("61.41"));
});

test("worked example: breakeven, target and profit", () => {
  const r = trip();
  assert.equal(r.breakeven, rs("50127.56"));    // 49,125 ÷ 0.98, rounded up
  assert.equal(r.target, rs("55140.31"));       // 49,125 × 1.10 ÷ 0.98, rounded up
  assert.equal(r.breakevenPerTon, rs("2005.11"));
  assert.equal(r.commissionAmt, rs(1100));
  assert.equal(r.profit, rs(4775));
  assert.equal(r.profitMargin, 868n);
  assert.equal(r.freightPerKm, rs(55));
  // Breakeven really breaks even: after commission it covers cost, one paisa less does not.
  const keep = (f) => f - T.divRound(f * 200n, T.BP);
  assert.ok(keep(r.breakeven) >= r.tripCost);
  assert.ok(keep(r.breakeven - 2n) < r.tripCost);
});

test("loss-making freight shows a negative profit", () => {
  const r = trip({ freight: "45000" });
  assert.equal(r.profit, -rs(5025)); // 45,000 − 900 commission − 49,125
  assert.ok(r.profitMargin < 0n);
});

test("no fixed costs, no freight, no load: optional outputs stay empty", () => {
  const r = trip({ emi: "", insuranceAnnual: "", taxesAnnual: "", driverSalary: "", cleanerSalary: "",
    otherFixed: "", monthlyKm: "", freight: "", loadTons: "", emptyKm: "", commission: "" });
  assert.equal(r.fixedShare, 0n);
  assert.equal(r.profit, null);
  assert.equal(r.breakevenPerTon, null);
  assert.equal(r.breakeven, r.tripCost);
});

test("empty run (no loaded km) has no per-loaded-km figure", () => {
  assert.equal(trip({ loadedKm: "" }).costPerLoadedKm, null);
});

test("trip validation catches divide-by-zero inputs", () => {
  const e = (over) => T.validateTrip(tripRaw(over)).errors;
  assert.match(e({ loadedKm: "", emptyKm: "" }).join(), /trip distance/);
  assert.match(e({ mileage: "0" }).join(), /Mileage/);
  assert.match(e({ tyreLife: "" }).join(), /Tyre life/);
  assert.match(e({ monthlyKm: "" }).join(), /per month/);
  assert.match(e({ commission: "100" }).join(), /below 100/);
  assert.match(e({ tolls: "abc" }).join(), /Tolls/);
});

// ---------- Section 44AE ----------
function fleetRaw(vehicles, over) {
  return Object.assign({}, T.RULES_44AE, { peakOwned: "", declared: "", vehicles: vehicles }, over || {});
}
const EXAMPLE_FLEET = [
  { label: "KA01AB1234", gvwKg: "25000", months: "12" },
  { label: "KA01CD5678", gvwKg: "16200", months: "7" },
  { label: "KA01EF9012", gvwKg: "7490", months: "12" }
];
function fleet(vehicles, over) {
  const v = T.validateFleet(fleetRaw(vehicles, over));
  assert.deepEqual(v.errors, []);
  return T.computeFleet(v.input);
}

test("44AE: heavy vehicles per ton per month, others per month", () => {
  const f = fleet(EXAMPLE_FLEET);
  assert.deepEqual(f.rows.map((r) => r.heavy), [true, true, false]);
  assert.equal(f.rows[0].amount, rs(300000));   // 1,000 × 25 t × 12
  assert.equal(f.rows[1].amount, rs(113400));   // 1,000 × 16.2 t × 7
  assert.equal(f.rows[2].amount, rs(90000));    // 7,500 × 12
  assert.equal(f.presumptive, rs(503400));
  assert.equal(f.businessIncome, rs(503400));
  assert.equal(f.eligible, true);
});

test("44AE: exactly 12,000 kg is not a heavy goods vehicle", () => {
  const f = fleet([{ label: "x", gvwKg: "12000", months: "1" }, { label: "y", gvwKg: "12001", months: "1" }]);
  assert.equal(f.rows[0].heavy, false);
  assert.equal(f.rows[0].amount, rs(7500));
  assert.equal(f.rows[1].heavy, true);
  assert.equal(f.rows[1].amount, rs("12001"));
});

test("44AE: more than ten vehicles at any time makes the scheme unavailable", () => {
  const eleven = Array.from({ length: 11 }, (_, i) => ({ label: "T" + i, gvwKg: "7000", months: "12" }));
  assert.equal(fleet(eleven).eligible, false);
  // Bought and sold during the year but never more than ten at once.
  assert.equal(fleet(eleven, { peakOwned: "10" }).eligible, true);
  assert.equal(fleet(EXAMPLE_FLEET, { peakOwned: "11" }).eligible, false);
});

test("44AE: a higher declared income replaces the presumptive figure, a lower one does not", () => {
  const hi = fleet(EXAMPLE_FLEET, { declared: "600000" });
  assert.equal(hi.businessIncome, rs(600000));
  assert.equal(hi.declaredHigher, true);
  const lo = fleet(EXAMPLE_FLEET, { declared: "100000" });
  assert.equal(lo.businessIncome, rs(503400));
  assert.equal(lo.declaredHigher, false);
});

test("44AE: rates are parameters, not constants", () => {
  const f = fleet(EXAMPLE_FLEET, { heavyRatePerTon: "1200", otherRatePerMonth: "8000" });
  assert.equal(f.presumptive, rs(1200 * 25 * 12 + 1200 * 16.2 * 7 + 8000 * 12));
});

test("44AE validation", () => {
  const e = (vehicles, over) => T.validateFleet(fleetRaw(vehicles, over)).errors.join(" | ");
  assert.match(e([]), /at least one/);
  assert.match(e([{ label: "A", gvwKg: "", months: "3" }]), /A: enter gross/);
  assert.match(e([{ label: "", gvwKg: "9000", months: "13" }]), /Vehicle 1: months/);
  assert.match(e([{ label: "B", gvwKg: "9000", months: "0" }]), /B: months/);
  assert.match(e(EXAMPLE_FLEET, { peakOwned: "x" }), /one time/);
});

// ---------- tax ----------
function tax(over) {
  const v = T.validateTax(Object.assign({
    method: "slab", slabs: T.NEW_REGIME_SLABS, flatRate: "30", rebateLimit: "1200000",
    rebateMax: "60000", cess: "4", otherIncome: ""
  }, over || {}));
  assert.deepEqual(v.errors, []);
  return v.input;
}

test("slab parser accepts the default and rejects bad tables", () => {
  const s = T.parseSlabs(T.NEW_REGIME_SLABS).slabs;
  assert.equal(s.length, 7);
  assert.equal(s[6].upto, null);
  assert.equal(s[1].rate, 500n);
  assert.match(T.parseSlabs("400000 : 0\n300000 : 5\nabove : 30").error, /rise/);
  assert.match(T.parseSlabs("400000 : 0").error, /above/);
  assert.match(T.parseSlabs("above : 30\n400000 : 0").error, /last/);
  assert.match(T.parseSlabs("four lakh : 0\nabove : 5").error, /line 1/);
  assert.match(T.parseSlabs("400000 : 120\nabove : 5").error, /0 to 100/);
});

test("slab tax walks each band", () => {
  const s = T.parseSlabs(T.NEW_REGIME_SLABS).slabs;
  assert.equal(T.slabTax(rs(400000), s), 0n);
  assert.equal(T.slabTax(rs(1200000), s), rs(60000));
  assert.equal(T.slabTax(rs(3000000), s), rs(20000 + 40000 + 60000 + 80000 + 100000 + 180000));
});

test("worked example fleet income is fully covered by the rebate", () => {
  const r = T.computeTax(rs(503400), 0n, tax());
  assert.equal(r.beforeRebate, rs(5170));
  assert.equal(r.rebate, rs(5170));
  assert.equal(r.total, 0n);
});

test("with other income the slab tax, cess and ₹10 rounding apply", () => {
  const t = tax({ otherIncome: "800000" });
  const r = T.computeTax(rs(503400), t.otherIncome, t);
  assert.equal(r.income, rs(1303400));
  assert.equal(r.beforeRebate, rs(75510));
  assert.equal(r.relief, 0n);
  assert.equal(r.cess, rs("3020.40"));
  assert.equal(r.total, rs(78530));
  assert.equal(r.on44AE, T.divRound(rs(78530) * rs(503400), rs(1303400)));
});

test("marginal relief just above the rebate limit", () => {
  const r = T.computeTax(rs(1250000), 0n, tax());
  assert.equal(r.beforeRebate, rs(67500));
  assert.equal(r.relief, rs(17500));
  assert.equal(r.tax, rs(50000));
  assert.equal(r.total, rs(52000));
});

test("zero rebate fields switch the rebate off", () => {
  const r = T.computeTax(rs(503400), 0n, tax({ rebateMax: "0" }));
  assert.equal(r.tax, rs(5170));
  assert.equal(r.total, rs(5380)); // 5,170 + 206.80 cess = 5,376.80 -> nearest ₹10
});

test("flat rate (for a firm)", () => {
  const r = T.computeTax(rs(503400), 0n, tax({ method: "flat" }));
  assert.equal(r.tax, rs(151020));
  assert.equal(r.total, rs(157060));
});

test("an HUF pays slab tax with no rebate", () => {
  const r = T.computeTax(rs(1200000), 0n, tax({ method: "huf" }));
  assert.equal(r.rebate + r.relief, 0n);
  assert.equal(r.total, rs(62400));
  assert.equal(T.computeTax(rs(1250000), 0n, tax({ method: "huf" })).total, rs(70200)); // no marginal relief either
  assert.equal(T.computeTax(rs(1200000), 0n, tax()).total, 0n, "an individual on the same income has the rebate");
});

test("the result says when a surcharge is due and left out", () => {
  const due = (n, method) => T.computeTax(rs(n), 0n, tax({ method })).surchargeDue;
  assert.deepEqual([due(5000000, "slab"), due(5000010, "slab"), due(5000010, "huf")], [false, true, true]);
  assert.deepEqual([due(10000000, "flat"), due(10000010, "flat")], [false, true]);
});

test("tax validation reports a broken slab table", () => {
  const v = T.validateTax({ method: "slab", slabs: "nonsense", flatRate: "30", rebateLimit: "", rebateMax: "", cess: "4", otherIncome: "" });
  assert.match(v.errors.join(), /Slab line 1/);
});

test("the scheme carries the 2025-Act name, with the 1961-Act name for older years", () => {
  assert.equal(T.SCHEME, "Section 58(2) Table Sl. 2 (Section 44AE up to FY 2025-26)");
  const fs = require("node:fs"), path = require("node:path");
  const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");
  assert.match(read("index.html"), /Section 58\(2\) \(Table Sl\. 2\) of the Income-tax Act, 2025 applies from tax year 2026-27/);
  assert.match(read("assets/app.js"), /"omsme-truck-trip-44ae-v1"/, "the storage key must not change: saved fleets live under it");
});
