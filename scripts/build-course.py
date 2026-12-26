"""
Pakker en 3D-bane til banespillet i Clubkey (public/bane3d/<bane>/). Kjøres én gang per bane, for hånd:

    python3 scripts/build-course.py <mappe med bane3d-filene> <navn på banen der> <mappe i public/bane3d>
    python3 scripts/build-course.py ../bane3d haugaland haugaland

Trenger numpy og Pillow, og Node (leser baner.js). Formatet leses av lib/domain/course/course.ts.
Koordinater: x = øst, z = sør, meter fra midten av banen. Høyder i meter over nullpunktet.
"""
import base64, json, subprocess, sys, zlib
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

kilde, navn, ut = Path(sys.argv[1]).resolve(), sys.argv[2], Path("public/bane3d") / sys.argv[3]
ut.mkdir(parents=True, exist_ok=True)
D = json.loads(subprocess.check_output(["node", "-e", "global.window={};require(process.argv[1]);process.stdout.write(JSON.stringify(window.BANER[process.argv[2]]))", str(kilde / "baner.js"), navn]))
J = json.loads((kilde / f"{navn}.json").read_text())
KX, KY = D.get("kx", 0.5764), 1.1132
x0, y0, x1, y1 = D["bounds"]
W, H = (x1 - x0) * KX, (y1 - y0) * KY
til_meter = lambda p: [(p[0] - (x0 + x1) / 2) * KX, -(p[1] - (y0 + y1) / 2) * KY]
bilde = lambda n: Image.open(kilde / f"{navn}-{n}").convert("RGB")
rng = np.random.default_rng(7)


def flate(kart, x, z):
    h, w = kart.shape
    return kart[np.clip(((z / H + 0.5) * h).astype(int), 0, h - 1), np.clip(((x / W + 0.5) * w).astype(int), 0, w - 1)]


def myk(kart, w, h):
    return np.asarray(Image.fromarray(kart).resize((w, h), Image.BILINEAR), dtype=np.float32) / 255


# --- vannflatene
vann = [([[round(a, 1), round(b, 1)] for a, b in p], y - D["z0"] - 0.12) for p, y in zip(D["wa"], D["wy"])]
sjo = [([[round(a, 1), round(b, 1)] for a, b in q["p"]], q["y"] - D["z0"] - 0.12, q["h"]) for q in J.get("sj", []) if max(abs(a) for p in q["p"] for a in p) < 3200]

# --- høydene, 2 meter mellom punktene, rad 0 i nord. Bunkerne og vannet er senket litt.
maske, skog = np.asarray(bilde("maske.webp")), np.asarray(bilde("skog.webp"))
d = np.asarray(bilde("dtm.png")).astype(np.int32)
hoyde = (((d[..., 0] << 8) | d[..., 1]) - 1000) / 100 - D["z0"]
hoyde = hoyde[::-1]
gy, gx = hoyde.shape
trinn = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
hoyde = hoyde - trinn(0.35, 0.9, myk(skog[..., 2], gx, gy)) * 0.9 - trinn(0.4, 0.9, myk(maske[..., 1], gx, gy)) * 0.35
CM = 2
h16 = np.round(hoyde * 100 / CM).astype(np.int32)
delta = np.diff(h16, axis=1, prepend=0)
delta[1:, 0] = np.diff(h16[:, 0])
hbytes = delta.astype("<i2").tobytes()

# --- underlaget, 1 meter per rute: 0 rough, 1 semirough, 2 fairway, 3 green, 4 tee, 5 bunker, 6 vann, 7 vei, 8 skogbunn
sw, sh = round(W), round(H)
R, G, B = (myk(maske[..., k], sw, sh) for k in range(3))
S = np.zeros((sh, sw), np.uint8)
S[myk(skog[..., 0], sw, sh) > 0.55] = 8
S[B > 0.27] = 7
S[R > 0.17] = 1
S[R > 0.5] = 2
S[R > 0.83] = 3
yy, xx = np.mgrid[0:sh, 0:sw]
X, Z = (xx + 0.5) / sw * W - W / 2, (yy + 0.5) / sh * H - H / 2
for hull in D["ts"].values():
    for tx, tz in hull:
        S[np.hypot(X - tx, Z - tz) < 5] = 4
S[G > 0.5] = 5
v = Image.new("L", (sw, sh))
for p, _ in vann + [(p, y) for p, y, _ in sjo]:
    ImageDraw.Draw(v).polygon([((a / W + 0.5) * sw, (b / H + 0.5) * sh) for a, b in p], fill=255)
for _, _, hull in sjo:
    for p in hull:
        ImageDraw.Draw(v).polygon([((a / W + 0.5) * sw, (b / H + 0.5) * sh) for a, b in p], fill=0)
S[(np.asarray(v) > 0) & (S != 3) & (S != 4)] = 6

# --- trærne: plass og høyde fra laserdata. Arten er 0–11 i traer.webp.
HOYDE = np.array([12.67, 9.79, 14.32, 11.19, 11.72, 10.15, 10.44, 3.29, 11.12, 9.28, 9.09, 2.65])
rad = np.asarray(bilde("trees.png")).reshape(-1)[: D["nt"] * 6].astype(np.int32)
t = rad.reshape(-1, 6)
tx, tz = ((t[:, 0] << 8) | t[:, 1]) / 65535 * W - W / 2, ((t[:, 2] << 8) | t[:, 3]) / 65535 * H - H / 2
th, kode = np.maximum(1.6, t[:, 4] / 5), t[:, 5] & 3
ok = (flate(skog[..., 2], tx, tz) < 102) & (flate(maske[..., 0], tx, tz) < 60) & (flate(maske[..., 1], tx, tz) < 60) & (flate(maske[..., 2], tx, tz) < 110)
tx, tz, th, kode = tx[ok], tz[ok], th[ok], kode[ok]
# Laserdataene har noen trær midt i utslagene (målt høyde, ikke hva klubben har ryddet). De som ville stoppet et vanlig slag, tas bort.
ryddet = np.zeros(len(tx), bool)
for hull in D["holes"]:
    linje = np.array(D["hp"][str(hull[0])], float)
    for tee in D["ts"][str(hull[0])]:
        tee = np.array(tee, float)
        mal = linje[1] if np.hypot(*(linje[1] - tee)) > 60 else linje[-1]
        lengde = np.hypot(*(mal - tee))
        r = (mal - tee) / lengde
        fram = (tx - tee[0]) * r[0] + (tz - tee[1]) * r[1]
        side = np.abs((tz - tee[1]) * r[0] - (tx - tee[0]) * r[1])
        ryddet |= (fram > -3) & (fram < min(130, lengde)) & (side < 5 + fram * 0.07) & (th > 1.5 + fram * 0.13)
print(int(ryddet.sum()), "trær ryddet foran utslagene")
tx, tz, th, kode = tx[~ryddet], tz[~ryddet], th[~ryddet], kode[~ryddet]
i16 = lambda s: np.frombuffer(base64.b64decode(s), "<i2").astype(np.float64)
f = i16(J["tr"]).reshape(-1, 3) / 8
f = f[(np.abs(f).max(axis=1) < 2200) & ((np.abs(f[:, 0]) > W / 2) | (np.abs(f[:, 1]) > H / 2))]
fkode = np.where((f[:, 2] >= 9) & (np.sin(f[:, 0] * 0.011) + np.sin(f[:, 1] * 0.013) > 0.35), 1, 0)
tx, tz, th, kode = np.r_[tx, f[:, 0]], np.r_[tz, f[:, 1]], np.r_[th, np.clip(f[:, 2], 3, 24)], np.r_[kode, fkode]
q = rng.random(len(tx))
art = np.select([kode == 1, kode == 2, th < 4.4], [np.where(q < 0.62, 0, 1), np.where(q < 0.5, 2, 3), 7], np.where(q < 0.36, 4, np.where(q < 0.68, 5, 6)))
skala = th / HOYDE[art]
bredde = np.where(art == 7, 1.05, np.where(art < 2, 1.15, 1.24)) * (0.9 + rng.random(len(tx)) * 0.3) * np.clip(1 / skala, 0.6, 1.9) ** 0.28
trer = b"".join([np.round(tx * 10).astype("<i2").tobytes(), np.round(tz * 10).astype("<i2").tobytes(), np.round(np.clip(th * 8, 0, 255)).astype(np.uint8).tobytes(),
                 art.astype(np.uint8).tobytes(), rng.integers(0, 256, len(tx)).astype(np.uint8).tobytes(), np.round(np.clip(bredde * 100, 0, 255)).astype(np.uint8).tobytes()])

# --- landskapet rundt, 3 km ut
n, r = J["n"], J["r"]
fjern = i16(J["z"]).reshape(n, n) / 20
steg = 2 * r / (n - 1)
k = round(3000 / steg)
m = (n - 1) // 2
fjern = fjern[m - k : m + k + 1, m - k : m + k + 1]
fjern = np.where(fjern < 0.55, -4, fjern) - D["z0"]

hoder = {
    "w": round(W, 3), "h": round(H, 3), "gx": gx, "gy": gy, "cm": CM, "sw": sw, "sh": sh, "trees": len(tx), "far": {"n": 2 * k + 1, "r": k * steg}, "sea": 0.35 - D["z0"],
    "tees": [t[0] for t in D["tees"]],
    "holes": [{"n": h[0], "par": h[1], "index": h[2], "length": h[3], "line": D["hp"][str(h[0])], "tee": D["ts"][str(h[0])], "green": J["g"][str(h[0])]} for h in D["holes"]],
    "water": [{"p": p, "y": round(y, 2)} for p, y in vann] + [{"p": p, "y": round(y, 2), "holes": hl} for p, y, hl in sjo],
    "houses": D["b"], "blocks": D["ob"], "clubhouse": D["club"],
}
hode = json.dumps(hoder, separators=(",", ":"), ensure_ascii=False).encode()
hode += b" " * (-len(hode) % 4)
raa = len(hode).to_bytes(4, "little") + hode + hbytes + S.tobytes() + (b"\0" if S.size % 2 else b"") + np.round(fjern * 20).astype("<i2").tobytes() + trer
(ut / "bane.bin").write_bytes(zlib.compress(raa, 9))

# --- bakken ovenfra, med skyggen under trærne tegnet inn
bw, bh = 1466, 2048
bakke = bilde("farge.webp").resize((bw, bh), Image.LANCZOS)
skygge = Image.new("L", (bw * 2, bh * 2))
tegn = ImageDraw.Draw(skygge)
for a, b, hh, w in zip(tx, tz, th, bredde):
    if abs(a) < W / 2 and abs(b) < H / 2:
        cx, cy, rr = (a / W + 0.5) * bw * 2, (b / H + 0.5) * bh * 2, max(1.5, hh * 0.24 * w / W * bw * 2)
        tegn.ellipse([cx - rr * 0.7, cy - rr * 1.7, cx + rr * 1.5, cy + rr * 0.8], fill=150)
skygge = np.asarray(skygge.resize((bw, bh), Image.BOX).filter(ImageFilter.GaussianBlur(0.8)), np.float32)[..., None] / 255
Image.fromarray((np.asarray(bakke, np.float32) * (1 - skygge * 0.75)).astype(np.uint8)).save(ut / "bakke.webp", quality=78, method=6)
Image.fromarray(maske).resize((bw, bh), Image.LANCZOS).save(ut / "maske.webp", quality=72, method=6)
fj = bilde("fjern.webp")
c, a = fj.size[0] / 2, 3000 / 6000 * fj.size[0] / 2
fj.crop((int(c - a), int(c - a), int(c + a), int(c + a))).resize((768, 768), Image.LANCZOS).save(ut / "rundt.webp", quality=70, method=6)

# --- treatlaset er felles for banene: tolv arter, fire retninger og tre høyder over horisonten
atlas = Image.open(kilde / "traer-m.webp").convert("RGBA")
c = atlas.size[0] // 16
nytt = Image.new("RGBA", (8 * c, 12 * c))
for s in range(12):
    for e in range(3):
        for y in range(4):
            sx, sy = (s % 2 * 8 + y * 2) * c, (s // 2 * 3 + e) * c
            nytt.paste(atlas.crop((sx, sy, sx + c, sy + c)), ((s % 2 * 4 + y) * c, (s // 2 * 3 + e) * c)) if sy + c <= atlas.size[1] else None
nytt.save(ut.parent / "traer.webp", quality=80, method=6, exact=True)
print(f"{len(D['holes'])} hull, {len(tx)} trær, {W:.0f} x {H:.0f} m,", ", ".join(f"{p.name} {p.stat().st_size // 1024} kB" for p in [*sorted(ut.iterdir()), ut.parent / "traer.webp"]), {k: int((S == k).sum()) for k in range(9)})
if D.get("o"):
    print("ORIGIN i lib/domain/course/place.ts:", {"lng": round(D["o"][0] + (x0 + x1) / 2e5, 8), "lat": round(D["o"][1] + (y0 + y1) / 2e5, 8), "kx": KX})
