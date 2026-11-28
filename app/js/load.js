// Load estimate for people on ice: P = k * h^2  (P in kg, h in cm, k in kg/cm^2).
// This is Gold's formula (Gold 1971) as used in ice-safety guidelines.
//
// LIFE-SAFETY CODE. Every constant below names its source. Where a value is my
// interpretation rather than stated by the source, it says INTERPRETATION.
// Defaults are the conservative end of what the sources give.
//
// Sources
//  [NRC]  Barrette, "A review of guidelines on ice roads in Canada: determination of
//         bearing capacity", TAC 2015 (NRC). Guideline A values 2.5-10, recent 3.5-7;
//         white ice taken as half the strength of clear ice in several guidelines.
//         https://nrc-publications.canada.ca/eng/view/accepted/?id=a845257c-db83-49f6-aca2-23118232ee0e
//  [TM]   Trans Mountain, Ice Assessment & Safety Guideline, rev. 01/2025, p. 6 and 8:
//         "a preliminary A value of 3.5 should be utilized for rivers, 4 for lakes";
//         one person on foot 10 cm minimum on lakes, 11.5 cm on rivers (blue ice).
//         https://docs.transmountain.com/Emergency-Response-Plans/Ice-Safety-Assessment-Guideline.pdf
//  [ISK]  Lundmark / pimpelforum Iskunskap: h = sqrt(P/k), "for a skater on decent ice k = 4".
//         https://www.pimpelforum.se/icesafe/Iskunskap.html
//  [SYKE] Finnish Environment Institute, Isläget: snow ice ("stöpis") bears only about
//         half of clear ice; bearing is judged from clear ice thickness only; spring ice up
//         to 20-30 cm thick can rot through. https://www.vesi.fi/sv/islaget/
//  [SLS]  Swedish Lifesaving Society / Swedish skating federation, as quoted by
//         Sportlabbet: 10 cm clear ice minimum to go out, about 20 cm for snow ice,
//         15 cm or more gives better margin for skating in a group.
//         https://sportlabbet.se/vintersport/issakerhet/  (secondhand)
//  [TMR]  Trans Mountain p. 6: "A values range from 3.5 to 6 depending on overall risk tolerance."
//  [STL]  Storsjöns Långfärdsskridskoklubb, "Olika isar": a skater can skate on 4 cm of prime
//         clear ice; 3 cm bears 90 kg, 5 cm 250 kg (that example is k = 10).
//         https://skridskoklubben.se/ut-och-%C3%A5k/olika-isar-1448428

export const ICE_TYPES = {
  clear:   { label: "Clear, dark ice (kärnis)", strength: 1.0, white: false },
  white:   { label: "White or grey ice (stöpis)", strength: 0.5, white: true,
             note: "[NRC][SYKE] half strength" },
  unknown: { label: "Not sure", strength: 0.5, white: true,
             note: "INTERPRETATION: treated as white ice" },
  spring:  { label: "Spring ice, slushy, melting", strength: 0, white: false,
             note: "[SYKE] can fail even at 20-30 cm; no estimate is given" },
};

export const WATERS = {
  lake:  { label: "Lake, no current" },
  river: { label: "River or current" },
};

// How much risk the skater accepts. Sets k and the minimum thicknesses (cm).
export const RISKS = {
  cautious: {
    label: "Cautious (recommended)",
    kLake: 4, kRiver: 3.5,             // [TM] lakes 4, rivers 3.5; [ISK] k = 4
    minClear: 10, minWhite: 20,        // [SLS]
    minRiver: 11.5,                    // [TM] rivers
  },
  accepted: {
    label: "Accepting some risk",
    kLake: 6, kRiver: 5.25,            // [TMR] top of 3.5-6; river: INTERPRETATION, same 3.5/4 ratio as [TM]
    minClear: 5,                       // [SYKE] 5 cm clear ice for one person walking alone
    minWhite: 7,                       // INTERPRETATION: half strength under P ~ h^2 -> x1.41 thickness
    minRiver: 5,                       // INTERPRETATION: same as clear ice at this level
  },
  high: {
    label: "High risk (experienced, with safety gear)",
    kLake: 7, kRiver: 6.125,           // [NRC] p. 10-11: "in some of the most recent guidelines, the range is
                                       // from 3.5 to 7"; 7 is the top. (CRREL uses 10, and the [STL] example
                                       // works out to 10, but the user asked for less.) River: INTERPRETATION
    minClear: 4,                       // [STL] 4 cm prime clear ice for a skater
    minWhite: 6,                       // INTERPRETATION: x1.41
    minRiver: 4,                       // INTERPRETATION
  },
};

export const LOAD_DEFAULTS = { risk: "cautious", ice: "unknown", water: "lake", weightKg: 100 };

/**
 * @param {number} measuredMm  acoustic thickness reading
 * @param {object} s  settings like LOAD_DEFAULTS
 * @returns {{status, holds, belowMinimum, capacityKg, loadKg, usedCm, k, minCm, reasons: string[]}}
 *   status: "no-estimate" | "below-minimum" | "over-capacity" | "meets-guidance"
 */
export function assessLoad(measuredMm, s = LOAD_DEFAULTS) {
  const ice = ICE_TYPES[s.ice] ?? ICE_TYPES.unknown;
  const risk = RISKS[s.risk] ?? RISKS.cautious;
  const river = s.water === "river";
  const weight = Math.max(1, +s.weightKg || LOAD_DEFAULTS.weightKg);
  const loadKg = weight;
  const reasons = [];

  if (!(measuredMm > 0)) return { status: "no-estimate", reasons: ["no thickness reading"], loadKg };
  if (ice.strength === 0)
    return { status: "no-estimate", loadKg, reasons: ["spring ice can give way at any thickness"] };

  const usedCm = measuredMm / 10;
  const k = (river ? risk.kRiver : risk.kLake) * ice.strength;
  const capacityKg = k * usedCm * usedCm;
  const minCm = Math.max(ice.white ? risk.minWhite : risk.minClear, river ? risk.minRiver : 0);

  let status = "meets-guidance";
  if (usedCm < minCm) { status = "below-minimum"; reasons.push(`guidance minimum for this situation is ${minCm} cm`); }
  if (capacityKg < loadKg) { status = status === "below-minimum" ? status : "over-capacity"; reasons.push(`load ${Math.round(loadKg)} kg exceeds estimate`); }
  return { status, holds: capacityKg >= loadKg, belowMinimum: usedCm < minCm, capacityKg, loadKg, usedCm, k, minCm, reasons };
}

/** Warnings that apply to these settings and this reading, most important first. */
export function loadWarnings(s = LOAD_DEFAULTS, reading = null, result = null) {
  const w = [];
  if (result?.belowMinimum)
    w.push(`Thinner than the ${result.minCm} cm minimum that guidance gives for this ice at this risk level, whatever the formula says.`);
  if (s.ice === "spring") w.push("Spring ice can give way even when it is 20–30 cm thick, so no estimate is given.");
  if (s.risk && s.risk !== "cautious")
    w.push("Higher risk levels use the thinnest ice and highest k any source allows. People do skate on such ice, and some go through. " +
      "Only with ice claws, a throw rope, company and the skill to self-rescue.");
  if (reading && reading.confidence < 0.5) w.push("The thickness reading has low confidence. Strike a few more times.");
  if (s.ice === "unknown") w.push("Ice type not known, so it is counted as white ice at half strength.");
  if (s.ice === "white") w.push("White or grey ice holds about half as much as clear ice.");
  if (s.water === "river") w.push("Current can thin ice from below where you cannot see it.");
  w.push("This is an estimate on top of an estimate: the thickness comes from sound, not a drilled hole, and the load rule is simplified. " +
    "Check the ice with an ice pick or drill, never go out alone, and carry ice claws and a throw rope.");
  return w;
}
