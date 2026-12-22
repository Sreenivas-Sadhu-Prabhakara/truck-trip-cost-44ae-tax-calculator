/* Truck trip cost & goods-carriage presumptive tax calculator — DOM wiring. All arithmetic lives in truck.js. No network. */
(function () {
  "use strict";
  var T = window.Truck;
  var KEY = "omsme-truck-trip-44ae-v1";
  var $ = function (id) { return document.getElementById(id); };
  var TRIP = ["loadedKm", "emptyKm", "tripDays", "tolls", "bata", "loading", "otherTrip", "dieselPrice", "mileage",
    "tyres", "tyreCost", "tyreLife", "maintPerKm", "emi", "driverSalary", "cleanerSalary", "insuranceAnnual",
    "taxesAnnual", "otherFixed", "monthlyKm", "freight", "loadTons", "commission", "targetMargin"];
  var FLEET = ["peakOwned", "declared", "heavyRatePerTon", "otherRatePerMonth", "heavyKg", "maxVehicles",
    "method", "otherIncome", "flatRate", "cess", "slabs", "rebateLimit", "rebateMax"];

  // Example truck and fleet only — every number is editable. Tax figures: new regime, FY 2025-26 and tax year 2026-27.
  function defaults() {
    return Object.assign({
      loadedKm: "800", emptyKm: "200", tripDays: "3", tolls: "6000", bata: "500", loading: "1500", otherTrip: "1000",
      dieselPrice: "90", mileage: "4", tyres: "10", tyreCost: "22000", tyreLife: "80000", maintPerKm: "3",
      emi: "45000", driverSalary: "20000", cleanerSalary: "10000", insuranceAnnual: "60000", taxesAnnual: "36000",
      otherFixed: "4000", monthlyKm: "8000", freight: "55000", loadTons: "25", commission: "2", targetMargin: "10",
      peakOwned: "", declared: "", method: "slab", otherIncome: "", flatRate: "30", cess: "4",
      slabs: T.NEW_REGIME_SLABS, rebateLimit: "1200000", rebateMax: "60000",
      vehicles: [
        { label: "KA01AB1234 (10-wheeler)", gvwKg: "25000", months: "12" },
        { label: "KA01CD5678 (bought in Sep)", gvwKg: "16200", months: "7" },
        { label: "KA01EF9012 (LCV)", gvwKg: "7490", months: "12" }
      ]
    }, T.RULES_44AE);
  }

  // Saved state is untrusted: keep only string fields we know and well-formed vehicle rows.
  function sanitize(o) {
    if (!o || typeof o !== "object") return null;
    var out = {};
    TRIP.concat(FLEET).forEach(function (k) { if (typeof o[k] === "string") out[k] = o[k].slice(0, 2000); });
    if (Array.isArray(o.vehicles)) {
      out.vehicles = o.vehicles.slice(0, 50).filter(function (v) { return v && typeof v === "object"; }).map(function (v) {
        return { label: String(v.label || "").slice(0, 120), gvwKg: String(v.gvwKg || "").slice(0, 20), months: String(v.months || "").slice(0, 5) };
      });
    }
    return out;
  }
  function load() {
    try {
      var saved = sanitize(JSON.parse(localStorage.getItem(KEY)));
      if (saved) return Object.assign(defaults(), saved);
    } catch (e) { /* no or bad saved state: start from the example */ }
    return defaults();
  }
  var S = load();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* storage blocked: page still works */ } }

  // ---------- output helpers (textContent only; user text never goes through innerHTML) ----------
  var F = T.formatINR;
  function row(tbody, label, value, cls, why) {
    var tr = document.createElement("tr");
    if (cls) tr.className = cls;
    var a = document.createElement("td"), b = document.createElement("td");
    a.textContent = label;
    if (why) { var s = document.createElement("span"); s.className = "why"; s.textContent = why; a.appendChild(s); }
    b.className = "num"; b.textContent = value;
    tr.appendChild(a); tr.appendChild(b); tbody.appendChild(tr);
  }
  function head(tbody, label) { row(tbody, label, "", "head"); }
  function showErrors(box, errors) {
    box.textContent = "";
    box.hidden = !errors.length;
    if (!errors.length) return;
    box.appendChild(document.createTextNode("Fix these to see the result:"));
    var ul = document.createElement("ul");
    errors.forEach(function (e) { var li = document.createElement("li"); li.textContent = e; ul.appendChild(li); });
    box.appendChild(ul);
  }
  function verdict(el, cls, text) { el.hidden = !text; el.className = "verdict " + (cls || ""); el.textContent = text || ""; }
  function blank(ids) { ids.forEach(function (id) { $(id).textContent = "—"; }); }

  // ---------- trip ----------
  function updateTrip() {
    var v = T.validateTrip(S), tb = document.querySelector("#trip-breakdown tbody");
    showErrors($("trip-errors"), v.errors);
    tb.textContent = "";
    if (v.errors.length) {
      blank(["breakeven", "breakeven-sub", "costPerKm", "runningPerKm", "costPerLoadedKm", "target"]);
      verdict($("verdict"));
      return;
    }
    var x = v.input, r = T.computeTrip(x);
    $("breakeven").textContent = F(r.breakeven);
    var sub = [];
    if (r.breakevenPerTon !== null) sub.push(F(r.breakevenPerTon) + " per ton");
    sub.push(x.commission > 0n ? "after " + T.formatPct(x.commission) + " broker commission" : "no broker commission");
    $("breakeven-sub").textContent = sub.join(" · ");
    $("costPerKm").textContent = F(r.costPerKm);
    $("runningPerKm").textContent = F(r.runningPerKm);
    $("costPerLoadedKm").textContent = r.costPerLoadedKm === null ? "—" : F(r.costPerLoadedKm);
    $("target").textContent = F(r.target) + (r.targetPerTon !== null ? " (" + F(r.targetPerTon) + "/t)" : "");

    head(tb, "Running · " + T.formatKm(r.totalM));
    row(tb, "Diesel", F(r.diesel), "", T.formatScaled(r.decilitres, 1) + " L at " + F(x.dieselPrice) + "/L");
    row(tb, "Tyre wear", F(r.tyre), "", x.tyres + " tyres × " + F(x.tyreCost) + " over " + T.formatKm(x.tyreLife));
    row(tb, "Maintenance", F(r.maint), "", F(x.maintPerKm) + " per km");
    head(tb, "Trip expenses");
    row(tb, "Tolls", F(r.tolls));
    row(tb, "Driver bata", F(r.bata), "", T.formatScaled(x.tripDays, 1) + " days × " + F(x.bata));
    row(tb, "Loading / unloading", F(r.loading));
    row(tb, "Other trip expenses", F(r.otherTrip));
    head(tb, "Fixed costs");
    row(tb, "This trip's share", F(r.fixedShare), "", F(r.fixedMonthly) + "/month ÷ " + T.formatKm(x.monthlyKm) + " = " + F(r.fixedPerKm) + "/km");
    row(tb, "Trip cost", F(r.tripCost), "total");

    if (r.profit !== null) {
      head(tb, "At the freight offered");
      row(tb, "Freight", F(x.freight), "", F(r.freightPerKm) + " per km run");
      row(tb, "Broker commission", "-" + F(r.commissionAmt));
      row(tb, "Trip cost", "-" + F(r.tripCost));
      row(tb, r.profit < 0n ? "Loss on this trip" : "Profit on this trip", F(r.profit), "total");
      verdict($("verdict"), r.profit < 0n ? "bad" : "ok", r.profit < 0n
        ? "This freight loses " + F(-r.profit) + " — ask at least " + F(r.breakeven) + "."
        : "This freight leaves " + F(r.profit) + " (" + T.formatPct(r.profitMargin) + " of freight).");
    } else {
      verdict($("verdict"));
    }
  }

  // ---------- fleet table ----------
  var fbody = document.querySelector("#fleet tbody");
  function cellInput(v, key, n, label, mode) {
    var td = document.createElement("td"), inp = document.createElement("input");
    inp.type = "text"; inp.value = v[key]; inp.setAttribute("aria-label", "Vehicle " + n + " " + label);
    if (mode) { inp.inputMode = mode; td.className = "num"; } else inp.maxLength = 120;
    inp.addEventListener("input", function () { v[key] = inp.value; update(); });
    td.appendChild(inp);
    return td;
  }
  function renderFleet() {
    fbody.textContent = "";
    S.vehicles.forEach(function (v, i) {
      var tr = document.createElement("tr"), n = i + 1;
      tr.appendChild(cellInput(v, "label", n, "name or registration"));
      tr.appendChild(cellInput(v, "gvwKg", n, "gross vehicle weight in kg", "numeric"));
      tr.appendChild(cellInput(v, "months", n, "months owned", "numeric"));
      var td = document.createElement("td"), rm = document.createElement("button");
      rm.type = "button"; rm.className = "btn ghost rm"; rm.textContent = "×";
      rm.setAttribute("aria-label", "Remove vehicle " + n);
      rm.addEventListener("click", function () { S.vehicles.splice(i, 1); renderFleet(); update(); });
      td.appendChild(rm); tr.appendChild(td); fbody.appendChild(tr);
    });
  }
  $("add").addEventListener("click", function () {
    S.vehicles.push({ label: "", gvwKg: "", months: "12" });
    renderFleet(); update();
    var last = fbody.querySelector("tr:last-child input");
    if (last) last.focus();
  });

  // ---------- presumptive income + tax ----------
  function updateFleet() {
    var fv = T.validateFleet(S), tv = T.validateTax(S);
    var fb = document.querySelector("#fleet-breakdown tbody"), tb = document.querySelector("#tax-breakdown tbody");
    var flat = S.method === "flat";
    $("flat-f").hidden = !flat; $("slab-box").hidden = flat;
    var errors = fv.errors.concat(tv.errors);
    showErrors($("fleet-errors"), errors);
    fb.textContent = ""; tb.textContent = "";
    if (errors.length) { $("surcharge").hidden = true; blank(["presumptive", "presumptive-sub"]); verdict($("eligibility")); return; }

    var p = fv.input, f = T.computeFleet(p), t = tv.input;
    f.rows.forEach(function (r) {
      var why = r.heavy
        ? "Heavy · " + T.formatScaled(r.gvwKg, 3) + " t × " + r.months + " mo × " + F(p.heavyRatePerTon)
        : "Other · " + r.months + " mo × " + F(p.otherRatePerMonth);
      row(fb, r.label, F(r.amount), "", why);
    });
    row(fb, "Presumptive income", F(f.presumptive), "total");
    if (f.declaredHigher) row(fb, "Income you declare (higher)", F(f.businessIncome), "total");

    verdict($("eligibility"), f.eligible ? "ok" : "bad", f.eligible
      ? "At most " + f.peak + " goods carriage" + (f.peak === 1n ? "" : "s") + " at a time — within the limit of " + p.maxVehicles + ", so " + T.SCHEME + " can be used."
      : f.peak + " goods carriages at one time is more than " + p.maxVehicles + " — " + T.SCHEME + " is not available; profit must come from your books of account.");

    var x = T.computeTax(f.businessIncome, t.otherIncome, t);
    row(tb, "Total income", F(x.income), "", t.otherIncome > 0n ? "presumptive income + " + F(t.otherIncome) + " other, to nearest ₹10" : "rounded to nearest ₹10");
    row(tb, flat ? "Tax at " + T.formatPct(t.flatRate) : "Tax on slabs", F(x.beforeRebate), "", S.method === "huf" ? "no rebate for an HUF" : "");
    if (x.rebate > 0n) row(tb, "Rebate", "-" + F(x.rebate), "", "income up to " + F(t.rebateLimit));
    if (x.relief > 0n) row(tb, "Marginal relief", "-" + F(x.relief), "", "tax capped at income above " + F(t.rebateLimit));
    row(tb, "Cess " + T.formatPct(t.cess), F(x.cess));
    row(tb, "Estimated tax for the year", F(x.total), "total", x.surchargeDue ? "before surcharge, to nearest ₹10" : "to nearest ₹10");
    if (t.otherIncome > 0n) row(tb, "…of which on the presumptive income", F(x.on44AE), "", "pro rata to income");

    $("surcharge").hidden = !x.surchargeDue;
    $("presumptive").textContent = F(f.businessIncome);
    $("presumptive-sub").textContent = !f.eligible ? "The scheme is not available, so do not use this income or the tax below." : f.rows.length + " vehicle" + (f.rows.length === 1 ? "" : "s") + " · estimated tax " + F(x.total) + (x.surchargeDue ? " plus surcharge" : "");
  }

  function update() { updateTrip(); updateFleet(); save(); }

  // ---------- inputs ----------
  function bindAll() {
    TRIP.concat(FLEET).forEach(function (id) {
      var el = $(id);
      el.value = S[id] || "";
      el.oninput = el.onchange = function () { S[id] = el.value; update(); };
    });
    renderFleet();
    update();
  }
  $("print").addEventListener("click", function () { window.print(); });
  $("reset").addEventListener("click", function () {
    S = defaults();
    try { localStorage.removeItem(KEY); } catch (e) { /* storage blocked */ }
    bindAll();
  });
  bindAll();
})();
