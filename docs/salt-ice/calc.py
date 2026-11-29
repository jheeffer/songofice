"""Effect of brine on the app's thickness reading and load estimate.

Assumptions (see README.md): h = C/f with C proportional to 1/sqrt(E);
P = A*h^2 with A proportional to flexural strength. Run: python3 docs/salt-ice/calc.py
"""
import math

CASES = [  # name, bulk ice salinity S (psu), mean ice temperature T (deg C)
    ("Bothnian Bay, April", 0.2, -3),
    ("Bothnian Bay, February", 0.5, -3),
    ("Baltic, upper bound", 1.0, -3),
    ("Baltic, near melting", 0.5, -1),
    ("Sea ice, cold", 5, -10),
    ("Sea ice, mid-winter", 5, -5),
    ("Sea ice, warm", 5, -2),
]

def brine_fraction(S, T):  # Frankenstein & Garner 1967
    return 1e-3 * S * (0.532 + 49.185 / abs(T))

def strength_ratio(vb):  # Timco & O'Brien 1994: 1.76 exp(-5.88 sqrt(vb)) MPa; 1.76 at vb = 0
    return math.exp(-5.88 * math.sqrt(vb))

def modulus_ratio(vb):  # Timco & Weeks 2010 as quoted by Williams et al. 2012: 10 (1 - 3.51 vb) GPa
    return 1 - 3.51 * vb

print("| Case | S (psu) | T (°C) | Brine (‰) | Strength ratio | E ratio | True h ÷ app h | True P ÷ app P |")
print("| --- | --- | --- | --- | --- | --- | --- | --- |")
for name, S, T in CASES:
    vb = brine_fraction(S, T)
    rs, re = strength_ratio(vb), modulus_ratio(vb)
    print(f"| {name} | {S} | {T} | {vb*1000:.0f} | {rs:.2f} | {re:.2f} | +{(1/math.sqrt(re)-1)*100:.1f}% | {rs/re:.2f} |")
