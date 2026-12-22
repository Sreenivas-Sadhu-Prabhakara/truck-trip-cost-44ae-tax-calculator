# Truck trip cost & presumptive tax calculator (Section 58(2), old Section 44AE)

A free, zero-login browser calculator for truck owners. Enter the truck's specs and costs (EMI,
mileage, diesel price, tyres, maintenance, tolls, driver salary and bata) to get the **true cost per
km**, the **breakeven freight** for a trip and the **profit or loss** on the freight you were offered.
On the same page it estimates **presumptive income** for goods carriages (Section 58(2) of the Income-tax
Act, 2025; Section 44AE of the 1961 Act up to FY 2025-26) and income tax for the whole fleet.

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

**Presumptive income for the fleet**

List each goods carriage with its gross vehicle weight (from the RC) and months owned. The tool
applies the per-vehicle presumptive income, checks the ten-vehicle limit, lets you declare a higher
income, then estimates tax using editable slabs (or a flat rate for a firm), the rebate with marginal
relief, and cess. Example fleet: 25 t × 12 months + 16.2 t × 7 months + one LCV × 12 months =
₹5,03,400 presumptive income.

## Who it's for

Fleet owners with one to twenty trucks and owner-drivers who quote freight and want to know their
real per-km cost and their presumptive tax position.

## Named rules it implements

Checked on 22 December 2026.

| Rule | What the tool does | Editable? | Source |
|------|--------------------|-----------|--------|
| **Section 58(2) Table Sl. 2**, Income-tax Act, 2025, from tax year 2026-27 (1 April 2026); **Section 44AE**, Income-tax Act, 1961, up to FY 2025-26. Same amounts, unchanged since the Finance Act, 2018 | Heavy goods vehicle (GVW above 12,000 kg): ₹1,000 per ton of GVW per month or part month; other goods vehicle: ₹7,500 per month or part month | Yes, rates, 12,000 kg threshold and vehicle limit ("check current rules") | [s.58](https://www.aubsp.com/income-tax-act-2025-section-58) |
| Eligibility, same section: **not more than ten goods carriages at any time** in the year | Flags the scheme as unavailable above the limit; optional "most owned at one time" for fleets that bought and sold | Yes | [s.58](https://www.aubsp.com/income-tax-act-2025-section-58) |
| Same section: a **higher income** may be declared | Uses the higher of presumptive and declared income | n/a | [s.58](https://www.aubsp.com/income-tax-act-2025-section-58) |
| New tax regime slabs, **rebate under section 156 (old section 87A)** with marginal relief, 4% health & education cess (figures for FY 2025-26 and tax year 2026-27) | Slab tax, rebate up to the limit, relief so tax never exceeds income above the limit, cess. Resident individuals only: an HUF pays slab tax with no rebate | Yes, slab table, rebate limit and amount, cess ("check current rules") | [PwC, from 1 April 2025](https://taxsummaries.pwc.com/india/individual/taxes-on-personal-income), [s.156](https://www.aubsp.com/income-tax-act-2025-section-156) |
| Rounding of total income and tax to the nearest ₹10 (section 516, old sections 288A / 288B) | Applied to income and final tax | No | [s.516](https://www.aubsp.com/income-tax-act-2025-section-516) |
| Surcharge: above ₹50 lakh of income for an individual or HUF, above ₹1 crore for a firm | Not computed. The result says when it is due | No | [individual](https://www.incometax.gov.in/iec/foportal/help/individual/return-applicable-1), [firm](https://www.incometax.gov.in/iec/foportal/help/partnership-firm-llp) |
| ITR-4 (Sugam) for FY 2025-26, income up to ₹50 lakh | Named only. The form for tax year 2026-27 was not confirmed | n/a | [Income Tax Department](https://www.incometax.gov.in/iec/foportal/help/all-topics/e-filing-services/itr-4) |
| GST on goods transport agency (GTA) services: 5% under **reverse charge**, or the GTA opts to charge 5% without input credit or 18% with it (from 22 September 2025) | Explanatory note only, no GST computed | n/a | [GST Council FAQ](https://gstcouncil.gov.in/sites/default/files/2025-09/faq.pdf), [the GTA's own choices](https://www.aaptaxlaw.com/gst-online/gst-on-goods-transport-agency-gta-5-or-18-percent-rcm.html) |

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

- **An estimate, not tax advice.** Confirm your presumptive-tax position, tax regime and GST
  registration with a chartered accountant.
- **Which year.** The presumptive amounts hold for every year since the Finance Act, 2018. The slabs and
  rebate are for FY 2025-26 and tax year 2026-27; change them for FY 2024-25 or earlier. The tool does
  not ask for the year, so it prints both section names: quote Section 58(2) from tax year 2026-27 and
  Section 44AE for years before it.
- **Part tons.** GVW is taken pro rata to the kg (16,200 kg = 16.2 t). The tool does not decide
  whether a part ton should be rounded. Check with your adviser.
- **Not modelled:** surcharge (the result says when one is due), the old tax regime's deductions, firm-specific
  rules (for example partners' salary and interest under the presumptive scheme), advance tax, GST
  computation, depreciation/WDV schedules, and multi-trip or monthly fleet P&L.
- **Fixed-cost allocation** is by km (monthly fixed ÷ monthly km). If the truck runs less than you
  enter, the real cost per km is higher.
- **Money is exact.** Amounts are integer paise (BigInt), never binary floats. Breakeven and quote
  prices round *up* to the paisa.
- **Privacy.** Inputs are saved only in your browser's local storage. Nothing is sent anywhere.

MIT licensed. See [LICENSE](LICENSE).
