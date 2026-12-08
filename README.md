# Truck trip cost & Section 44AE tax calculator

A free, zero-login browser calculator for truck owners. Enter the truck's specs and costs (EMI,
mileage, diesel price, tyres, maintenance, tolls, driver salary and bata) to get the **true cost per
km**, the **breakeven freight** for a trip and the **profit or loss** on the freight you were offered.
On the same page it estimates **Section 44AE presumptive income** and income tax for the whole fleet.

Part of **[Open MSME](https://sreenivas-sadhu-prabhakara.github.io/openmsme/)**, a family of free,
open-source tools for micro and small businesses in India and the Philippines.

**Live tool:** https://sreenivas-sadhu-prabhakara.github.io/truck-trip-cost-44ae-tax-calculator/

## What it does

**Trip cost and freight**

1. **Running cost**: diesel (`km ÷ mileage × price`), tyre wear (`tyres × cost ÷ tyre life × km`)
   and maintenance (₹ per km), over loaded and empty km.
2. **Trip expenses**: tolls, driver bata (`₹/day × days`), loading/unloading and other road costs.
3. **Fixed cost share**: EMI, salaries, insurance, road tax, permit and fitness, spread over the km
   the truck runs in a month (`monthly fixed × trip km ÷ monthly km`).
4. **Trip cost** and **all-in / running / per-loaded-km cost**.
5. **Breakeven freight** = `trip cost ÷ (1 − broker commission)`, rounded up, plus ₹ per ton, and a
   **quote at your target margin** (margin on cost, then grossed up for commission).
6. **Profit or loss** at the freight offered, after commission.

Worked example (the page's default): 800 km loaded + 200 km empty, 3 days, diesel ₹90/L at 4 km/L,
10 tyres at ₹22,000 lasting 80,000 km, ₹3/km maintenance, ₹6,000 tolls, ₹500/day bata, ₹1,500
loading, ₹1,000 other, fixed costs of ₹87,000 a month over 8,000 km. Trip cost ₹49,125 (₹49.13/km).
Breakeven freight after 2% commission is ₹50,127.56 (₹2,005.11/ton for 25 t). Freight of ₹55,000
leaves ₹4,775 (8.68%).

**Section 44AE for the fleet**

List each goods carriage with its gross vehicle weight (from the RC) and months owned. The tool
applies the per-vehicle presumptive income, checks the ten-vehicle limit, lets you declare a higher
income, then estimates tax using editable slabs (or a flat rate for a firm), the rebate with marginal
relief, and cess. Example fleet: 25 t × 12 months + 16.2 t × 7 months + one LCV × 12 months =
₹5,03,400 presumptive income.

## Who it's for

Fleet owners with one to twenty trucks and owner-drivers who quote freight and want to know their
real per-km cost and their presumptive tax position.

## Named rules it implements

| Rule | What the tool does | Editable? |
|------|--------------------|-----------|
| Income-tax Act, 1961, **Section 44AE** (rates as amended by the Finance Act, 2018) | Heavy goods vehicle (GVW above 12,000 kg): ₹1,000 per ton of GVW per month or part month; other goods vehicle: ₹7,500 per month or part month | Yes, rates, 12,000 kg threshold and vehicle limit ("check current rules") |
| Section 44AE eligibility: **not more than ten goods carriages at any time** in the year | Flags the scheme as unavailable above the limit; optional "most owned at one time" for fleets that bought and sold | Yes |
| Section 44AE: a **higher income** may be declared | Uses the higher of presumptive and declared income | n/a |
| New tax regime slabs, **rebate under section 87A** with marginal relief, 4% health & education cess (FY 2025-26 figures) | Slab tax, rebate up to the limit, relief so tax never exceeds income above the limit, cess | Yes, slab table, rebate limit and amount, cess ("check current rules") |
| Rounding of total income and tax to the nearest ₹10 (sections 288A / 288B) | Applied to income and final tax | No |
| GST on goods transport agency (GTA) services, **reverse charge** | Explanatory note only, no GST computed | n/a |

## Install and run

It's a static page with no build step, dependencies or network calls. Serve the folder and open it:

```sh
python3 -m http.server 8137
# then open http://localhost:8137/
```

Run the tests (Node 18+):

```sh
node --test
```

The core logic is in `assets/truck.js` (pure functions, exported for Node), the page wiring is in
`assets/app.js`, and the tests are in `test/truck.test.cjs`.

## Scope and accuracy

- **An estimate, not tax advice.** Confirm your Section 44AE position, tax regime and GST
  registration with a chartered accountant.
- **New Income-tax Act.** The Income-tax Act, 2025 replaces the 1961 Act from 1 April 2026 and
  renumbers its sections. This tool uses the 1961 section numbers and does not cite the new ones.
  Check current rules for the year you are filing.
- **Part tons.** GVW is taken pro rata to the kg (16,200 kg = 16.2 t). The tool does not decide
  whether a part ton should be rounded. Check with your adviser.
- **Not modelled:** surcharge on high incomes, the old tax regime's deductions, HUF/firm-specific
  rules (for example partners' salary and interest under the 44AE proviso), advance tax, GST
  computation, depreciation/WDV schedules, and multi-trip or monthly fleet P&L.
- **Fixed-cost allocation** is by km (monthly fixed ÷ monthly km). If the truck runs less than you
  enter, the real cost per km is higher.
- **Money is exact.** Amounts are integer paise (BigInt), never binary floats. Breakeven and quote
  prices round *up* to the paisa.
- **Privacy.** Inputs are saved only in your browser's local storage. Nothing is sent anywhere.

MIT licensed. See [LICENSE](LICENSE).
