# Salt and brackish ice: effect on the thickness reading and the load estimate

A literature check of what salt in the ice does to the app's two numbers: thickness from the tone, and the "Will it hold?"
load (2026-11-29).

> **Not in the app.** The app assumes freshwater lake ice. It has no sea or brackish ice setting or warning, and none
> of the corrections below are applied. This page only records the research.

## Result

- **Thickness reading:** salt makes ice softer, so the same tone means slightly *thicker* ice than on a lake. The app
  therefore reads salty ice a little too thin. The error is about 1–3% on Baltic ice and 5–11% on sea ice.
- **Load estimate:** salt makes ice much *weaker*. In the app's model the strength loss is far larger than the thickness
  under-read. As a result, **the app overstates how much salty ice can carry.** By this calculation the true capacity is
  about 0.5–0.7× the app's number on Baltic ice and 0.3–0.4× on sea ice.
- **Guidelines:** none of the guidelines checked give a lower A for sea ice. Two Canadian guidelines simply say they do
  not apply to saline ice. The Finnish table is used on Baltic ice and makes no distinction (see below).

How firm the numbers are: the sea-ice reduction rests on a large dataset. The Baltic figures are an extrapolation of
that fit to very low brine volumes (see [Limits](#limits)).

## Sourced relations

| What | Relation | Source | Notes |
| --- | --- | --- | --- |
| Flexural strength | σ = 1.76·exp(−5.88·√v_b) MPa, v_b = brine volume fraction | [Timco & O'Brien 1994](https://data-ww3.ifremer.fr/BIB/Timco_OBrien_CRST1994.pdf), p. 292, Eq. 3 | Fit to 939 sea-ice tests from 14 investigators, r² = 0.77. Equation read from a text extraction, consistent with the "5.88" label on their Fig. 6 |
| Freshwater flexural strength | 1.73 ± 0.25 MPa (1 sd) | Same, p. 289 | 1556 simple-beam tests, below −4.5 °C. Single values range from ⅓ to 3× the mean |
| Young's modulus | E = 10·(1 − 3.51·v_b) GPa | Timco & Weeks 2010, quoted in [Williams et al. 2012](https://arxiv.org/pdf/1203.2981), §2.2 | Read second-hand; the original is paywalled |
| Brine volume | v_b = 0.001·S·(0.532 + 49.185/\|T\|), S in psu, T in °C | Frankenstein & Garner 1967, quoted in Williams et al. 2012, Eq. 4 | Valid −0.5 to −22.9 °C (per Timco & O'Brien's reference list) |
| Baltic ice salinity | Bothnian Bay: mean 0.50 psu (February), 0.20 psu (April) | [Granskog et al. 2004](https://cambridge.org/core/services/aop-cambridge-core/content/view/6F62D1A8137C8170CCDE52DDF819A355/S0022143000214366a.pdf/chemical-properties-of-brackish-water-ice-in-the-bothnian-bay-the-baltic-sea.pdf), p. 298 | Parent water about 3 psu |
| Baltic ice salinity | "generally < 2 PSU", northern Baltic | [Granskog et al. 2003](https://www.cambridge.org/core/journals/journal-of-glaciology/article/development-structure-and-composition-of-landfast-sea-ice-in-the-northern-baltic-sea/2CBF18DB118AC3BDA1993FBCD207C2C7) | Surface water 3–7 psu on the Finnish coast |
| Finnish sea ice strength | Cantilever flexural strength "0.5 MPa or less" in winter | [Eranti 2023](https://www.doria.fi/bitstream/10024/188239/1/vj_2023-86_978-952-405-132-3.pdf) (Väylävirasto), p. 14 | Cantilever tests read lower than simple-beam tests, so this is not directly comparable with 1.73 MPa |

## What the guidelines say about salt

| Guideline | Freshwater rule | Sea or brackish ice |
| --- | --- | --- |
| Canadian guidelines, reviewed in [Barrette 2015](https://tac-atc.ca/wp-content/uploads/barrette.pdf) | A from 2.5 to 10 kg/cm², "in some of the most recent guidelines, the range is from 3.5 to 7" (p. 10) | CSST 1996: "do not apply … to those on saline (sea) ice" (p. 5). Alberta 2013: "does not apply to saline ice" (p. 6). Barrette, p. 9: how salt "translates into flexural capacity is an issue that has been poorly documented to date" |
| [NWT 2015](https://reviewboard.ca/upload/project_document/EA1415-02_DOT_Guidelines_for_Safe_Ice_Construction_2015.PDF) | A = 4, 5 or 6 by operating level | Not mentioned; covers rivers and lakes |
| [Alaska ice road manual 2023](https://aidc.uaf.edu/media/1580/ice-road-manual_final.pdf) | A from 50 to 100 lbf/in² for "normal operation" | Out of scope: "ice roads over freshwater" |
| [FMI, Driving on ice](https://en.ilmatieteenlaitos.fi/driving-on-ice) | Table, e.g. 20 cm → 2 t, 50 cm → 12 t, 100 cm → 48 t, which works out to A ≈ 4.8–5 kg/cm² (our arithmetic) | No sea or lake distinction, on a Finnish page that also links to Baltic ice information |
| [Trafikverket, Färdas säkert på isväg](https://www.trafikverket.se/resa-och-trafik/trafiksakerhet/sakerhet-pa-vagfarja/fardas-sakert-pa-isvag/) | Road not opened unless 2 t is assured; no formula | Not mentioned |
| [SMHI, Sjöisars bärighet vid trafik (Fremling 1977)](https://www.smhi.se/download/18.18f5a56618fc9f08e832bc84/1717803245772/RHO_13%20Sj%C3%B6isars%20b%C3%A4righet%20vid%20trafik.pdf) | P = c·h² plate formulas | Lake ice only |

Not found: any guideline giving a reduced A, or a fraction of the freshwater A, for sea or brackish ice. Gold (1971),
the origin of P = A·h², was not readable (paywalled). The earlier claim that Canadian guidance uses ½–⅔ of the
freshwater A for sea ice is not supported by anything found.

## Effect in the app's model

This part is our own calculation, not a published result.

- Thickness: the coincidence model gives h = C/f with C ∝ 1/√E (at the same density and Poisson's ratio). A freshwater
  calibration reads h_app, and the true thickness is h_app·√(E_fresh/E_salt).
- Load: P = A·h². We assume A scales with flexural strength, the same reasoning by which guidelines halve the load for
  white ice. Plate theory has P ∝ σ·h² with only a weak (logarithmic) dependence on E, so this is the natural reading,
  but no guideline does this for salt.
- Net: true P ÷ app P = (σ_salt/σ_fresh) ÷ (E_salt/E_fresh).

Produced by [`calc.py`](calc.py):

| Case | S (psu) | T (°C) | Brine (‰) | Strength ratio | E ratio | True h ÷ app h | True P ÷ app P |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bothnian Bay, April | 0.2 | −3 | 3 | 0.71 | 0.99 | +0.6% | 0.72 |
| Bothnian Bay, February | 0.5 | −3 | 8 | 0.58 | 0.97 | +1.5% | 0.60 |
| Baltic, upper bound | 1.0 | −3 | 17 | 0.47 | 0.94 | +3.1% | 0.49 |
| Baltic, near melting | 0.5 | −1 | 25 | 0.40 | 0.91 | +4.7% | 0.43 |
| Sea ice, cold | 5 | −10 | 27 | 0.38 | 0.90 | +5.2% | 0.42 |
| Sea ice, mid-winter | 5 | −5 | 52 | 0.26 | 0.82 | +10.6% | 0.32 |
| Sea ice, warm | 5 | −2 | 126 | 0.12 | 0.56 | +33.7% | 0.22 |

The Baltic salinities are from the sources above. The 5 psu for sea ice and all the temperatures are illustrative picks,
not sourced values.

## Limits

- **The Baltic numbers are an extrapolation.** The √v_b form makes strength fall steeply just above zero brine, and very
  low-salinity ice is thinly covered by the sea-ice data. The fit's 1.76 MPa at zero brine matches the freshwater mean,
  but that does not show the curve is right between 0 and 10‰. The result also conflicts with Finnish practice, which
  uses A ≈ 5 on Baltic ice. A fair summary for the Baltic is "plausibly 0–40% weaker, not quantified".
- **The modulus in the acoustic model is not the one in the fit.** The app's Iskunskap constant implies E ≈ 2.8 GPa (a
  tuned effective value). The 10 GPa in the Timco & Weeks relation is the dynamic modulus. Only the *ratio* E_salt/E_fresh
  is used here, assuming both scale alike.
- **Scaling A by strength is our assumption.** Gold's A is empirical, from failures on mostly freshwater ice.
- **Sound on salty ice: no study found.** We found no recording set or paper that tests the tone-to-thickness rule on sea
  or brackish ice. [Romeyn 2023](https://doi.org/10.18710/C2ONEX) is freshwater lakes only. The thickness shift above is
  model-only.
- Brine drains in spring, so salinity drops late in the season, as the April vs February Bothnian Bay values show. Warm
  ice has more brine, so it is weaker.
