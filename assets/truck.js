/* Truck trip cost & goods-carriage presumptive tax calculator — pure logic, no DOM, no network.
   Money is BigInt paise. Distances are BigInt metres. Weights are BigInt kg.
   Percentages are BigInt basis points (100n = 1.00%). Mileage is BigInt
   hundredths of a km per litre. Works as a browser global (window.Truck) and
   as a CommonJS module for node --test. */
(function (root) {
  "use strict";

  var BP = 10000n; // basis points in 100%

  // ---------- parsing (exact, no floats) ----------
  // Non-negative decimal string -> BigInt scaled by 10^dp. "" -> 0n; invalid -> null.
  function parseScaled(text, dp) {
    var t = String(text == null ? "" : text).trim().replace(/,/g, "");
    if (t === "") return 0n;
    var m = /^(\d*)(?:\.(\d*))?$/.exec(t);
    if (!m || (m[1] === "" && !m[2])) return null;
    var frac = m[2] || "";
    var v = BigInt((m[1] || "0") + (frac + "0".repeat(dp)).slice(0, dp));
    if (frac.length > dp && frac.charCodeAt(dp) >= 53) v += 1n; // half-up on first dropped digit
    return v;
  }
  function parseMoney(t) { return parseScaled(t, 2); }   // rupees -> paise
  function parseKm(t) { return parseScaled(t, 3); }      // km -> metres
  function parsePct(t) { return parseScaled(t, 2); }     // percent -> basis points
  function parseCount(t) {
    var s = String(t == null ? "" : t).trim().replace(/,/g, "");
    if (s === "") return 0n;
    return /^\d+$/.test(s) ? BigInt(s) : null;
  }

  // Integer division rounded half away from zero; d > 0.
  function divRound(n, d) {
    if (d <= 0n) throw new RangeError("divRound: divisor must be positive");
    if (n < 0n) return -divRound(-n, d);
    return (n * 2n + d) / (2n * d);
  }
  // Ceiling division for n >= 0, d > 0 — a breakeven price must never round below cost.
  function divCeil(n, d) { return (n + d - 1n) / d; }
  function min(a, b) { return a < b ? a : b; }
  function max(a, b) { return a > b ? a : b; }

  // ---------- formatting ----------
  function groupIN(digits) {
    if (digits.length <= 3) return digits;
    return digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + digits.slice(-3);
  }
  // Paise -> "₹1,23,456.78" (Indian digit grouping).
  function formatINR(paise, noSymbol) {
    var neg = paise < 0n, a = neg ? -paise : paise;
    var r = groupIN((a / 100n).toString()), p = (a % 100n).toString().padStart(2, "0");
    return (neg ? "-" : "") + (noSymbol ? "" : "₹") + r + "." + p;
  }
  // Scaled integer -> grouped decimal with trailing zeros trimmed, e.g. (123456n, 3) -> "123.456".
  function formatScaled(v, dp) {
    var neg = v < 0n, a = neg ? -v : v, s = 10n ** BigInt(dp);
    var f = dp ? (a % s).toString().padStart(dp, "0").replace(/0+$/, "") : "";
    return (neg ? "-" : "") + groupIN((a / s).toString()) + (f ? "." + f : "");
  }
  function formatKm(m) { return formatScaled(m, 3) + " km"; }
  function formatPct(bp) { return formatScaled(bp, 2) + "%"; }

  // ---------- trip cost ----------
  // Raw form strings -> { errors, input }. Every field is optional except distance.
  var TRIP_FIELDS = {
    dieselPrice: parseMoney, mileage: function (t) { return parseScaled(t, 2); },
    loadedKm: parseKm, emptyKm: parseKm, tripDays: function (t) { return parseScaled(t, 1); },
    tolls: parseMoney, bata: parseMoney, loading: parseMoney, otherTrip: parseMoney,
    tyres: parseCount, tyreCost: parseMoney, tyreLife: parseKm, maintPerKm: parseMoney,
    emi: parseMoney, insuranceAnnual: parseMoney, taxesAnnual: parseMoney,
    driverSalary: parseMoney, cleanerSalary: parseMoney, otherFixed: parseMoney, monthlyKm: parseKm,
    commission: parsePct, targetMargin: parsePct, freight: parseMoney, loadTons: parseKm // tons -> kg (3 dp)
  };
  var TRIP_LABELS = {
    dieselPrice: "Diesel price", mileage: "Mileage", loadedKm: "Loaded distance", emptyKm: "Empty / return distance",
    tripDays: "Trip days", tolls: "Tolls (FASTag)", bata: "Driver bata per day", loading: "Loading / unloading",
    otherTrip: "Other trip expenses", tyres: "Number of tyres", tyreCost: "Cost per tyre", tyreLife: "Tyre life",
    maintPerKm: "Maintenance per km", emi: "EMI", insuranceAnnual: "Insurance", taxesAnnual: "Road tax, permit & fitness",
    driverSalary: "Driver salary", cleanerSalary: "Cleaner / helper salary", otherFixed: "Other fixed costs",
    monthlyKm: "Km run per month", commission: "Broker commission", targetMargin: "Target margin",
    freight: "Freight offered", loadTons: "Load carried"
  };

  function validateTrip(raw) {
    var input = {}, errors = [];
    Object.keys(TRIP_FIELDS).forEach(function (k) {
      var v = TRIP_FIELDS[k](raw[k]);
      if (v === null) { errors.push(TRIP_LABELS[k] + ": enter a plain non-negative number."); v = 0n; }
      input[k] = v;
    });
    var totalM = input.loadedKm + input.emptyKm;
    if (totalM === 0n) errors.push("Enter the trip distance (loaded and/or empty km).");
    if (input.dieselPrice > 0n && input.mileage === 0n) errors.push("Mileage must be more than 0 km per litre.");
    if (input.tyres > 0n && input.tyreCost > 0n && input.tyreLife === 0n) errors.push("Tyre life must be more than 0 km.");
    var fixed = input.emi + input.insuranceAnnual + input.taxesAnnual + input.driverSalary + input.cleanerSalary + input.otherFixed;
    if (fixed > 0n && input.monthlyKm === 0n) errors.push("Enter km run per month so fixed costs can be spread per km.");
    if (input.commission >= BP) errors.push("Broker commission must be below 100%.");
    return { errors: errors, input: input };
  }

  function computeTrip(x) {
    var totalM = x.loadedKm + x.emptyKm;
    var r = { totalM: totalM };
    r.decilitres = x.mileage > 0n ? divRound(totalM, x.mileage) : 0n; // km ÷ km/L, in tenths of a litre
    r.diesel = x.mileage > 0n ? divRound(totalM * x.dieselPrice, 10n * x.mileage) : 0n;
    r.tyre = x.tyreLife > 0n ? divRound(x.tyres * x.tyreCost * totalM, x.tyreLife) : 0n;
    r.maint = divRound(x.maintPerKm * totalM, 1000n);
    r.running = r.diesel + r.tyre + r.maint;

    r.bata = divRound(x.bata * x.tripDays, 10n);
    r.tolls = x.tolls; r.loading = x.loading; r.otherTrip = x.otherTrip;
    r.direct = r.bata + r.tolls + r.loading + r.otherTrip;

    // Keep annual items exact by working in "paise × 12" until the final division.
    var fixed12 = 12n * (x.emi + x.driverSalary + x.cleanerSalary + x.otherFixed) + x.insuranceAnnual + x.taxesAnnual;
    r.fixedMonthly = divRound(fixed12, 12n);
    r.fixedPerKm = x.monthlyKm > 0n ? divRound(fixed12 * 1000n, 12n * x.monthlyKm) : 0n;
    r.fixedShare = x.monthlyKm > 0n ? divRound(fixed12 * totalM, 12n * x.monthlyKm) : 0n;

    r.tripCost = r.running + r.direct + r.fixedShare;
    r.costPerKm = totalM > 0n ? divRound(r.tripCost * 1000n, totalM) : 0n;
    r.runningPerKm = totalM > 0n ? divRound(r.running * 1000n, totalM) : 0n;
    r.costPerLoadedKm = x.loadedKm > 0n ? divRound(r.tripCost * 1000n, x.loadedKm) : null;

    // Freight F with commission c% of F taken off: F × (1 − c) = cost.
    var keep = BP - x.commission;
    r.breakeven = divCeil(r.tripCost * BP, keep);
    r.target = divCeil(r.tripCost * (BP + x.targetMargin), keep); // margin on cost, then grossed up for commission
    r.breakevenPerTon = x.loadTons > 0n ? divCeil(r.breakeven * 1000n, x.loadTons) : null;
    r.targetPerTon = x.loadTons > 0n ? divCeil(r.target * 1000n, x.loadTons) : null;

    if (x.freight > 0n) {
      r.commissionAmt = divRound(x.freight * x.commission, BP);
      r.profit = x.freight - r.commissionAmt - r.tripCost;
      r.profitMargin = divRound(r.profit * BP, x.freight); // bp of freight offered
      r.freightPerKm = totalM > 0n ? divRound(x.freight * 1000n, totalM) : 0n;
    } else {
      r.commissionAmt = null; r.profit = null; r.profitMargin = null; r.freightPerKm = null;
    }
    return r;
  }

  // ---------- presumptive income for goods carriages ----------
  // What the scheme is called: s.58(2) Table Sl. 2 of the Income-tax Act, 2025 from tax year 2026-27 (1 April 2026),
  // s.44AE of the 1961 Act for years to FY 2025-26. Source: aubsp.com/income-tax-act-2025-section-58, read 22 Dec 2026.
  // The amounts are the same under both (since the Finance Act, 2018); every one is editable.
  var SCHEME = "Section 58(2) Table Sl. 2 (Section 44AE up to FY 2025-26)";
  var RULES_44AE = { maxVehicles: "10", heavyKg: "12000", heavyRatePerTon: "1000", otherRatePerMonth: "7500" };

  function validateFleet(raw) {
    var errors = [];
    var p = {
      maxVehicles: parseCount(raw.maxVehicles), heavyKg: parseCount(raw.heavyKg),
      heavyRatePerTon: parseMoney(raw.heavyRatePerTon), otherRatePerMonth: parseMoney(raw.otherRatePerMonth),
      peakOwned: parseCount(raw.peakOwned), declared: parseMoney(raw.declared)
    };
    if (p.maxVehicles === null) errors.push("Vehicle limit: enter a whole number.");
    if (p.heavyKg === null) errors.push("Heavy vehicle threshold: enter whole kg.");
    if (p.heavyRatePerTon === null) errors.push("Rate per ton per month: enter a plain number.");
    if (p.otherRatePerMonth === null) errors.push("Rate per vehicle per month: enter a plain number.");
    if (p.peakOwned === null) errors.push("Most vehicles owned at one time: enter a whole number.");
    if (p.declared === null) errors.push("Higher income declared: enter a plain number.");
    var vehicles = [];
    (raw.vehicles || []).forEach(function (v, i) {
      var name = String(v.label || "").trim() || "Vehicle " + (i + 1);
      var kg = parseCount(v.gvwKg), months = parseCount(v.months);
      if (kg === null || kg === 0n) errors.push(name + ": enter gross vehicle weight in whole kg.");
      if (months === null || months < 1n || months > 12n) errors.push(name + ": months owned must be 1 to 12.");
      vehicles.push({ label: name, gvwKg: kg || 0n, months: months || 0n });
    });
    if (!vehicles.length) errors.push("Add at least one goods carriage.");
    Object.keys(p).forEach(function (k) { if (p[k] === null) p[k] = 0n; });
    p.vehicles = vehicles;
    return { errors: errors, input: p };
  }

  // Heavy (GVW above threshold): rate × tons × months, tons pro rata to the kg. Others: flat rate × months.
  // "Month or part of a month" — the caller enters whole months, counting a part month as one.
  function vehicleIncome(v, p) {
    var heavy = v.gvwKg > p.heavyKg;
    var amount = heavy ? divRound(p.heavyRatePerTon * v.gvwKg * v.months, 1000n) : p.otherRatePerMonth * v.months;
    return { label: v.label, heavy: heavy, gvwKg: v.gvwKg, months: v.months, amount: amount };
  }

  function computeFleet(p) {
    var rows = p.vehicles.map(function (v) { return vehicleIncome(v, p); });
    var presumptive = rows.reduce(function (s, r) { return s + r.amount; }, 0n);
    var peak = p.peakOwned > 0n ? p.peakOwned : BigInt(rows.length);
    return {
      rows: rows, presumptive: presumptive, peak: peak,
      eligible: peak <= p.maxVehicles,
      declaredHigher: p.declared > presumptive,
      businessIncome: max(presumptive, p.declared) // the Act allows declaring more, never less
    };
  }

  // ---------- income tax estimate ----------
  // New-regime slabs for FY 2025-26 and tax year 2026-27: taxsummaries.pwc.com/india/individual/taxes-on-personal-income.
  // Slab text: one band per line, "upper limit : rate %", last line "above : rate %". Limits in rupees.
  var NEW_REGIME_SLABS = "400000 : 0\n800000 : 5\n1200000 : 10\n1600000 : 15\n2000000 : 20\n2400000 : 25\nabove : 30";

  function parseSlabs(text) {
    var lines = String(text || "").split(/\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var slabs = [], prev = 0n;
    for (var i = 0; i < lines.length; i++) {
      var m = /^(above|[\d,]+)\s*[:=]\s*([\d.]+)\s*%?$/i.exec(lines[i]);
      if (!m) return { error: "Slab line " + (i + 1) + " should look like 400000 : 5" };
      var rate = parsePct(m[2]);
      if (rate === null || rate > BP) return { error: "Slab line " + (i + 1) + ": rate must be 0 to 100%." };
      if (/^above$/i.test(m[1])) {
        if (i !== lines.length - 1) return { error: "Only the last slab line can be 'above'." };
        slabs.push({ upto: null, rate: rate });
      } else {
        var upto = parseMoney(m[1]);
        if (upto === null || upto <= prev) return { error: "Slab line " + (i + 1) + ": limits must rise line by line." };
        slabs.push({ upto: upto, rate: rate });
        prev = upto;
      }
    }
    if (!slabs.length || slabs[slabs.length - 1].upto !== null) return { error: "End the slab list with an 'above : rate' line." };
    return { slabs: slabs };
  }

  function slabTax(income, slabs) {
    var tax = 0n, lower = 0n;
    for (var i = 0; i < slabs.length && income > lower; i++) {
      var top = slabs[i].upto === null ? income : min(income, slabs[i].upto);
      tax += divRound((top - lower) * slabs[i].rate, BP);
      if (slabs[i].upto === null) break;
      lower = slabs[i].upto;
    }
    return tax;
  }

  function roundTo10(paise) { return divRound(paise, 1000n) * 1000n; } // nearest ₹10

  // Surcharge is not worked out, but the result says when it is due. Limits: Income Tax Department help pages, AY 2026-27.
  var SURCHARGE_ABOVE = { slab: 500000000n, flat: 1000000000n }; // paise: Rs 50 lakh for a person or HUF, Rs 1 crore for a firm

  // t = { method: "slab"|"flat", slabs, flatRate, rebateLimit, rebateMax, cess } (BigInt fields)
  function computeTax(businessIncome, otherIncome, t) {
    var income = roundTo10(businessIncome + otherIncome);
    var r = { income: income, beforeRebate: 0n, rebate: 0n, relief: 0n };
    if (t.method === "flat") {
      r.beforeRebate = divRound(income * t.flatRate, BP);
    } else {
      r.beforeRebate = slabTax(income, t.slabs);
      if (t.rebateMax > 0n && t.rebateLimit > 0n) {
        if (income <= t.rebateLimit) r.rebate = min(r.beforeRebate, t.rebateMax);
        else r.relief = max(0n, r.beforeRebate - (income - t.rebateLimit)); // tax never more than income above the limit
      }
    }
    r.tax = r.beforeRebate - r.rebate - r.relief;
    r.cess = divRound(r.tax * t.cess, BP);
    r.total = roundTo10(r.tax + r.cess);
    r.surchargeDue = income > SURCHARGE_ABOVE[t.method];
    // Share of the total tax that falls on the presumptive income, pro rata to income.
    r.on44AE = income > 0n ? divRound(r.total * min(businessIncome, income), income) : 0n;
    return r;
  }

  function validateTax(raw) {
    var errors = [];
    var t = {
      method: raw.method === "flat" ? "flat" : "slab",
      flatRate: parsePct(raw.flatRate), rebateLimit: parseMoney(raw.rebateLimit),
      rebateMax: parseMoney(raw.rebateMax), cess: parsePct(raw.cess), otherIncome: parseMoney(raw.otherIncome)
    };
    if (t.flatRate === null || t.flatRate > BP) errors.push("Flat tax rate: enter 0 to 100.");
    if (t.rebateLimit === null) errors.push("Rebate income limit: enter a plain number.");
    if (t.rebateMax === null) errors.push("Maximum rebate: enter a plain number.");
    if (t.cess === null) errors.push("Cess: enter a plain number.");
    if (t.otherIncome === null) errors.push("Other income: enter a plain number.");
    if (t.method === "slab") {
      var s = parseSlabs(raw.slabs);
      if (s.error) errors.push(s.error); else t.slabs = s.slabs;
    }
    ["flatRate", "rebateLimit", "rebateMax", "cess", "otherIncome"].forEach(function (k) { if (t[k] === null) t[k] = 0n; });
    if (!t.slabs) t.slabs = [{ upto: null, rate: 0n }];
    if (raw.method === "huf") t.rebateMax = 0n; // the rebate is for resident individuals only
    return { errors: errors, input: t };
  }

  var api = {
    BP: BP, parseScaled: parseScaled, parseMoney: parseMoney, parseKm: parseKm, parsePct: parsePct, parseCount: parseCount,
    divRound: divRound, divCeil: divCeil, formatINR: formatINR, formatScaled: formatScaled, formatKm: formatKm, formatPct: formatPct,
    validateTrip: validateTrip, computeTrip: computeTrip,
    SCHEME: SCHEME, RULES_44AE: RULES_44AE, validateFleet: validateFleet, vehicleIncome: vehicleIncome, computeFleet: computeFleet,
    NEW_REGIME_SLABS: NEW_REGIME_SLABS, parseSlabs: parseSlabs, slabTax: slabTax, roundTo10: roundTo10,
    validateTax: validateTax, computeTax: computeTax
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Truck = api;
})(typeof window !== "undefined" ? window : this);
