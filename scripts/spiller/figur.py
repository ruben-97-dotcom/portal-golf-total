"""Byggeklossene til bygg.py: lese en Rocketbox-figur, velge deler, pakke teksturen og skrive GLB."""
import json
import struct
from io import BytesIO
from pathlib import Path

import bpy
import numpy as np
from PIL import Image, ImageFilter

TEX = 2048
# Ansiktsbeina, tærne og øynene rører seg ikke i spillet. De slås sammen med beinet de sitter på.
KEEP = ["Pelvis", "Spine", "Spine1", "Spine2", "Neck", "Head"]
for _s in "LR":
    KEEP += [f"{_s} {n}" for n in ["Clavicle", "UpperArm", "Forearm", "Hand", "Thigh", "Calf", "Foot", "Toe0"]]
    KEEP += [f"{_s} Finger{a}{b}" for a in range(5) for b in ["", "1", "2"]]
KEEP.append("Hair")


def spill(p):
    """Fra Blender (z opp, ser mot -y) til spillet (y opp, brystet mot +x, venstre side mot -z)."""
    p = np.asarray(p, float)
    return np.stack([-p[..., 1], p[..., 2], -p[..., 0]], -1)


class Del:
    """Trekanter med ett hjørne per rad: plass, normal, uv, beinvekter og hvilket bilde de henter farge fra."""

    def __init__(self, pos, nor, uv, wei, kilde, oy, mat):
        self.pos, self.nor, self.uv, self.wei, self.kilde, self.oy, self.mat = pos, nor, uv, wei, kilde, oy, mat

    def velg(self, m):
        m = np.asarray(m)
        k = np.repeat(m, 3)
        return Del(self.pos[k], self.nor[k], self.uv[k], self.wei[k], self.kilde[m], self.oy[m], self.mat[m])

    @property
    def midt(self):
        return self.pos.reshape(-1, 3, 3).mean(1)

    def merk(self, navn):
        self.mat = np.full(len(self.mat), navn, object)
        return self

    def kopi(self):
        return Del(*(x.copy() for x in (self.pos, self.nor, self.uv, self.wei, self.kilde, self.oy, self.mat)))


def kutt(d: Del, verdi, grense: float):
    """Deler trekantene langs linja der `verdi` (ett tall per hjørne) er lik `grense`. Gir (under, over)."""
    v = np.asarray(verdi, float).reshape(-1, 3) - grense
    v[np.abs(v) < 1e-9] = 1e-9
    felt = ["pos", "nor", "uv", "wei"]
    ut = {-1: [], 1: []}
    for tegn in (-1, 1):
        ut[tegn].append(d.velg((np.sign(v) == tegn).all(1)))
    delt = np.where(np.abs(np.sign(v).sum(1)) == 1)[0]
    ny = {-1: [], 1: []}
    for t in delt:
        s = np.sign(v[t])
        a = next(i for i in range(3) if (s == s[i]).sum() == 1)
        i, j, k = t * 3 + a, t * 3 + (a + 1) % 3, t * 3 + (a + 2) % 3
        kj, kk = v[t][a] / (v[t][a] - v[t][(a + 1) % 3]), v[t][a] / (v[t][a] - v[t][(a + 2) % 3])
        hj = {}
        for f in felt:
            x = getattr(d, f)
            hj[f] = [x[i], x[j], x[k], x[i] * (1 - kj) + x[j] * kj, x[i] * (1 - kk) + x[k] * kk]
        ny[int(s[a])].append((t, hj, (0, 3, 4)))
        ny[-int(s[a])] += [(t, hj, (3, 1, 2)), (t, hj, (3, 2, 4))]
    for tegn in (-1, 1):
        if ny[tegn]:
            t = [x[0] for x in ny[tegn]]
            f = [np.array([hj[f][i] for _, hj, tri in ny[tegn] for i in tri]) for f in felt]
            ut[tegn].append(Del(*f, d.kilde[t], d.oy[t], d.mat[t]))
    return samle(ut[-1]), samle(ut[1])


def samle(deler):
    return Del(*(np.concatenate([getattr(d, n) for d in deler]) for n in ["pos", "nor", "uv", "wei", "kilde", "oy", "mat"]))


def les(mappe: Path, navn: str):
    """Leser figuren. Gir delene, og beina med plass og forelder."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(mappe / f"{navn}.fbx"))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    o = next(o for o in bpy.data.objects if o.type == "MESH")
    me = o.data
    me.calc_loop_triangles()
    kort = lambda n: n.replace("Bip01 ", "")
    bein = {}
    for b in arm.data.bones:
        bein[kort(b.name)] = (spill(arm.matrix_world @ b.head_local), kort(b.parent.name) if b.parent else None)
    # Rocketbox henger lårene på ryggen. Her skal de følge hoftene.
    hjem = {}
    for n in bein:
        k = n
        while k not in KEEP:
            k = bein[k][1]
        hjem[n] = KEEP.index(k)
    W = np.zeros((len(me.vertices), len(KEEP)))
    grupper = [kort(g.name) for g in o.vertex_groups]
    for i, v in enumerate(me.vertices):
        for g in v.groups:
            if grupper[g.group] in hjem:
                W[i, hjem[grupper[g.group]]] += g.weight
    los = W.sum(1) < 1e-6
    if los.any():
        print("  uten bein:", navn, los.sum(), {grupper[g.group] for i in np.where(los)[0] for g in me.vertices[i].groups})
    W[los, 0] = 1
    W /= W.sum(1, keepdims=True)
    M = np.array(o.matrix_world)
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = spill(co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3])
    cn = np.empty(len(me.loops) * 3)
    me.corner_normals.foreach_get("vector", cn)
    R = M[:3, :3] / np.linalg.norm(M[:3, :3], axis=0)
    cn = spill(cn.reshape(-1, 3) @ R.T)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers[0].data.foreach_get("uv", uv)
    uv = uv.reshape(-1, 2)
    uv = np.stack([uv[:, 0], 1 - uv[:, 1]], -1)
    loops = np.array([t.loops[:] for t in me.loop_triangles])
    verts = np.array([t.vertices[:] for t in me.loop_triangles])
    m = np.array([t.material_index for t in me.loop_triangles])
    navn_m = [x.name for x in me.materials]
    # Uv-øyer: trekanter som deler et hjørne med samme uv.
    par = np.arange(len(loops))

    def rot(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a

    sett = {}
    for t in range(len(loops)):
        for l, v in zip(loops[t], verts[t]):
            k = (m[t], v, *np.round(uv[l], 4))
            if k in sett:
                par[rot(t)] = rot(sett[k])
            else:
                sett[k] = t
    oy = np.array([rot(t) for t in range(len(loops))])
    f = loops.reshape(-1)
    kilde = np.array([navn_m[i] for i in m], object)
    d = Del(co[verts.reshape(-1)], cn[f], uv[f], W[verts.reshape(-1)], kilde, np.array([f"{navn}/{x}" for x in oy], object), np.full(len(loops), "fast", object))
    return d, {k: v[0] for k, v in bein.items() if k in KEEP}


def myke_normaler(d: Del, m=None):
    """Regner ut normalene på nytt der `m` er sann, jevnt over alle trekanter som møtes."""
    p = d.pos.reshape(-1, 3, 3)
    n = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]).repeat(3, 0)
    _, i = np.unique(np.round(d.pos, 4), axis=0, return_inverse=True)
    i = i.reshape(-1)
    s = np.stack([np.bincount(i, n[:, c]) for c in range(3)], -1)[i]
    s /= np.maximum(np.linalg.norm(s, axis=1, keepdims=True), 1e-12)
    m = np.ones(len(s), bool) if m is None else m
    d.nor[m] = s[m]


def tett_hull(d: Del, storst=0.25):
    """Lukker små hull i flaten (der noe er tatt bort), med fargen fra kanten."""
    _, v = np.unique(np.round(d.pos, 4), axis=0, return_inverse=True)
    t = v.reshape(-1, 3)
    kant = {}
    for i, (a, b, c) in enumerate(t):
        for h, (x, y) in enumerate(((a, b), (b, c), (c, a))):
            kant[(x, y)] = (i * 3 + h, i * 3 + (h + 1) % 3)
    neste = {}
    for (x, y), (i, j) in kant.items():
        if (y, x) not in kant:
            neste.setdefault(y, []).append((x, j, i))
    nye = []
    brukt = set()
    for start in list(neste):
        sti, n = [], start
        while n in neste and n not in brukt and len(sti) < 60:
            brukt.add(n)
            x, j, _ = neste[n][0]
            sti.append(j)
            n = x
        if n != start or len(sti) < 3:
            continue
        p = d.pos[sti]
        if np.linalg.norm(p - np.roll(p, 1, 0), axis=1).sum() > storst:
            continue
        nye += [(sti[0], sti[k], sti[k + 1]) for k in range(1, len(sti) - 1)]
    if not nye:
        return d
    ix = np.array(nye).reshape(-1)
    uv = np.repeat(d.uv[ix[::3]], 3, 0)
    eier = ix[::3] // 3
    print("  tettet", len(nye), "trekanter")
    ny = Del(d.pos[ix], d.nor[ix], uv, d.wei[ix], d.kilde[eier], d.oy[eier], d.mat[eier])
    return samle([d, ny])


def oy_ved(d: Del, kilde: str, *steder):
    """Trekantene i uv-øyene som har midten av rammen sin nærmest hvert sted."""
    ut = np.zeros(len(d.oy), bool)
    midt = {}
    for o in np.unique(d.oy[[kilde in k for k in d.kilde]]):
        u = d.uv.reshape(-1, 3, 2)[d.oy == o].reshape(-1, 2)
        midt[o] = (u.min(0) + u.max(0)) / 2
    for s in steder:
        ut |= d.oy == min(midt, key=lambda o: np.hypot(*(midt[o] - s)))
    return ut


def bilde(mappe: Path, navn: str) -> np.ndarray:
    im = Image.open(mappe / f"{navn}.tga")
    a = np.asarray(im.convert("RGBA"), np.float32) / 255
    return a.copy()


def uskarp(a: np.ndarray, r: float) -> np.ndarray:
    """Uskarp gråtone (0–1)."""
    from scipy.ndimage import gaussian_filter

    return gaussian_filter(a, r, mode="nearest")


def maske(d: Del, form, ut=6) -> np.ndarray:
    """Pikslene i bildet som trekantene i `d` bruker, pluss litt rundt."""
    from PIL import ImageDraw

    h, w = form
    im = Image.new("L", (w, h))
    t = ImageDraw.Draw(im)
    for u in d.uv.reshape(-1, 3, 2) * [w, h]:
        t.polygon([tuple(x) for x in u], fill=255)
    return np.asarray(im.filter(ImageFilter.MaxFilter(2 * ut + 1))) > 0


def farge_i(a: np.ndarray, d: Del) -> np.ndarray:
    """Fargen midt i hver trekant."""
    u = d.uv.reshape(-1, 3, 2).mean(1)
    h, w = a.shape[:2]
    return a[np.clip((u[:, 1] * h).astype(int), 0, h - 1), np.clip((u[:, 0] * w).astype(int), 0, w - 1), :3]


def lys(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


def pakk(d: Del, farger: dict, normaler: dict, tetthet: dict, ut=TEX):
    """Legger øyene tett i ett bilde. `tetthet` er hvor stor hver kilde tegnes i forhold til originalen."""
    lapper = []
    U = d.uv.reshape(-1, 3, 2)
    for o in np.unique(d.oy):
        m = d.oy == o
        k = d.kilde[m][0]
        a, b = U[m].reshape(-1, 2).min(0), U[m].reshape(-1, 2).max(0)
        h, w = farger[k].shape[:2]
        s = tetthet.get(o, tetthet.get(k, 1.0))
        lapper.append([m, k, a, b, int(np.ceil((b[0] - a[0]) * w * s)) + 8, int(np.ceil((b[1] - a[1]) * h * s)) + 8])
    # Øyer med nøyaktig samme ramme deler plass (hårlokker som er like på begge sider).
    felles = {}
    for l in lapper:
        felles.setdefault((l[1], *np.round(l[2], 3), *np.round(l[3], 3)), []).append(l)
    grupper = sorted(felles.values(), key=lambda g: -g[0][5])
    skala = 1.0
    while True:
        plass, x, y, rad = [], 0, 0, 0
        fri = []
        ok = True
        linjer = [(0, 0, ut)]
        # Enkel «skyline»: legg hver lapp så høyt oppe som mulig.
        for g in grupper:
            w, h = int(g[0][4] * skala) + 1, int(g[0][5] * skala) + 1
            best = None
            for i in range(len(linjer)):
                x0 = linjer[i][0]
                if x0 + w > ut:
                    continue
                y0 = max(l[1] for l in linjer if l[0] < x0 + w and l[0] + l[2] > x0)
                if y0 + h <= ut and (best is None or (y0, x0) < best):
                    best = (y0, x0)
            if best is None:
                ok = False
                break
            y0, x0 = best
            plass.append((g, x0, y0, w, h))
            nye = [(x0, y0 + h, w)]
            for lx, ly, lw in linjer:
                if lx + lw <= x0 or lx >= x0 + w:
                    nye.append((lx, ly, lw))
                    continue
                if lx < x0:
                    nye.append((lx, ly, x0 - lx))
                if lx + lw > x0 + w:
                    nye.append((x0 + w, ly, lx + lw - x0 - w))
            linjer = sorted(nye)
        if ok:
            break
        skala *= 0.98
    F = np.zeros((ut, ut, 4), np.float32)
    N = np.zeros((ut, ut, 4), np.float32)
    F[..., :3] = 0.5
    N[...] = (0.5, 0.5, 1, 1)
    ny = d.uv.copy()
    for g, x0, y0, w, h in plass:
        _, k, a, b, _, _ = g[0]
        H, W = farger[k].shape[:2]
        kant = 4
        sx, sy = (w - 2 * kant) / max(b[0] - a[0], 1e-6), (h - 2 * kant) / max(b[1] - a[1], 1e-6)
        for hvor, fra in ((F, farger[k]), (N, normaler[k])):
            HH, WW = fra.shape[:2]
            ramme = ((a[0] - kant / sx) * WW, (a[1] - kant / sy) * HH, (b[0] + kant / sx) * WW, (b[1] + kant / sy) * HH)
            lag = [Image.fromarray(fra[..., c]).transform((w, h), Image.EXTENT, ramme, Image.BILINEAR) for c in range(4)]
            # Skarp nedskalering: tegn større og krymp.
            f = max(1, int(np.ceil((ramme[2] - ramme[0]) / w)))
            if f > 1:
                lag = [Image.fromarray(fra[..., c]).transform((w * f, h * f), Image.EXTENT, ramme, Image.BILINEAR).resize((w, h), Image.BOX) for c in range(4)]
            hvor[y0 : y0 + h, x0 : x0 + w] = np.stack([np.asarray(l) for l in lag], -1)
        for l in g:
            t = np.repeat(l[0], 3)
            ny[t, 0] = (x0 + kant + (d.uv[t, 0] - a[0]) * sx) / ut
            ny[t, 1] = (y0 + kant + (d.uv[t, 1] - a[1]) * sy) / ut
    d.uv = ny
    print(f"  atlas: {len(grupper)} lapper, skala {skala:.2f}")
    return F, N


def webp(a: np.ndarray, kvalitet: int, alfa: bool, storrelse=None) -> bytes:
    im = Image.fromarray((np.clip(a if alfa else a[..., :3], 0, 1) * 255 + 0.5).astype(np.uint8))
    if storrelse:
        im = im.resize((storrelse, storrelse), Image.LANCZOS)
    b = BytesIO()
    im.save(b, "WEBP", quality=kvalitet, method=6, alpha_quality=80, exact=alfa)
    return b.getvalue()


def skriv(sti: Path, d: Del, bein: dict, foreldre: dict, bilder: list, materialer: dict):
    """GLB med heltall i stedet for flyttall (KHR_mesh_quantization), så den blir liten uten egen dekoder."""
    S = 2.2
    navn = list(bein)
    blob = bytearray()
    views, acc = [], []

    def legg(raw: bytes, **mer):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": len(raw), **mer})
        blob.extend(raw)
        return len(views) - 1

    # Like hjørner slås sammen.
    pos = np.round(d.pos / S * 32767).astype(np.int16)
    nor = d.nor / np.maximum(np.linalg.norm(d.nor, axis=1, keepdims=True), 1e-9)
    nor = np.round(nor * 127).astype(np.int8)
    uv = np.round(np.clip(d.uv, 0, 1) * 65535).astype(np.uint16)
    fire = np.argsort(-d.wei, 1)[:, :4].astype(np.uint8)
    w = np.take_along_axis(d.wei, fire.astype(int), 1)
    w /= w.sum(1, keepdims=True)
    wi = np.round(w * 255).astype(int)
    wi[:, 0] += 255 - wi.sum(1)
    fire[wi == 0] = 0
    wi = wi.astype(np.uint8)
    rad = np.concatenate([pos.view(np.uint8).reshape(len(pos), -1), nor.view(np.uint8), uv.view(np.uint8).reshape(len(uv), -1), fire, wi], 1)
    unik, inv = np.unique(rad, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    n = len(unik)
    null = np.zeros((n, 2), np.uint8)
    tett = np.concatenate([unik[:, 0:6], null, unik[:, 6:9], null[:, :1], unik[:, 9:13], unik[:, 13:17], unik[:, 17:21]], 1)
    v = legg(tett.tobytes(), byteStride=24, target=34962)
    P = unik[:, 0:6].copy().view(np.int16)
    acc.append({"bufferView": v, "byteOffset": 0, "componentType": 5122, "normalized": True, "count": n, "type": "VEC3", "min": P.min(0).tolist(), "max": P.max(0).tolist()})
    acc.append({"bufferView": v, "byteOffset": 8, "componentType": 5120, "normalized": True, "count": n, "type": "VEC3"})
    acc.append({"bufferView": v, "byteOffset": 12, "componentType": 5123, "normalized": True, "count": n, "type": "VEC2"})
    acc.append({"bufferView": v, "byteOffset": 16, "componentType": 5121, "count": n, "type": "VEC4"})
    acc.append({"bufferView": v, "byteOffset": 20, "componentType": 5121, "normalized": True, "count": n, "type": "VEC4"})
    prim = []
    for i, (mn, _) in enumerate(materialer.items()):
        ix = inv.reshape(-1, 3)[d.mat == mn]
        ix = ix[(ix[:, 0] != ix[:, 1]) & (ix[:, 1] != ix[:, 2]) & (ix[:, 0] != ix[:, 2])]
        if not len(ix):
            continue
        b = legg(ix.astype(np.uint16).tobytes(), target=34963)
        acc.append({"bufferView": b, "componentType": 5123, "count": int(ix.size), "type": "SCALAR"})
        prim.append({"attributes": {"POSITION": 0, "NORMAL": 1, "TEXCOORD_0": 2, "JOINTS_0": 3, "WEIGHTS_0": 4}, "indices": len(acc) - 1, "material": i})
    # Hvilestillingen har ingen vridning: hvert bein er bare en plass, så svingen kan regnes i verdensretninger.
    ibm = np.zeros((len(navn), 16), np.float32)
    for i, b in enumerate(navn):
        m = np.eye(4)
        m[:3, :3] *= S
        m[:3, 3] = -bein[b]
        ibm[i] = m.T.reshape(-1)
    b = legg(ibm.tobytes())
    acc.append({"bufferView": b, "componentType": 5126, "count": len(navn), "type": "MAT4"})
    noder = []
    for b in navn:
        f = foreldre[b]
        noder.append({"name": b.replace(" ", "_"), "translation": [round(float(x), 5) for x in bein[b] - (bein[f] if f else 0)]})
    for i, b in enumerate(navn):
        barn = [navn.index(c) for c in navn if foreldre[c] == b]
        if barn:
            noder[i]["children"] = barn
    noder.append({"name": "figur", "mesh": 0, "skin": 0})
    g = {
        "asset": {"version": "2.0", "generator": "clubkey scripts/spiller", "copyright": "Microsoft Rocketbox (MIT), bearbeidet"},
        "extensionsUsed": ["KHR_mesh_quantization", "EXT_texture_webp"],
        "extensionsRequired": ["KHR_mesh_quantization", "EXT_texture_webp"],
        "scene": 0,
        "scenes": [{"nodes": [navn.index("Pelvis"), len(navn)]}],
        "nodes": noder,
        "meshes": [{"primitives": prim}],
        "skins": [{"joints": list(range(len(navn))), "inverseBindMatrices": len(acc) - 1, "skeleton": navn.index("Pelvis")}],
        "images": [{"bufferView": legg(x), "mimeType": "image/webp"} for x in bilder],
        "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "textures": [{"sampler": 0, "extensions": {"EXT_texture_webp": {"source": i}}} for i in range(len(bilder))],
        "materials": [
            {"name": mn, "pbrMetallicRoughness": {"baseColorTexture": {"index": 0}, "metallicFactor": 0, "roughnessFactor": m["ru"]}, "normalTexture": {"index": 1, "scale": m.get("n", 1)}, **({"alphaMode": "MASK", "alphaCutoff": 0.4, "doubleSided": True} if m.get("alfa") else {}), **({"doubleSided": True} if m.get("to") else {})}
            for mn, m in materialer.items()
        ],
        "accessors": acc,
        "bufferViews": views,
    }
    while len(blob) % 4:
        blob.append(0)
    g["buffers"] = [{"byteLength": len(blob)}]
    js = json.dumps(g, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    raw = struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(blob), 0x004E4942) + blob
    sti.write_bytes(raw)
    print(f"  {sti.name}: {len(raw) / 1024:.0f} kB, {n} hjørner, {len(d.mat)} trekanter, bilder {[len(x) // 1024 for x in bilder]} kB")
