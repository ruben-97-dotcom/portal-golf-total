"""
Lager de tre spillerne i banespillet (public/bane3d/spiller/*.glb). Kjøres for hånd når noe skal endres:

    python scripts/spiller/bygg.py <mappe med Rocketbox-filene> [man] [woman] [other]

Trenger bpy, numpy, scipy og pillow. Filene (.fbx og .tga for figurene i HENT) ligger på
github.com/microsoft/Microsoft-Rocketbox (MIT). Klærne lagres i gråtoner; fargene står i components/game/palette.ts.
"""
import sys
from pathlib import Path

import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).parent))
from figur import KEEP, Del, bilde, farge_i, kutt, les, lys, maske, myke_normaler, oy_ved, pakk, samle, skriv, tett_hull, webp  # noqa: E402

MAPPE = Path(sys.argv[1])
UT = Path(__file__).parents[2] / "public/bane3d/spiller"
HENT = {"m002": "Male_Adult_01", "m012": "Male_Adult_14", "m024": "Male_Adult_10", "m110": "Wood_Male_01", "f001": "Female_Adult_01", "f012": "Female_Adult_12", "f019": "Female_Adult_13", "f021": "Sports_Female_01", "f169": "Pilot_Female_02"}
B = {b: i for i, b in enumerate(KEEP)}
ease = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

MATERIALER = {
    "fast": {"ru": 0.75},
    "skjorte": {"ru": 0.92},
    "kant": {"ru": 0.92},
    "bukse": {"ru": 0.92, "to": True},
    "lue": {"ru": 0.9, "to": True},
    "luekant": {"ru": 0.9},
    "haar": {"ru": 0.8, "alfa": True},
}


class Verksted:
    """Bildene som er i bruk, og figurene de hører til."""

    def __init__(self):
        self.farge, self.normal, self.tett, self.figur, self.bein = {}, {}, {}, {}, {}
        self.gjort = set()

    def hent(self, id):
        if id not in self.figur:
            self.figur[id], self.bein[id] = les(MAPPE, HENT[id])
            for f in sorted(MAPPE.glob(f"{id}_*_color.tga")):
                k = f.name[: -len("_color.tga")]
                self.farge[k] = bilde(MAPPE, f"{k}_color")
                n = MAPPE / f"{k}_normal.tga"
                self.normal[k] = bilde(MAPPE, f"{k}_normal") if n.exists() else np.tile(np.array([0.5, 0.5, 1, 1], np.float32), (256, 256, 1))
        return self.figur[id].kopi()

    def endre(self, d: Del, fn):
        """Endrer bildet, bare der `d` henter farge. `fn` får utsnittet, masken og v-koordinaten, og gir ny farge."""
        k = d.kilde[0]
        a = self.farge[k]
        h, w = a.shape[:2]
        m = maske(d, (h, w))
        y, x = np.where(m)
        y0, y1, x0, x1 = max(y.min() - 60, 0), y.max() + 60, max(x.min() - 60, 0), x.max() + 60
        bit, mb = a[y0:y1, x0:x1], m[y0:y1, x0:x1]
        v = ((y0 + np.arange(bit.shape[0]) + 0.5) / h)[:, None] * np.ones((1, bit.shape[1]))
        ny = np.clip(fn(bit[..., :3].copy(), mb, v), 0, 1)
        bit[..., :3] = np.where(mb[..., None], ny, bit[..., :3])

    def graa(self, d: Del, midt=0.78, styrke=1.0, r=40, flat=0.85, lukk=0):
        """Stoffet i gråtoner med jevn lyshet, så det kan få hvilken som helst farge. `lukk` visker ut mørke striper."""

        def fn(a, m, _):
            L = lys(a)
            if lukk:
                L = nd.gaussian_filter(nd.grey_closing(np.where(m, L, 0), size=(lukk, lukk)), 1.2)
            w = nd.gaussian_filter(m.astype(np.float32), r) + 1e-3
            grunn = nd.gaussian_filter(L * m, r) / w
            L = L / (grunn**flat * L[m].mean() ** (1 - flat) + 1e-3)
            return np.clip(midt * (1 + (L - 1) * styrke), 0.1, 1)[..., None].repeat(3, -1)

        self.endre(d, fn)


def uskarp3(a, r):
    return nd.gaussian_filter(a, (r, r, 0))


def punkter(d: Del, n=7):
    """Tette punkter på flaten, ikke bare hjørnene."""
    k = np.array([(i, j, n - i - j) for i in range(n + 1) for j in range(n + 1 - i)]) / n
    return np.einsum("ij,tjk->tik", k, d.pos.reshape(-1, 3, 3)).reshape(-1, 3)


def omkrets(p, y, tykk=0.02):
    """Radien rundt punktene `p` i høyden `y`, som en funksjon av vinkelen."""
    p = p[np.abs(p[:, 1] - y) < tykk]
    c = np.array([p[:, 0].max() + p[:, 0].min(), p[:, 2].max() + p[:, 2].min()]) / 2
    a = np.arctan2(p[:, 2] - c[1], p[:, 0] - c[0])
    r = np.hypot(p[:, 0] - c[0], p[:, 2] - c[1])
    v = np.linspace(-np.pi, np.pi, 73)
    ut = np.array([r[np.abs((a - x + np.pi) % (2 * np.pi) - np.pi) < 0.12].max(initial=0) for x in v])
    return c, lambda q: np.interp((q + np.pi) % (2 * np.pi) - np.pi, v, ut)


def hanske(v: Verksted, d: Del, kant, ned=True):
    """Hvit skinnhanske. `kant` er hvor den slutter ved håndleddet, i v. `ned`: fingrene ligger lenger ned i bildet."""
    t = 1 if ned else -1

    def fn(a, m, y):
        L = lys(a)
        n = nd.gaussian_filter(L, 30) + 1e-3
        s = np.clip(0.88 * (1 + (L / n - 1) * 0.8), 0.3, 1)
        paa = ease(-0.002, 0.002, (y - kant) * t)[..., None]
        som = np.exp(-((((y - kant) * t - 0.006) / 0.0018) ** 2))[..., None]
        return a * (1 - paa) + np.stack([s, s, s * 0.98], -1) * (1 - 0.35 * som) * paa

    v.endre(d, fn)


def lysne_sko(v: Verksted, d: Del, gulv=0.35, topp=0.98):
    v.endre(d, lambda a, m, _: (gulv + (topp - gulv) * np.clip(lys(a) * 1.15, 0, 1) ** 0.6)[..., None].repeat(3, -1))


def caps(v: Verksted, bein, trekk=(0, 0, 0), skala=(1, 1, 1)):
    d = v.hent("m110")
    k = "m110_head"
    topp = d.velg(oy_ved(d, k, (0.6, 0.86))).merk("lue")
    skygge = d.velg(oy_ved(d, k, (0.16, 0.11), (0.83, 0.1))).merk("lue")
    if "caps" not in v.gjort:
        v.gjort.add("caps")
        for x in (topp, skygge):
            v.graa(x, 0.86, 0.3, r=9, flat=1)
            v.endre(x, lambda a, m, _: nd.gaussian_filter(a, (3, 3, 0)))
    c = samle([topp, skygge])
    s = v.bein["m110"]["Head"]
    c.pos = (c.pos - s) * skala + bein["Head"] + trekk
    c.wei[:] = 0
    c.wei[:, B["Head"]] = 1
    c.krone = np.arange(len(c.oy)) < len(topp.oy)
    return c


def under_hatt(d: Del, hatt: Del, inn=0.006, skjul=0.014, hele=False):
    """Tar bort hår og hodebunn som er gjemt under hatten, og trekker resten inn så det ikke stikker gjennom."""
    p = hatt.pos[np.repeat(hatt.krone, 3)]
    c = np.array([(p[:, 0].max() + p[:, 0].min()) / 2, p[:, 1].min() + 0.03, 0.0])
    retning = lambda q: np.arctan2(q[:, 2] - c[2], q[:, 0] - c[0])
    # Hvor langt ned hatten går, rundt hele hodet.
    a = np.linspace(-np.pi, np.pi, 73)
    kant = np.array([p[np.abs((retning(p) - x + np.pi) % (2 * np.pi) - np.pi) < 0.16][:, 1].min() for x in a])
    rand = np.interp(retning(d.pos), a, nd.gaussian_filter1d(kant, 1, mode="wrap"))
    r_h = np.linalg.norm(p - c, axis=1)
    q = d.pos - c
    r = np.linalg.norm(q, axis=1)
    avst, i = cKDTree((p - c) / r_h[:, None]).query(q / r[:, None], k=3)
    skall = (r_h[i] / (avst + 0.02)).sum(1) / (1 / (avst + 0.02)).sum(1)
    fram = (d.pos[:, 1] > rand - 0.004) & (r > skall - inn)
    d.pos[fram] = c + q[fram] / r[fram, None] * (skall[fram] - inn)[:, None]
    dypt = d.pos[:, 1] > rand + skjul
    ut = dypt.reshape(-1, 3).all(1)
    if hele:
        # En hårlokk som er halvt under hatten, tas helt bort.
        ut = np.isin(d.oy, np.unique(d.oy[dypt.reshape(-1, 3).any(1)]))
    return d.velg(~ut)


def ferdig(v: Verksted, navn, deler, bein, kv=82):
    d = samle(deler)
    foreldre = {b: None for b in KEEP}
    for b in KEEP:
        s = b[:2]
        n = b[2:]
        if b in ("Spine",):
            foreldre[b] = "Pelvis"
        elif b in ("Spine1", "Spine2"):
            foreldre[b] = {"Spine1": "Spine", "Spine2": "Spine1"}[b]
        elif b in ("Neck", "Head", "Hair"):
            foreldre[b] = {"Neck": "Spine2", "Head": "Neck", "Hair": "Head"}[b]
        elif b != "Pelvis":
            if n.startswith("Finger"):
                foreldre[b] = s + "Hand" if len(n) == 7 else s + n[:7] + ("1" if n[7] == "2" else "")
            else:
                foreldre[b] = {"Clavicle": "Spine2", "UpperArm": s + "Clavicle", "Forearm": s + "UpperArm", "Hand": s + "Forearm", "Thigh": "Pelvis", "Calf": s + "Thigh", "Foot": s + "Calf", "Toe0": s + "Foot"}[n]
    # Bare hestehalen har et eget bein for håret. Hos de andre ligger det ubrukt i hodet.
    bein = {b: bein.get(b, bein["Head"]) for b in KEEP}
    # Et ekstra bein midt på overarmen og underarmen tar vridningen, så håndleddet og skulderen ikke klemmes sammen.
    for s in ("L ", "R "):
        for a, b, ny in (("UpperArm", "Forearm", "UpperTwist"), ("Forearm", "Hand", "ForeTwist")):
            bein[s + ny] = bein[s + a] + 0.0
            foreldre[s + ny] = s + a
            t = bein[s + b] - bein[s + a]
            k = np.clip((d.pos - bein[s + a]) @ t / (t @ t), 0, 1)
            k = ease(0.1, 0.95, k)
            w = d.wei[:, B[s + a]].copy()
            d.wei[:, B[s + a]] = w * (1 - k)
            d.wei = np.concatenate([d.wei, (w * k)[:, None]], 1)
    bakke = d.pos[:, 1].min()
    d.pos[:, 1] -= bakke
    bein = {b: p - [0, bakke, 0] for b, p in bein.items()}
    los = ~(d.wei.sum(1) > 1e-6)
    if los.any():
        print("  uten bein", los.sum())
    F, N = pakk(d, v.farge, v.normal, v.tett)
    UT.mkdir(parents=True, exist_ok=True)
    skriv(UT / f"{navn}.glb", d, bein, foreldre, [webp(F, kv, True), webp(N, 80, False, 1024)], MATERIALER)


def putt_inn(skjorte: Del, bukse: Del, belte_topp, slutt):
    """Stikker skjorta ned i buksa: under beltet trekkes den inn, og resten tas bort."""
    _, skjorte = kutt(skjorte, skjorte.pos[:, 1], slutt)
    for y in (belte_topp, belte_topp + 0.03, belte_topp + 0.06):
        skjorte = samle(kutt(skjorte, skjorte.pos[:, 1], y))
    c, r = omkrets(punkter(bukse), belte_topp - 0.012, 0.02)
    p = skjorte.pos
    a = np.arctan2(p[:, 2] - c[1], p[:, 0] - c[0])
    n = np.hypot(p[:, 0] - c[0], p[:, 2] - c[1])
    k = 1 - ease(belte_topp - 0.004, belte_topp + 0.075, p[:, 1])
    # Litt pose over beltet, så inn.
    inne = np.min([r(a + s) for s in (-0.12, -0.06, 0, 0.06, 0.12)], 0)
    maal = np.minimum(n, inne - 0.007)
    ny = n * (1 - k) + maal * k
    p[:, 0] = c[0] + (p[:, 0] - c[0]) * ny / n
    p[:, 2] = c[1] + (p[:, 2] - c[1]) * ny / n
    # Nederst følger skjorta buksa, ikke ryggen, så den blir under beltet når man bøyer seg.
    _, i = cKDTree(bukse.pos).query(p)
    w = 1 - ease(belte_topp - 0.002, belte_topp + 0.05, p[:, 1])[:, None]
    skjorte.wei = skjorte.wei * (1 - w) + bukse.wei[i] * w
    myke_normaler(skjorte, p[:, 1] < belte_topp + 0.1)
    return skjorte


def i_hoftene(belte: Del, bukse: Del, topp):
    """Beltet og linningen følger bare hoftene, så de ikke glir fra hverandre når ryggen bøyes."""
    fast = np.eye(len(KEEP))[B["Pelvis"]]
    belte.wei[:] = fast
    w = ease(topp - 0.12, topp - 0.045, bukse.pos[:, 1])[:, None]
    bukse.wei = bukse.wei * (1 - w) + fast * w


def ansikt(d: Del, k):
    """Hodet uten tenner og tunge, som aldri synes."""
    ut = np.array([x == k for x in d.kilde])
    for o in np.unique(d.oy[ut]):
        m = d.oy == o
        u = d.uv[np.repeat(m, 3)]
        if m.sum() < 200 and u[:, 0].max() < 0.2 and u[:, 1].min() > 0.55:
            ut &= ~m
    return d.velg(ut)


def lokker(d: Del, k):
    """Hårlokkene. Hver lokk ligger dobbelt i figuren; her holder det med én, tegnet fra begge sider."""
    h = d.velg(np.array([x == k for x in d.kilde])).merk("haar")
    _, en = np.unique(np.round(np.sort(h.pos.reshape(-1, 3, 3), 1), 4).reshape(-1, 9), axis=0, return_index=True)
    return h.velg(np.isin(np.arange(len(h.oy)), en))


def mann(v: Verksted):
    d = v.hent("m002")
    bein = v.bein["m002"]
    k = "m002_body"
    overdel = d.velg(oy_ved(d, k, (0.5, 0.45), (0.145, 0.52), (0.855, 0.52), (0.505, 0.875)))
    brun = lys(farge_i(uskarp3(v.farge[k], 6), overdel)) < 0.33
    krage = overdel.velg(brun & (overdel.midt[:, 1] > 1.4)).merk("kant")
    torso = overdel.velg(~(brun & (overdel.midt[:, 1] > 1.4))).merk("skjorte")
    v.graa(torso, 0.8, 1.3, r=30, lukk=23)
    v.graa(krage, 0.85, 0.7, r=14, flat=1)
    armer = d.velg(oy_ved(d, k, (0.13, 0.8), (0.87, 0.8)))
    hanske(v, d.velg(oy_ved(d, k, (0.87, 0.8))), 0.875)
    sko = d.velg(oy_ved(d, k, (0.7, 0.92), (0.3, 0.92), (0.73, 0.79), (0.27, 0.79)))
    lysne_sko(v, sko, 0.3)
    b = v.hent("m012")
    bukse = b.velg(oy_ved(b, "m012_body", (0.14, 0.215), (0.86, 0.215)))
    belte, bukse = kutt(bukse, bukse.uv[:, 1], 0.0262)
    bukse.merk("bukse")
    v.graa(bukse, 0.8, 1.0, r=60)
    topp = belte.pos[:, 1].max()
    i_hoftene(belte, bukse, topp)
    torso = putt_inn(torso, samle([belte, bukse]), topp - 0.015, topp - 0.045)
    hatt = caps(v, bein, (-0.002, 0.003, 0), (1.05, 1.04, 1.06))
    hode = under_hatt(ansikt(d, "m002_head"), hatt)
    haar = under_hatt(lokker(d, "m002_opacity"), hatt, hele=True)
    v.tett.update({"m002_body": 0.5, "m012_body": 0.42, "m002_head": 0.5, "m110_head": 0.35, "m002_opacity": 0.35})
    ferdig(v, "man", [torso, krage, armer, sko, belte, bukse, hode, haar, hatt], bein)


def skjort(kropp: Del, belte: Del, topp, bunn, vidde=0.035, legg=22):
    """Golfskjørt med legg, formet etter hoftene. Beinvektene følger lårene nedover."""
    ny, nv = 176, 15
    hoyder = topp + (bunn - topp) * np.r_[0, np.linspace(0, 1, nv - 1) ** 0.9]
    a = np.linspace(-np.pi, np.pi, ny + 1)
    # Tverrsnittet av hoftene fylt ut til en konveks form, så skjørtet spenner over mellomrommet mellom lårene.
    ringer = []
    alle = punkter(kropp)
    forrige = None
    for y in hoyder:
        c, r = omkrets(alle, y, 0.02)
        c = np.array([c[0], 0.0])
        ret = np.stack([np.cos(a), np.sin(a)], -1)
        punkt = alle[np.abs(alle[:, 1] - y) < 0.02][:, [0, 2]] - c
        stotte = (punkt @ ret.T).max(0)
        # Støttefunksjonen gir den konvekse omkretsen.
        rad = np.min([stotte[(np.arange(ny + 1) + s) % ny] / max(np.cos(s * 2 * np.pi / ny), 0.2) for s in range(-24, 25)], 0)
        rad = nd.gaussian_filter1d(rad[:-1], 3, mode="wrap")
        rad = np.append(rad, rad[0])
        if forrige is not None:
            rad = np.maximum(rad, forrige[1] - 0.001)
        forrige = (c, rad)
        ringer.append((c, rad))
    P = np.zeros((nv, ny + 1, 3))
    U = np.zeros((nv, ny + 1, 2))
    s = np.linspace(0, 1, nv)
    cb, rb = omkrets(punkter(belte), topp + 0.02, 0.02)
    for i, (c, rad) in enumerate(ringer):
        ned = s[i]
        # Legg: skarpe folder på sidene og bak, glatt foran.
        fase = (a / (2 * np.pi) * legg) % 1
        sagtann = np.where(fase < 0.82, fase / 0.82, (1 - fase) / 0.18) - 0.5
        glatt = 0.25 + 0.75 * ease(0.35, 0.8, np.abs(a) / np.pi * 2)
        r = rad + 0.006 + vidde * ned**1.2 + sagtann * 0.011 * ease(0.12, 0.6, ned) * glatt
        y = hoyder[i]
        if i == 0:
            # Øverst går stoffet inn under beltet.
            c, r, y = cb, rb(a) - 0.006, topp + 0.03
        P[i] = np.stack([c[0] + np.cos(a) * r, np.full(ny + 1, y), c[1] + np.sin(a) * r], -1)
        U[i] = np.stack([0.01 + 0.98 * (a + np.pi) / (2 * np.pi), np.full(ny + 1, 0.01 + 0.98 * ned)], -1)
    W = np.zeros((nv, ny + 1, len(KEEP)))
    for i in range(nv):
        # Venstre side er mot -z.
        venstre = ease(-0.075, 0.075, -P[i, :, 2])
        laar = 0.9 * ease(0.0, 0.85, s[i]) ** 0.8
        W[i, :, B["Pelvis"]] = 1 - laar
        W[i, :, B["L Thigh"]] = laar * venstre
        W[i, :, B["R Thigh"]] = laar * (1 - venstre)
    q = []
    for i in range(nv - 1):
        for j in range(ny):
            q += [((i, j), (i, j + 1), (i + 1, j)), ((i, j + 1), (i + 1, j + 1), (i + 1, j))]
    ix = np.array(q).reshape(-1, 2)
    pos = P[ix[:, 0], ix[:, 1]]
    n = len(pos) // 3
    d = Del(pos, np.zeros_like(pos), U[ix[:, 0], ix[:, 1]], W[ix[:, 0], ix[:, 1]], np.full(n, "skjort", object), np.full(n, "skjort", object), np.full(n, "bukse", object))
    # Normalene skal peke ut.
    t = d.pos.reshape(-1, 3, 3)
    ut = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    if (ut[:, [0, 2]] * t.mean(1)[:, [0, 2]]).sum() < 0:
        for f in ("pos", "uv", "wei"):
            x = getattr(d, f)
            setattr(d, f, x.reshape(-1, 3, x.shape[-1])[:, ::-1].reshape(-1, x.shape[-1]).copy())
    myke_normaler(d)
    return d


def skjort_stoff(v: Verksted, legg=22):
    """Vevd stoff med folder, søm nederst og linning øverst."""
    h, w = 512, 2048
    y, x = np.mgrid[0:h, 0:w]
    ned, a = (y / h - 0.01) / 0.98, (x / w - 0.01) / 0.98
    sloer = np.random.default_rng(3).normal(size=(h, w))
    vev = nd.gaussian_filter(sloer, (0.6, 2)) + nd.gaussian_filter(sloer.T[:h, :w] if h == w else sloer[:, ::-1], (2, 0.6))
    boelge = nd.gaussian_filter(sloer, (60, 14))
    boelge /= np.abs(boelge).max()
    fase = (a * legg + 0.5 * (legg % 2)) % 1
    sagtann = np.where(fase < 0.82, fase / 0.82, (1 - fase) / 0.18)
    glatt = 0.25 + 0.75 * ease(0.35, 0.8, np.abs(a - 0.5) * 4)
    styrke = ease(0.1, 0.5, ned) * glatt
    H = sagtann * styrke * 6 + boelge * 5 + vev * 0.35
    L = 0.8 - 0.2 * np.exp(-(((fase - 0.95) / 0.06) ** 2)) * styrke + 0.05 * boelge + 0.03 * vev
    for y0, k in ((0.93, 0.22), (0.075, 0.3), (0.985, 0.25)):
        linje = np.exp(-(((ned - y0) / 0.004) ** 2))
        L -= linje * k * (0.6 + 0.4 * (np.sin(x * 0.9) > 0))
        H -= linje * 2
    gy, gx = np.gradient(nd.gaussian_filter(H, 0.8))
    n = np.stack([-gx * 0.9, gy * 0.9, np.ones_like(gx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    en = np.ones((h, w, 1))
    v.farge["skjort"] = np.concatenate([np.clip(L, 0, 1)[..., None].repeat(3, -1), en], -1).astype(np.float32)
    v.normal["skjort"] = np.concatenate([n * 0.5 + 0.5, en], -1).astype(np.float32)


def kvinne(v: Verksted):
    f = v.hent("f001")
    bein = v.bein["f001"]
    s = v.hent("f169")
    k = "f169_body"
    skjorte = s.velg(oy_ved(s, k, (0.5, 0.465), (0.505, 0.8), (0.18, 0.495), (0.82, 0.495))).merk("skjorte")
    v.graa(skjorte, 0.82, 1.6, r=40)
    glatt_ut(v, k, (0.36, 0.515, 0.488, 0.69), (0.522, 0.515, 0.65, 0.69))
    glatt_form(skjorte, (0.385, 0.525, 0.485, 0.64), (0.52, 0.525, 0.61, 0.64))
    skjorte = tett_hull(skjorte)
    linning = s.velg(oy_ved(s, k, (0.155, 0.77), (0.845, 0.77)))
    belte, _ = kutt(linning, linning.uv[:, 1], 0.5735)
    kropp = v.hent("f021")
    b = "f021_body"
    armer = kropp.velg(oy_ved(kropp, b, (0.5, 0.32)))
    _, armer = kutt(armer, np.abs(armer.pos[:, 2]), 0.2)
    hender = kropp.velg(oy_ved(kropp, b, (0.09, 0.125), (0.91, 0.125)))
    venstre = hender.velg(hender.midt[:, 2] < 0)
    hanske(v, venstre, 0.205, ned=False)
    ben = kropp.velg(oy_ved(kropp, b, (0.155, 0.765), (0.845, 0.765)))
    # Under skjørtet er det ingen lår, så de ikke kan stikke ut gjennom stoffet når man bøyer seg.
    ben, _ = kutt(ben, ben.pos[:, 1], 0.735)
    # Underbuksa er mørk, som i et golfskjørt.
    v.endre(ben, lambda a, m, _: np.where(((a[..., 0] - a[..., 1] > 0.3) & (a[..., 2] > a[..., 1] + 0.05))[..., None], 0.12, a))
    c = v.hent("f012")
    sko = c.velg(oy_ved(c, "f012_body", (0.76, 0.18), (0.24, 0.18), (0.72, 0.07), (0.28, 0.07), (0.785, 0.055), (0.215, 0.055), (0.775, 0.26), (0.225, 0.26)))
    lysne_sko(v, sko, 0.6)
    sokk(v, ben, 0.17)
    topp = belte.pos[:, 1].max()
    i_hoftene(belte, belte, topp)
    skjorte = putt_inn(skjorte, belte, topp - 0.012, topp - 0.04)
    nede = belte.pos[:, 1].min()
    sk = skjort(kropp.velg((np.abs(kropp.midt[:, 2]) < 0.25) & (kropp.midt[:, 1] < 1.1)), belte, nede - 0.002, 0.655)
    skjort_stoff(v)
    hatt = caps(v, bein, (0.002, 0.004, 0), (1.02, 1.02, 1.03))
    hode = under_hatt(ansikt(f, "f001_head"), hatt)
    haar = under_hatt(lokker(f, "f001_opacity"), hatt, hele=False)
    # Hestehalen henger i et eget bein, så den faller ned på ryggen når hodet bøyes.
    bein["Hair"] = bein["Head"] + [-0.095, 0.135, 0]
    for x in (hode, haar):
        q = x.pos - bein["Hair"]
        w = ease(0.005, -0.012, q[:, 0]) * ease(0.0, 0.04, np.hypot(q[:, 0], q[:, 1]))
        x.wei *= (1 - w)[:, None]
        x.wei[:, B["Hair"]] = w
    v.tett.update({"f001_head": 0.5, "f001_opacity": 0.35, "f169_body": 0.5, "f021_body": 0.4, "f012_body": 0.5, "skjort": 0.4, "m110_head": 0.35})
    ferdig(v, "woman", [skjorte, belte, armer, hender, ben, sk, sko, hode, haar, hatt], bein)


def som_hud(v: Verksted, d: Del, fra, til):
    """Gir huden i `d` samme tone som ansiktet: flytter snittet og spredningen i hver farge."""
    a, b = np.array(fra), np.array(til)
    v.endre(d, lambda x, m, _: b * (np.maximum(x, 0.001) / a) ** 0.9)


def boettehatt(v: Verksted, bein, r=0.102, h=0.09, trekk=(0, 0, 0)):
    """Bøttehatt: krone med flat topp og en brem som heller ned, sydd i ringer."""
    # Tverrsnittet ovenfra: radius, høyde, og hvor det ligger i bildet.
    snitt = [(0.0, h), (0.35, h), (0.68, h - 0.002), (0.8, h - 0.006), (0.88, h - 0.018), (0.93, h * 0.6), (0.98, h * 0.3), (1.01, 0.012), (1.02, 0.0)]
    brem = [(1.05, -0.005), (1.16, -0.013), (1.28, -0.022), (1.4, -0.032), (1.415, -0.036), (1.4, -0.037), (1.26, -0.025), (1.1, -0.014), (0.995, -0.004)]
    P = np.array(snitt + brem)
    n = 48
    a = np.linspace(-np.pi, np.pi, n + 1)
    nv = len(P)
    lengde = np.r_[0, np.cumsum(np.hypot(np.diff(P[:, 0] * r), np.diff(P[:, 1])))]
    lengde /= lengde[-1]
    # Ujevn form, som myk bomull.
    slak = 0.004 * np.sin(3 * a + 0.7) + 0.003 * np.sin(5 * a + 2.1)
    pos = np.zeros((nv, n + 1, 3))
    uv = np.zeros((nv, n + 1, 2))
    for i, (rr, y) in enumerate(P):
        ute = ease(1.0, 1.4, rr)
        hoy = y + slak * ute * 2.2 - 0.008 * ute * np.abs(np.sin(a)) ** 2 + (0.0025 * np.sin(4 * a + 1) if i > 2 else 0)
        rad = rr * r * (1 + slak * 3 * ease(0.3, 1, rr))
        pos[i] = np.stack([np.cos(a) * rad * 1.1, hoy, np.sin(a) * rad * 0.96], -1)
        uv[i] = np.stack([0.01 + 0.98 * (a / (2 * np.pi) + 0.5), 0.01 + 0.98 * np.full(n + 1, lengde[i])], -1)
    q = []
    for i in range(nv - 1):
        for j in range(n):
            if i:
                q.append(((i, j), (i, j + 1), (i + 1, j)))
            q.append(((i, j + 1), (i + 1, j + 1), (i + 1, j)))
    ix = np.array(q).reshape(-1, 2)
    p = pos[ix[:, 0], ix[:, 1]]
    m = len(p) // 3
    W = np.zeros((len(p), len(KEEP)))
    W[:, B["Head"]] = 1
    d = Del(p, np.zeros_like(p), uv[ix[:, 0], ix[:, 1]], W, np.full(m, "hatt", object), np.full(m, "hatt", object), np.full(m, "lue", object))
    t = d.pos.reshape(-1, 3, 3)
    if np.cross(t[0, 1] - t[0, 0], t[0, 2] - t[0, 0])[1] < 0:
        d.pos = t[:, ::-1].reshape(-1, 3).copy()
        d.uv = d.uv.reshape(-1, 3, 2)[:, ::-1].reshape(-1, 2).copy()
    myke_normaler(d)
    # Framover-hellende, som en hatt på et hode.
    v0 = np.deg2rad(-3)
    R = np.array([[np.cos(v0), -np.sin(v0), 0], [np.sin(v0), np.cos(v0), 0], [0, 0, 1]])
    d.pos, d.nor = d.pos @ R.T + bein["Head"] + trekk, d.nor @ R.T
    rad = ix.reshape(-1, 3, 2)[:, :, 0].max(1)
    d.krone = rad <= len(snitt)
    d.mat[(rad == len(snitt) - 2) | (rad == len(snitt) - 1)] = "luekant"
    H, w = 512, 1024
    y, x = np.mgrid[0:H, 0:w]
    s = np.random.default_rng(5).normal(size=(H, w))
    vev = nd.gaussian_filter(s, (0.5, 1.6)) + nd.gaussian_filter(s[:, ::-1], (1.6, 0.5))
    bolge = nd.gaussian_filter(s, 22)
    bolge /= np.abs(bolge).max()
    L, G = 0.86 + 0.02 * vev + 0.05 * bolge, vev * 0.3 + bolge * 5
    # Stikninger i bremmen og rundt krona.
    start = lengde[len(snitt)]
    for c in [lengde[4], *np.linspace(start + 0.03, lengde[len(snitt) + 3] - 0.01, 6)]:
        l = np.exp(-((((y / H - 0.01) / 0.98 - c) / 0.0032) ** 2))
        L -= l * 0.16 * (0.55 + 0.45 * (np.sin(x * 0.8) > 0))
        G -= l * 2.2
    gy, gx = np.gradient(nd.gaussian_filter(G, 0.7))
    nn = np.stack([-gx, gy, np.ones_like(gx)], -1)
    nn /= np.linalg.norm(nn, axis=-1, keepdims=True)
    en = np.ones((H, w, 1))
    v.farge["hatt"] = np.concatenate([np.clip(L, 0, 1)[..., None].repeat(3, -1), en], -1).astype(np.float32)
    v.normal["hatt"] = np.concatenate([nn * 0.5 + 0.5, en], -1).astype(np.float32)
    return d


def annet(v: Verksted):
    d = v.hent("m024")
    bein = v.bein["m024"]
    k = "m024_body"
    jakke = d.velg(oy_ved(d, k, (0.5, 0.44), (0.855, 0.635), (0.14, 0.635), (0.57, 0.88), (0.43, 0.88), (0.575, 0.915), (0.425, 0.915))).merk("skjorte")
    v.graa(jakke, 0.7, 1.5, r=60, flat=0.8)
    bukse = d.velg(oy_ved(d, k, (0.14, 0.235), (0.86, 0.235))).merk("bukse")
    v.graa(bukse, 0.78, 1.0, r=60)
    hender = d.velg(oy_ved(d, k, (0.885, 0.925), (0.115, 0.925)))
    som_hud(v, hender, (0.93, 0.68, 0.47), (0.86, 0.65, 0.52))
    hanske(v, hender.velg(hender.midt[:, 2] < 0), 0.885)
    sko = d.velg(oy_ved(d, k, (0.7, 0.92), (0.3, 0.92), (0.73, 0.79), (0.27, 0.79)))
    lysne_sko(v, sko, 0.35)
    f = v.hent("f019")
    f.pos += bein["Head"] - v.bein["f019"]["Head"]
    hatt = boettehatt(v, bein, trekk=(0.005, 0.135, 0))
    hode = under_hatt(ansikt(f, "f019_head"), hatt)
    # Halsen er smalere enn kragen, så den ikke stikker ut gjennom jakka.
    h = hode.pos
    lav = ease(0.02, -0.04, h[:, 1] - bein["Neck"][1])
    h[:, 2] = np.where(np.abs(h[:, 2]) > 0.045, np.sign(h[:, 2]) * (0.045 + (np.abs(h[:, 2]) - 0.045) * (1 - 0.8 * lav)), h[:, 2])
    haar = under_hatt(lokker(f, "f019_opacity"), hatt, hele=True)
    v.tett.update({"m024_body": 0.5, "f019_head": 0.5, "f019_opacity": 0.35, "hatt": 0.6})
    ferdig(v, "other", [jakke, bukse, hender, sko, hode, haar, hatt], bein)


def glatt_form(d: Del, *felt, runder=25):
    """Jevner ut formen i rutene, der lommer og klaffer er bygd ut."""
    _, i = np.unique(np.round(d.pos, 4), axis=0, return_inverse=True)
    i = i.reshape(-1)
    n = i.max() + 1
    inne = np.zeros(len(d.pos), bool)
    for u0, v0, u1, v1 in felt:
        inne |= (d.uv[:, 0] > u0) & (d.uv[:, 0] < u1) & (d.uv[:, 1] > v0) & (d.uv[:, 1] < v1)
    fri = np.bincount(i, inne, n) > 0
    t = i.reshape(-1, 3)
    a, c = np.concatenate([t, t]), np.concatenate([np.roll(t, 1, 1), np.roll(t, 2, 1)])
    P = np.zeros((n, 3))
    P[i] = d.pos
    vekt = np.maximum(np.bincount(a.reshape(-1), minlength=n), 1)
    for _ in range(runder):
        snitt = np.stack([np.bincount(a.reshape(-1), P[c.reshape(-1), k], n) for k in range(3)], -1) / vekt[:, None]
        P[fri] = P[fri] * 0.4 + snitt[fri] * 0.6
    d.pos = P[i]
    myke_normaler(d, fri[i])


def glatt_ut(v: Verksted, k, *felt):
    """Visker ut lommer og knapper: jevn farge og flat overflate i rutene."""
    for bilde_, flatt in ((v.farge, None), (v.normal, (0.5, 0.5, 1))):
        a = bilde_[k]
        h, w = a.shape[:2]
        m = np.zeros((h, w), np.float32)
        for u0, v0, u1, v1 in felt:
            m[int(v0 * h) : int(v1 * h), int(u0 * w) : int(u1 * w)] = 1
        m = nd.gaussian_filter(m, 7)[..., None]
        ny = nd.gaussian_filter(a[..., :3], (34, 34, 0)) if flatt is None else np.array(flatt, np.float32)
        a[..., :3] = a[..., :3] * (1 - m) + ny * m


def sokk(v: Verksted, ben: Del, hoyde):
    """Hvit ankelsokk: farger beinet under `hoyde`."""
    nede = ben.velg((ben.pos[:, 1].reshape(-1, 3) < hoyde + 0.03).any(1))
    p, u = nede.pos[:, 1], nede.uv[:, 1]
    # Høyden er nær en rett linje i v her.
    a, c = np.polyfit(u, p, 1)

    def fn(x, m, y):
        h = a * y + c
        paa = ease(hoyde + 0.002, hoyde - 0.002, h)[..., None]
        rib = 0.9 + 0.03 * np.sin(np.arange(x.shape[1]) * 0.9)[None, :, None] - 0.12 * np.exp(-(((h - hoyde + 0.016) / 0.0015) ** 2))[..., None]
        return x * (1 - paa) + rib * paa

    v.endre(ben, fn)


if __name__ == "__main__":
    v = Verksted()
    lag = {"man": mann, "woman": kvinne, "other": annet}
    for n in sys.argv[2:] or lag:
        print(n)
        lag[n](v)
