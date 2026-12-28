"""
Lager components/game/swing-data.ts av et opptak av en ekte golfsving. Kjøres for hånd:

    python scripts/spiller/sving.py <64_10.bvh>

Opptaket er fra CMU Graphics Lab Motion Capture Database (utøver 64), se public/bane3d/KILDER.md. Kroppen er fra opptaket.
Vinkelen på køllen er lagt på etterpå, for opptaket har ikke med køllen.
"""
import sys
from pathlib import Path

import numpy as np
from scipy.interpolate import PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as R

UT = Path(__file__).parents[2] / "components/game/swing-data.ts"
#: Bildene der baksvingen starter, snur på toppen, treffer ballen og er ferdig.
START, TOPP, TREFF, SLUTT = 186, 297, 354, 436
ANTALL = (13, 13, 17)


def les(sti):
    """Leddene i verden for hvert bilde: plass og vridning."""
    linjer = Path(sti).read_text().split("\n")
    navn, far, av, kan, stabel, i, na = [], [], [], [], [], 0, None
    while True:
        t = linjer[i].split()
        i += 1
        if not t:
            continue
        if t[0] in ("ROOT", "JOINT", "End"):
            navn.append(t[1] if t[0] != "End" else f"slutt{i}")
            far.append(stabel[-1] if stabel else -1)
            av.append(None)
            kan.append([])
            na = len(navn) - 1
        elif t[0] == "{":
            stabel.append(na)
        elif t[0] == "}":
            stabel.pop()
        elif t[0] == "OFFSET":
            av[na] = [float(x) for x in t[1:4]]
        elif t[0] == "CHANNELS":
            kan[na] = t[2:]
        elif t[0] == "MOTION":
            break
    d = np.array([[float(x) for x in l.split()] for l in linjer[i + 2 :] if l.strip()])
    P, G, k = {}, {}, 0
    for j, n in enumerate(navn):
        p, r = np.tile(av[j], (len(d), 1)).astype(float), R.identity(len(d))
        for c in kan[j]:
            if c.endswith("position"):
                p[:, "XYZ".index(c[0])] = d[:, k]
            else:
                r = r * R.from_euler(c[0], d[:, k : k + 1], degrees=True)
            k += 1
        f = navn[far[j]] if far[j] >= 0 else None
        P[n] = p if f is None else P[f] + G[f].apply(p)
        G[n] = r if f is None else G[f] * r
    return P, G, dict(zip(navn, av))


P, G, av = les(sys.argv[1])
arm = np.linalg.norm(av["LeftForeArm"]) + np.linalg.norm(av["LeftHand"])
ben = np.linalg.norm(av["LeftLeg"]) + np.linalg.norm(av["LeftFoot"])
glatt = lambda x: gaussian_filter1d(x, 2.5, axis=0)
snu = R.from_euler("y", -90, degrees=True)


def vri(n):
    q = (G[n] * snu).as_quat()
    q *= np.sign(np.concatenate([[1], np.cumprod(np.sign((q[1:] * q[:-1]).sum(1)))]))[:, None]
    q = glatt(q)
    return R.from_quat(q)


hofte, bryst, hode = vri("Hips"), vri("Spine1"), vri("Head")
skulder = (P["LeftArm"] + P["RightArm"]) / 2
hender = glatt(((P["LeftHand"] + P["RightHand"]) / 2 - skulder) / arm)
flytt = glatt((P["Hips"] - P["Hips"][START]) / ben)

# Hvor langt hendene er kommet i buen: 0 er rett ned, 90 er vannrett bak, negativ etter treffet.
bue = np.degrees(np.unwrap(np.arctan2(hender[:, 2], -hender[:, 1])[START:SLUTT + 1]))
b_topp, b_treff, b_slutt = bue[TOPP - START], bue[TREFF - START], bue[-1]
print("bue", bue[0], b_topp, b_treff, b_slutt)


def kolle(fase, b):
    """Køllens vinkel i svingplanet når hendene er kommet til `b`: håndleddene knekker opp, og slippes sent."""
    if fase == 0:
        x, y = [bue[0], 18, 45, 90, b_topp], [0, 32, 92, 172, 246]
    elif fase == 1:
        x, y = [b_treff, 4, 22, 48, 80, 115, b_topp], [0, 42, 96, 152, 196, 230, 246]
    else:
        x, y = [b_slutt, -165, -130, -90, -58, -36, b_treff], [-292, -262, -212, -150, -92, -44, 0]
    x, i = np.unique(x, return_index=True)
    return float(PchipInterpolator(x, np.array(y)[i])(np.clip(b, x[0], x[-1])))


def rull(fi):
    """Underarmene ruller: slagflaten åpnes i baksvingen og lukkes etter treffet."""
    return float(np.sign(fi) * np.interp(abs(fi), [0, 20, 45, 90, 135, 170, 250, 300], [0, 4, 18, 52, 74, 84, 82, 74]))


ut = []
for fase, (a, b, n) in enumerate(((START, TOPP, ANTALL[0]), (TOPP, TREFF, ANTALL[1]), (TREFF, SLUTT, ANTALL[2]))):
    rader = []
    for t in np.linspace(a, b, n):
        t = int(round(t))
        fi = kolle(fase, bue[t - START])
        h = hender[t].copy()
        if fase == 2:
            # Hendene ender ved venstre øre, med køllen bak nakken.
            w = np.clip(((t - a) / (b - a) - 0.3) / 0.45, 0, 1)
            h += np.array([0.05, -0.2, 0.0]) * w * w * (3 - 2 * w)
        rad = [*hofte[t].as_rotvec(), *bryst[t].as_rotvec(), *hode[t].as_rotvec(), *flytt[t], *h, fi, rull(fi)]
        rader.append(rad)
    print(fase, [round(r[-2]) for r in rader])
    ut.append(rader)

linje = lambda r: "[" + ", ".join(repr(round(float(x), 3) + 0.0).removesuffix(".0") for x in r) + "]"
tekst = "// Laget av scripts/spiller/sving.py. Ikke rediger her.\n"
tekst += "// Hver rad: vridning av hofter, bryst og hode (akse ganger vinkel), hoftenes flytting (i beinlengder),\n// hendenes plass fra midt mellom skuldrene (i armlengder), køllens vinkel i svingplanet og hvor mye underarmene er rullet (grader).\n"
for n, r in zip(("BACK_KEYS", "DOWN_KEYS", "THROUGH_KEYS"), ut):
    tekst += f"export const {n}: readonly (readonly number[])[] = [\n" + "".join(f"  {linje(x)},\n" for x in r) + "];\n"
UT.write_text(tekst)
